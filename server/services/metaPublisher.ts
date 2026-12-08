import crypto from 'node:crypto';
import { db, getPlatformSettings } from '../db.ts';
import { decryptSecret, encryptSecret, parseBase64Image, sha256Hex } from '../security.ts';
import type {
  FacebookPageSummary,
  MetaConnectionStatus,
  PublishingRecord,
  VerificationStatus,
} from '../../src/shared/types.ts';

const GRAPH_VERSION = 'v21.0';
const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;
const REQUIRED_SCOPES = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'];

export function isMetaConfigured(): boolean {
  return Boolean(process.env.META_APP_ID?.trim() && process.env.META_APP_SECRET?.trim());
}

export function getMetaRedirectUri(): string {
  const base = (process.env.APP_URL?.trim() || 'http://localhost:3000').replace(/\/+$/, '');
  return `${base}/api/meta/callback`;
}

function getEnvPermanentPage(): {
  pageId: string;
  pageToken: string;
  pageName: string;
} | null {
  const pageId = process.env.META_PAGE_ID?.trim();
  const pageToken = process.env.META_PAGE_ACCESS_TOKEN?.trim();
  if (!pageId || !pageToken) return null;
  const pageName = process.env.META_PAGE_NAME?.trim() || 'BM News';
  return { pageId, pageToken, pageName };
}

function getLatestMetaRow(userId: string | null): Record<string, unknown> | undefined {
  if (userId) {
    const own = db
      .prepare('SELECT * FROM meta_connection WHERE user_id = ? LIMIT 1')
      .get(userId) as Record<string, unknown> | undefined;
    if (own?.user_access_token_enc || own?.selected_page_token_enc) {
      return own;
    }
  }
  // Shared single-newsroom fallback: reuse the latest connected Facebook Page so editors never reconnect repeatedly
  return db
    .prepare(
      `SELECT * FROM meta_connection
       WHERE selected_page_token_enc IS NOT NULL OR user_access_token_enc IS NOT NULL
       ORDER BY updated_at DESC LIMIT 1`,
    )
    .get() as Record<string, unknown> | undefined;
}

export function getMetaConnectionStatus(userId: string | null): MetaConnectionStatus {
  const appIdPresent = Boolean(process.env.META_APP_ID?.trim());
  const appSecretPresent = Boolean(process.env.META_APP_SECRET?.trim());
  const envPage = getEnvPermanentPage();
  const configured = (appIdPresent && appSecretPresent) || Boolean(envPage);
  const redirectUri = getMetaRedirectUri();

  const row = getLatestMetaRow(userId);

  if (!row || (!row.user_access_token_enc && !row.selected_page_token_enc)) {
    if (envPage) {
      return {
        configured: true,
        connected: true,
        appIdPresent,
        appSecretPresent,
        redirectUriDev: redirectUri,
        redirectUriHint: '/api/meta/callback',
        userName: 'Permanent Page Token',
        tokenExpiresAt: null,
        tokenExpired: false,
        permissions: [
          { permission: 'pages_show_list', status: 'granted' },
          { permission: 'pages_read_engagement', status: 'granted' },
          { permission: 'pages_manage_posts', status: 'granted' },
        ],
        pages: [
          {
            id: envPage.pageId,
            name: envPage.pageName,
            category: 'News Page',
            tasks: ['CREATE_CONTENT', 'MANAGE'],
            hasInstagramLink: false,
          },
        ],
        selectedPageId: envPage.pageId,
        selectedPageName: envPage.pageName,
        lastCheckedAt: new Date().toISOString(),
        lastError: null,
        instagramStatus: 'not_connected_planned',
      };
    }

    return {
      configured,
      connected: false,
      appIdPresent,
      appSecretPresent,
      redirectUriDev: redirectUri,
      redirectUriHint: '/api/meta/callback',
      userName: null,
      tokenExpiresAt: null,
      tokenExpired: false,
      permissions: [],
      pages: [],
      selectedPageId: null,
      selectedPageName: null,
      lastCheckedAt: null,
      lastError: row?.last_error ? String(row.last_error) : null,
      instagramStatus: 'not_connected_planned',
    };
  }

  const expiresAt = row.token_expires_at ? String(row.token_expires_at) : null;
  const timeExpired = expiresAt ? Date.parse(expiresAt) <= Date.now() : false;
  const userTokenReadable = row.user_access_token_enc
    ? Boolean(decryptSecret(String(row.user_access_token_enc)))
    : false;
  const hasSelectedPage = Boolean(row.selected_page_id && row.selected_page_token_enc);
  const pageTokenReadable = hasSelectedPage
    ? Boolean(decryptSecret(String(row.selected_page_token_enc)))
    : false;

  // Meta Page Access Tokens issued from long-lived user tokens never expire.
  // Keep BM News connected as long as the Page token is readable!
  const permanentPageReady = hasSelectedPage && pageTokenReadable;
  const keyMismatch = !permanentPageReady && (!userTokenReadable || (hasSelectedPage && !pageTokenReadable));
  const tokenExpired = permanentPageReady ? false : timeExpired || keyMismatch;

  let permissions: { permission: string; status: string }[] = [];
  let pages: FacebookPageSummary[] = [];
  try {
    permissions = JSON.parse(String(row.permissions_json || '[]'));
  } catch {
    permissions = [];
  }
  try {
    pages = JSON.parse(String(row.pages_json || '[]'));
  } catch {
    pages = [];
  }

  if (!permanentPageReady && tokenExpired && envPage) {
    return {
      configured: true,
      connected: true,
      appIdPresent,
      appSecretPresent,
      redirectUriDev: redirectUri,
      redirectUriHint: '/api/meta/callback',
      userName: 'Permanent Page Token',
      tokenExpiresAt: null,
      tokenExpired: false,
      permissions,
      pages: [
        {
          id: envPage.pageId,
          name: envPage.pageName,
          category: 'News Page',
          tasks: ['CREATE_CONTENT', 'MANAGE'],
          hasInstagramLink: false,
        },
      ],
      selectedPageId: envPage.pageId,
      selectedPageName: envPage.pageName,
      lastCheckedAt: new Date().toISOString(),
      lastError: null,
      instagramStatus: 'not_connected_planned',
    };
  }

  return {
    configured,
    connected: !tokenExpired,
    appIdPresent,
    appSecretPresent,
    redirectUriDev: redirectUri,
    redirectUriHint: '/api/meta/callback',
    userName: row.meta_user_name ? String(row.meta_user_name) : null,
    tokenExpiresAt: permanentPageReady ? null : expiresAt,
    tokenExpired,
    permissions,
    pages,
    selectedPageId: row.selected_page_id ? String(row.selected_page_id) : null,
    selectedPageName: row.selected_page_name ? String(row.selected_page_name) : null,
    lastCheckedAt: row.last_checked_at ? String(row.last_checked_at) : null,
    lastError: keyMismatch
      ? 'Stored Facebook session needs a one-time reconnect after a server reset. Click "Connect Facebook Page" once to save it.'
      : row.last_error
        ? String(row.last_error)
        : null,
    instagramStatus: 'not_connected_planned',
  };
}

export function buildMetaAuthUrl(userId: string): { url: string; state: string } {
  const appId = process.env.META_APP_ID?.trim();
  if (!appId || !process.env.META_APP_SECRET?.trim()) {
    throw new Error('META_APP_ID and META_APP_SECRET must be configured on the server.');
  }

  const state = crypto.randomBytes(24).toString('hex');
  const redirectUri = getMetaRedirectUri();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  db.prepare('DELETE FROM oauth_states WHERE expires_at < ?').run(new Date().toISOString());
  db.prepare(
    'INSERT INTO oauth_states (state, user_id, redirect_uri, expires_at) VALUES (?, ?, ?, ?)',
  ).run(state, userId, redirectUri, expiresAt);

  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    state,
    response_type: 'code',
    scope: REQUIRED_SCOPES.join(','),
  });

  return {
    url: `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?${params.toString()}`,
    state,
  };
}

async function fetchMetaGraphJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(15000),
  });
  const payload = (await res.json()) as T & { error?: { message?: string; code?: number } };
  if (!res.ok || payload.error) {
    throw new Error(payload.error?.message || `Meta Graph API error (HTTP ${res.status})`);
  }
  return payload;
}

export async function handleMetaOAuthCallback(code: string, state: string): Promise<void> {
  const stateRow = db
    .prepare('SELECT user_id, redirect_uri, expires_at FROM oauth_states WHERE state = ?')
    .get(state) as { user_id: string; redirect_uri: string; expires_at: string } | undefined;

  if (!stateRow || Date.parse(stateRow.expires_at) < Date.now()) {
    throw new Error('Invalid or expired OAuth state parameter. Please start connection again.');
  }

  db.prepare('DELETE FROM oauth_states WHERE state = ?').run(state);

  const appId = process.env.META_APP_ID?.trim();
  const appSecret = process.env.META_APP_SECRET?.trim();
  if (!appId || !appSecret) {
    throw new Error('Meta API credentials are not configured on the server.');
  }

  // 1. Exchange code for short-lived user access token
  const tokenParams = new URLSearchParams({
    client_id: appId,
    client_secret: appSecret,
    redirect_uri: stateRow.redirect_uri,
    code,
  });
  const shortToken = await fetchMetaGraphJson<{ access_token: string; expires_in?: number }>(
    `${GRAPH_BASE}/oauth/access_token?${tokenParams.toString()}`,
  );

  // 2. Exchange for long-lived user access token (~60 days)
  let userToken = shortToken.access_token;
  let expiresIn = shortToken.expires_in ?? 3600;
  try {
    const longParams = new URLSearchParams({
      grant_type: 'fb_exchange_token',
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: shortToken.access_token,
    });
    const longToken = await fetchMetaGraphJson<{ access_token: string; expires_in?: number }>(
      `${GRAPH_BASE}/oauth/access_token?${longParams.toString()}`,
    );
    userToken = longToken.access_token;
    expiresIn = longToken.expires_in ?? 60 * 24 * 3600;
  } catch {
    // Keep short-lived token if long-lived exchange isn't available yet
  }

  const tokenExpiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();
  await syncMetaAccountDetails(stateRow.user_id, userToken, tokenExpiresAt);
}

export async function syncMetaAccountDetails(
  userId: string,
  plainUserToken?: string,
  explicitExpiry?: string,
): Promise<MetaConnectionStatus> {
  const existing = db
    .prepare('SELECT * FROM meta_connection WHERE user_id = ? LIMIT 1')
    .get(userId) as Record<string, unknown> | undefined;

  const userToken =
    plainUserToken ||
    (existing?.user_access_token_enc
      ? decryptSecret(String(existing.user_access_token_enc))
      : null);

  if (!userToken) {
    throw new Error('No connected Meta access token found for this account.');
  }

  const now = new Date().toISOString();
  try {
    const me = await fetchMetaGraphJson<{ id: string; name: string }>(
      `${GRAPH_BASE}/me?fields=id,name&access_token=${encodeURIComponent(userToken)}`,
    );

    const permResp = await fetchMetaGraphJson<{
      data?: Array<{ permission: string; status: string }>;
    }>(`${GRAPH_BASE}/me/permissions?access_token=${encodeURIComponent(userToken)}`);

    const pagesResp = await fetchMetaGraphJson<{
      data?: Array<{
        id: string;
        name: string;
        category?: string;
        access_token?: string;
        tasks?: string[];
        instagram_business_account?: { id: string };
      }>;
    }>(
      `${GRAPH_BASE}/me/accounts?fields=id,name,category,access_token,tasks,instagram_business_account&access_token=${encodeURIComponent(
        userToken,
      )}`,
    );

    const rawPages = pagesResp.data ?? [];
    const safePages: FacebookPageSummary[] = rawPages.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category || 'Page',
      tasks: p.tasks ?? [],
      hasInstagramLink: Boolean(p.instagram_business_account?.id),
    }));

    const prevPageId = existing?.selected_page_id ? String(existing.selected_page_id) : null;
    const bmNewsMatch = rawPages.find((p) => p.name.trim().toLowerCase() === 'bm news');
    const chosenRaw =
      rawPages.find((p) => p.id === prevPageId) || bmNewsMatch || rawPages[0] || null;

    const id = existing?.id ? String(existing.id) : crypto.randomUUID();
    const tokenExpiresAt =
      explicitExpiry ||
      (existing?.token_expires_at ? String(existing.token_expires_at) : null);

    db.prepare(
      `INSERT INTO meta_connection (
        id, user_id, meta_user_name, user_access_token_enc, token_expires_at,
        permissions_json, pages_json, selected_page_id, selected_page_name,
        selected_page_token_enc, last_checked_at, last_error, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
      ON CONFLICT(id) DO UPDATE SET
        meta_user_name = excluded.meta_user_name,
        user_access_token_enc = excluded.user_access_token_enc,
        token_expires_at = excluded.token_expires_at,
        permissions_json = excluded.permissions_json,
        pages_json = excluded.pages_json,
        selected_page_id = excluded.selected_page_id,
        selected_page_name = excluded.selected_page_name,
        selected_page_token_enc = excluded.selected_page_token_enc,
        last_checked_at = excluded.last_checked_at,
        last_error = NULL,
        updated_at = excluded.updated_at`,
    ).run(
      id,
      userId,
      me.name,
      encryptSecret(userToken),
      tokenExpiresAt,
      JSON.stringify(permResp.data ?? []),
      JSON.stringify(safePages),
      chosenRaw?.id ?? null,
      chosenRaw?.name ?? null,
      chosenRaw?.access_token ? encryptSecret(chosenRaw.access_token) : null,
      now,
      now,
    );

    return getMetaConnectionStatus(userId);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to verify Meta token';
    if (existing?.id) {
      db.prepare(
        'UPDATE meta_connection SET last_checked_at = ?, last_error = ?, updated_at = ? WHERE id = ?',
      ).run(now, message.slice(0, 300), now, existing.id);
    }
    throw err;
  }
}

export async function selectFacebookPage(userId: string, pageId: string): Promise<MetaConnectionStatus> {
  const existing = db
    .prepare('SELECT * FROM meta_connection WHERE user_id = ? LIMIT 1')
    .get(userId) as Record<string, unknown> | undefined;
  if (!existing?.user_access_token_enc) {
    throw new Error('Connect a Facebook account first.');
  }
  const userToken = decryptSecret(String(existing.user_access_token_enc));
  if (!userToken) {
    throw new Error('Stored Meta access token could not be decrypted. Please reconnect.');
  }

  const pagesResp = await fetchMetaGraphJson<{
    data?: Array<{ id: string; name: string; access_token?: string }>;
  }>(
    `${GRAPH_BASE}/me/accounts?fields=id,name,access_token&access_token=${encodeURIComponent(userToken)}`,
  );

  const match = (pagesResp.data ?? []).find((p) => p.id === pageId);
  if (!match || !match.access_token) {
    throw new Error('Selected Facebook Page was not found or lacks posting access.');
  }

  db.prepare(
    `UPDATE meta_connection
     SET selected_page_id = ?, selected_page_name = ?, selected_page_token_enc = ?, updated_at = ?
     WHERE id = ?`,
  ).run(match.id, match.name, encryptSecret(match.access_token), new Date().toISOString(), existing.id);

  return getMetaConnectionStatus(userId);
}

export function disconnectMeta(userId: string): void {
  db.prepare('DELETE FROM meta_connection WHERE user_id = ? OR user_id = ?').run(
    userId,
    'vault-restored',
  );
}

interface SealedMetaSnapshot {
  v: 1;
  metaUserName: string | null;
  userAccessToken: string | null;
  tokenExpiresAt: string | null;
  permissionsJson: string;
  pagesJson: string;
  selectedPageId: string;
  selectedPageName: string;
  selectedPageToken: string;
}

/**
 * Exports an opaque AES-256-GCM server-sealed blob of the active Facebook Page connection.
 * Only this server (holding TOKEN_ENCRYPTION_KEY / META_APP_SECRET) can decrypt or verify it.
 */
export function exportSealedMetaVault(userId: string | null): string | null {
  const row = (
    userId
      ? db
          .prepare('SELECT * FROM meta_connection WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1')
          .get(userId)
      : undefined
  ) as Record<string, unknown> | undefined;

  const active =
    row ||
    (db
      .prepare(
        `SELECT * FROM meta_connection
         WHERE selected_page_id IS NOT NULL AND selected_page_token_enc IS NOT NULL
         ORDER BY updated_at DESC LIMIT 1`,
      )
      .get() as Record<string, unknown> | undefined);

  if (!active || !active.selected_page_id || !active.selected_page_token_enc) return null;
  const pageToken = decryptSecret(String(active.selected_page_token_enc));
  if (!pageToken) return null;

  const userToken = active.user_access_token_enc
    ? decryptSecret(String(active.user_access_token_enc))
    : null;

  const snapshot: SealedMetaSnapshot = {
    v: 1,
    metaUserName: active.meta_user_name ? String(active.meta_user_name) : null,
    userAccessToken: userToken,
    tokenExpiresAt: active.token_expires_at ? String(active.token_expires_at) : null,
    permissionsJson: String(active.permissions_json || '[]'),
    pagesJson: String(active.pages_json || '[]'),
    selectedPageId: String(active.selected_page_id),
    selectedPageName: String(active.selected_page_name || 'BM News'),
    selectedPageToken: pageToken,
  };

  return encryptSecret(JSON.stringify(snapshot));
}

/**
 * Verifies the AES-256-GCM auth tag of a server-sealed vault blob and restores the
 * Facebook Page connection into SQLite if the container disk was reset.
 */
export function restoreSealedMetaVault(
  vault: string,
  userId: string | null,
): MetaConnectionStatus | null {
  if (!vault || vault.length > 24_000) return null;
  const plain = decryptSecret(vault.trim());
  if (!plain) return null;

  let snap: Partial<SealedMetaSnapshot>;
  try {
    snap = JSON.parse(plain) as Partial<SealedMetaSnapshot>;
  } catch {
    return null;
  }

  if (
    snap.v !== 1 ||
    typeof snap.selectedPageId !== 'string' ||
    !snap.selectedPageId.trim() ||
    typeof snap.selectedPageToken !== 'string' ||
    !snap.selectedPageToken.trim()
  ) {
    return null;
  }

  const targetUserId = userId || 'vault-restored';
  const now = new Date().toISOString();
  const existing = db
    .prepare('SELECT id FROM meta_connection WHERE user_id = ? LIMIT 1')
    .get(targetUserId) as { id: string } | undefined;

  const pageTokenEnc = encryptSecret(snap.selectedPageToken);
  const userTokenEnc =
    typeof snap.userAccessToken === 'string' && snap.userAccessToken.trim()
      ? encryptSecret(snap.userAccessToken)
      : null;

  if (existing) {
    db.prepare(
      `UPDATE meta_connection
       SET meta_user_name = ?,
           user_access_token_enc = COALESCE(?, user_access_token_enc),
           token_expires_at = ?,
           permissions_json = ?,
           pages_json = ?,
           selected_page_id = ?,
           selected_page_name = ?,
           selected_page_token_enc = ?,
           last_checked_at = ?,
           last_error = NULL,
           updated_at = ?
       WHERE id = ?`,
    ).run(
      snap.metaUserName ?? null,
      userTokenEnc,
      snap.tokenExpiresAt ?? null,
      typeof snap.permissionsJson === 'string' ? snap.permissionsJson : '[]',
      typeof snap.pagesJson === 'string' ? snap.pagesJson : '[]',
      snap.selectedPageId.trim(),
      (snap.selectedPageName || 'BM News').trim(),
      pageTokenEnc,
      now,
      now,
      existing.id,
    );
  } else {
    db.prepare(
      `INSERT INTO meta_connection (
        id, user_id, meta_user_name, user_access_token_enc, token_expires_at,
        permissions_json, pages_json, selected_page_id, selected_page_name,
        selected_page_token_enc, last_checked_at, last_error, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
    ).run(
      crypto.randomUUID(),
      targetUserId,
      snap.metaUserName ?? null,
      userTokenEnc,
      snap.tokenExpiresAt ?? null,
      typeof snap.permissionsJson === 'string' ? snap.permissionsJson : '[]',
      typeof snap.pagesJson === 'string' ? snap.pagesJson : '[]',
      snap.selectedPageId.trim(),
      (snap.selectedPageName || 'BM News').trim(),
      pageTokenEnc,
      now,
      now,
    );
  }

  return getMetaConnectionStatus(targetUserId);
}

export interface PublishRequest {
  userId: string;
  draftId: string | null;
  storyId: string | null;
  storyTitle: string;
  message: string;
  sourceUrl: string;
  language: 'en' | 'ur' | 'both';
  verificationStatus: VerificationStatus;
  trendScore?: number;
  sourceCount?: number;
  graphicDataUrl?: string | null;
  includeSourceLink?: boolean;
  mode: 'manual' | 'automated';
}

export async function publishToFacebookPage(req: PublishRequest): Promise<PublishingRecord> {
  const settings = getPlatformSettings();
  const now = new Date().toISOString();
  const recordId = crypto.randomUUID();
  const ruleChecks: { label: string; passed: boolean; detail: string }[] = [];

  // 1. Global pause switch check
  const pausePassed = !settings.globalPaused;
  ruleChecks.push({
    label: 'Global automation switch',
    passed: pausePassed,
    detail: pausePassed ? 'Platform active' : 'Blocked: Global Pause switch is enabled in Settings.',
  });

  // 2. Duplicate story cooldown check
  let duplicatePassed = true;
  if (req.storyId) {
    const cutoff = new Date(
      Date.now() - Math.max(1, settings.duplicateCooldownHours) * 60 * 60 * 1000,
    ).toISOString();
    const prior = db
      .prepare(
        `SELECT id, created_at FROM publishing_history
         WHERE story_id = ? AND status = 'published' AND created_at >= ?
         LIMIT 1`,
      )
      .get(req.storyId, cutoff) as { id: string; created_at: string } | undefined;
    if (prior) {
      duplicatePassed = false;
    }
  }
  ruleChecks.push({
    label: 'Duplicate story guard',
    passed: duplicatePassed,
    detail: duplicatePassed
      ? `No identical story published in the last ${settings.duplicateCooldownHours}h`
      : `Blocked: Story was already published within the ${settings.duplicateCooldownHours}h cooldown window.`,
  });

  // 3. Repeated graphic check
  let graphicHash: string | null = null;
  let parsedGraphic: { mimeType: string; ext: string; buffer: Buffer } | null = null;
  if (req.graphicDataUrl) {
    parsedGraphic = parseBase64Image(req.graphicDataUrl);
    if (parsedGraphic) {
      graphicHash = sha256Hex(parsedGraphic.buffer);
    }
  }
  let graphicUniquePassed = true;
  if (settings.preventRepeatedGraphics && graphicHash) {
    const dupGraphic = db
      .prepare(
        `SELECT id FROM publishing_history
         WHERE graphic_hash = ? AND status = 'published'
         LIMIT 1`,
      )
      .get(graphicHash);
    if (dupGraphic) {
      graphicUniquePassed = false;
    }
  }
  ruleChecks.push({
    label: 'Unique graphic check',
    passed: graphicUniquePassed,
    detail: graphicUniquePassed
      ? graphicHash
        ? 'Graphic asset is unique'
        : 'Text/link post (no attached graphic)'
      : 'Blocked: This exact graphic image was already published.',
  });

  // 4. Verification check (strict for automated mode; advisory/required if configured)
  const verificationPassed =
    req.mode === 'manual'
      ? req.verificationStatus !== 'disputed'
      : !settings.requireVerificationForAutoPublish ||
        req.verificationStatus === 'confirmed' ||
        req.verificationStatus === 'developing';
  ruleChecks.push({
    label: 'Editorial verification check',
    passed: verificationPassed,
    detail: verificationPassed
      ? `Status: ${req.verificationStatus}`
      : `Blocked: Verification status is "${req.verificationStatus}"`,
  });

  // 5. Automated mode trend & source thresholds
  if (req.mode === 'automated') {
    const scoreOk = (req.trendScore ?? 0) >= settings.minTrendScoreToPublish;
    const sourcesOk = (req.sourceCount ?? 1) >= settings.minSourcesToPublish;
    ruleChecks.push({
      label: 'Trend score threshold',
      passed: scoreOk,
      detail: `${req.trendScore ?? 0} / ${settings.minTrendScoreToPublish} minimum`,
    });
    ruleChecks.push({
      label: 'Independent source count',
      passed: sourcesOk,
      detail: `${req.sourceCount ?? 1} / ${settings.minSourcesToPublish} minimum sources`,
    });
  }

  // 6. Meta connection & selected Page check (supports shared newsroom connection & permanent env Page token)
  const conn = getLatestMetaRow(req.userId);
  const envPage = getEnvPermanentPage();
  const metaStatus = getMetaConnectionStatus(req.userId);
  const dbPageToken = conn?.selected_page_token_enc
    ? decryptSecret(String(conn.selected_page_token_enc))
    : null;
  const pageToken = dbPageToken || envPage?.pageToken || null;

  const metaReady =
    metaStatus.configured &&
    metaStatus.connected &&
    Boolean(metaStatus.selectedPageId) &&
    Boolean(pageToken);

  ruleChecks.push({
    label: 'Official Meta Page connection',
    passed: metaReady,
    detail: metaReady
      ? `Connected to ${metaStatus.selectedPageName}`
      : !metaStatus.configured
        ? 'META_APP_ID / META_APP_SECRET not configured on backend server.'
        : !metaStatus.connected
          ? metaStatus.lastError || 'No active Facebook OAuth connection or token expired.'
          : !metaStatus.selectedPageId
            ? 'No Facebook Page selected.'
            : 'Stored Facebook Page token could not be decrypted. Reconnect once in Facebook Connection.',
  });

  const failedRule = ruleChecks.find((c) => !c.passed);

  if (failedRule) {
    const status = metaReady ? 'blocked_by_rule' : 'failed';
    const record: PublishingRecord = {
      id: recordId,
      userId: req.userId,
      draftId: req.draftId,
      storyId: req.storyId,
      storyTitle: req.storyTitle,
      platform: 'facebook',
      pageId: metaStatus.selectedPageId,
      pageName: metaStatus.selectedPageName,
      language: req.language,
      mode: req.mode,
      status,
      externalPostId: null,
      externalPostUrl: null,
      graphicHash,
      errorMessage: failedRule.detail,
      ruleChecks,
      createdAt: now,
    };
    savePublishingRecord(record);
    return record;
  }

  // Execute real Meta Graph API publish call
  try {
    const pageId = metaStatus.selectedPageId!;
    let externalPostId: string;

    if (parsedGraphic) {
      const form = new FormData();
      form.append('caption', req.message);
      form.append('access_token', pageToken!);
      const blob = new Blob([new Uint8Array(parsedGraphic.buffer)], {
        type: parsedGraphic.mimeType,
      });
      form.append('source', blob, `bm-news.${parsedGraphic.ext}`);

      const resp = await fetchMetaGraphJson<{ id: string; post_id?: string }>(
        `${GRAPH_BASE}/${encodeURIComponent(pageId)}/photos`,
        { method: 'POST', body: form },
      );
      externalPostId = resp.post_id || resp.id;
    } else {
      const body = new URLSearchParams({
        message: req.message,
        access_token: pageToken!,
      });
      if (req.includeSourceLink && req.sourceUrl) {
        body.set('link', req.sourceUrl);
      }
      const resp = await fetchMetaGraphJson<{ id: string }>(
        `${GRAPH_BASE}/${encodeURIComponent(pageId)}/feed`,
        { method: 'POST', body },
      );
      externalPostId = resp.id;
    }

    const externalPostUrl = `https://www.facebook.com/${externalPostId}`;
    const record: PublishingRecord = {
      id: recordId,
      userId: req.userId,
      draftId: req.draftId,
      storyId: req.storyId,
      storyTitle: req.storyTitle,
      platform: 'facebook',
      pageId,
      pageName: metaStatus.selectedPageName,
      language: req.language,
      mode: req.mode,
      status: 'published',
      externalPostId,
      externalPostUrl,
      graphicHash,
      errorMessage: null,
      ruleChecks,
      createdAt: now,
    };
    savePublishingRecord(record);

    if (req.draftId) {
      db.prepare('UPDATE drafts SET status = ?, updated_at = ? WHERE id = ?').run(
        'published',
        now,
        req.draftId,
      );
    }

    return record;
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Meta Graph API publish failed';
    const isInvalidSession =
      /session has been invalidated|error validating access token|changed their password|not accessible|log in to www\.facebook\.com/i.test(
        rawMsg,
      );
    const friendlyMsg = isInvalidSession
      ? 'Facebook invalidated your previous token after a password change or security check. Open Auto-Post and tap Reconnect Facebook once to save a fresh permanent token.'
      : rawMsg;

    if (isInvalidSession) {
      db.prepare(
        `UPDATE meta_connection
         SET selected_page_token_enc = NULL,
             user_access_token_enc = NULL,
             last_error = ?,
             updated_at = ?
         WHERE selected_page_id = ? OR user_id = ?`,
      ).run(friendlyMsg, now, metaStatus.selectedPageId || '', req.userId);
    }

    const record: PublishingRecord = {
      id: recordId,
      userId: req.userId,
      draftId: req.draftId,
      storyId: req.storyId,
      storyTitle: req.storyTitle,
      platform: 'facebook',
      pageId: metaStatus.selectedPageId,
      pageName: metaStatus.selectedPageName,
      language: req.language,
      mode: req.mode,
      status: 'failed',
      externalPostId: null,
      externalPostUrl: null,
      graphicHash,
      errorMessage: friendlyMsg.slice(0, 400),
      ruleChecks,
      createdAt: now,
    };
    savePublishingRecord(record);
    if (req.draftId) {
      db.prepare('UPDATE drafts SET status = ?, updated_at = ? WHERE id = ?').run(
        'failed',
        now,
        req.draftId,
      );
    }
    return record;
  }
}

function savePublishingRecord(r: PublishingRecord): void {
  db.prepare(
    `INSERT INTO publishing_history (
      id, user_id, draft_id, story_id, story_title, platform, page_id, page_name,
      language, mode, status, external_post_id, external_post_url, graphic_hash,
      error_message, rule_checks_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    r.id,
    r.userId,
    r.draftId,
    r.storyId,
    r.storyTitle,
    r.platform,
    r.pageId,
    r.pageName,
    r.language,
    r.mode,
    r.status,
    r.externalPostId,
    r.externalPostUrl,
    r.graphicHash,
    r.errorMessage,
    JSON.stringify(r.ruleChecks),
    r.createdAt,
  );
}

export function mapPublishingRecord(row: Record<string, unknown>): PublishingRecord {
  let ruleChecks: PublishingRecord['ruleChecks'] = [];
  try {
    ruleChecks = JSON.parse(String(row.rule_checks_json || '[]'));
  } catch {
    ruleChecks = [];
  }
  return {
    id: String(row.id),
    userId: String(row.user_id),
    draftId: row.draft_id ? String(row.draft_id) : null,
    storyId: row.story_id ? String(row.story_id) : null,
    storyTitle: String(row.story_title),
    platform: (row.platform as 'facebook' | 'instagram') || 'facebook',
    pageId: row.page_id ? String(row.page_id) : null,
    pageName: row.page_name ? String(row.page_name) : null,
    language: (row.language as 'en' | 'ur' | 'both') || 'both',
    mode: (row.mode as 'manual' | 'automated') || 'manual',
    status: (row.status as PublishingRecord['status']) || 'failed',
    externalPostId: row.external_post_id ? String(row.external_post_id) : null,
    externalPostUrl: row.external_post_url ? String(row.external_post_url) : null,
    graphicHash: row.graphic_hash ? String(row.graphic_hash) : null,
    errorMessage: row.error_message ? String(row.error_message) : null,
    ruleChecks,
    createdAt: String(row.created_at),
  };
}
