import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { db, getPlatformSettings, initDatabase, savePlatformSettings } from './server/db.ts';
import {
  constantTimeCompare,
  generateSessionToken,
  hashPassword,
  hashToken,
  isSafePublicUrl,
  parseBase64Image,
  resolveSafeUploadPath,
  verifyPassword,
} from './server/security.ts';
import {
  getNextScheduledRunAt,
  isDiscoveryRunning,
  listProviders,
  mapDiscoveryRun,
  recomputeAllTrendScores,
  runNewsDiscovery,
  startDiscoveryScheduler,
} from './server/services/newsDiscovery.ts';
import {
  analyzeReferenceGraphic,
  generateBilingualEditorial,
  isGeminiConfigured,
  verifyStoryCrossSource,
} from './server/services/geminiEditorial.ts';
import {
  buildMetaAuthUrl,
  disconnectMeta,
  getMetaConnectionStatus,
  handleMetaOAuthCallback,
  isMetaConfigured,
  mapPublishingRecord,
  publishToFacebookPage,
  selectFacebookPage,
  syncMetaAccountDetails,
} from './server/services/metaPublisher.ts';
import type {
  AnalyticsSummary,
  AuthState,
  EditorialDraft,
  GraphicLayoutTokens,
  GraphicReference,
  NewsStory,
  RelatedArticle,
  SystemStatus,
  TrendBreakdown,
  VerificationReport,
  VerificationStatus,
} from './src/shared/types.ts';

initDatabase();

interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'editor';
}

interface AuthedRequest extends Request {
  user?: AuthUser;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const serverStartMs = Date.now();

function getUserCount(): number {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  return row.cnt;
}

function getBearerUser(req: Request): AuthUser | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token || token.length < 16) return null;

  const tokenHash = hashToken(token);
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.role, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`,
    )
    .get(tokenHash) as
    | { id: string; email: string; name: string; role: 'admin' | 'editor'; expires_at: string }
    | undefined;

  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return { id: row.id, email: row.email, name: row.name, role: row.role };
}

function attachUser(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const user = getBearerUser(req);
  if (user) req.user = user;
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const user = getBearerUser(req);
  if (!user) {
    res.status(401).json({ error: 'Editor sign-in required for this action.' });
    return;
  }
  req.user = user;
  next();
}

function createSession(userId: string): string {
  const token = generateSessionToken();
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
  ).run(hashToken(token), userId, expiresAt, now);
  return token;
}

function mapStoryRow(row: Record<string, unknown>, related?: RelatedArticle[]): NewsStory {
  let breakdown: TrendBreakdown;
  try {
    breakdown = JSON.parse(String(row.trend_breakdown_json || '{}')) as TrendBreakdown;
  } catch {
    breakdown = {
      freshnessScore: 0,
      coverageScore: 0,
      regionScore: 0,
      importanceScore: 0,
      engagementPotential: 0,
      measuredSubtotal: 0,
      estimatedSubtotal: 0,
      explanation: 'Score pending calculation',
    };
  }
  let report: VerificationReport | null = null;
  if (row.verification_report_json) {
    try {
      report = JSON.parse(String(row.verification_report_json)) as VerificationReport;
    } catch {
      report = null;
    }
  }
  return {
    id: String(row.id),
    clusterId: String(row.cluster_id),
    title: String(row.title),
    summary: String(row.summary),
    url: String(row.url),
    imageUrl: row.image_url ? String(row.image_url) : null,
    sourceId: String(row.source_id),
    sourceName: String(row.source_name),
    country: String(row.country),
    category: String(row.category),
    publishedAt: String(row.published_at),
    fetchedAt: String(row.fetched_at),
    sourceCount: Number(row.source_count ?? 1),
    isPrimary: Boolean(row.is_primary),
    trendScore: Number(row.trend_score ?? 0),
    trendBreakdown: breakdown,
    verificationStatus: (row.verification_status as VerificationStatus) || 'unverified',
    verificationReport: report,
    relatedArticles: related,
  };
}

function mapDraftRow(row: Record<string, unknown>): EditorialDraft {
  const parseArr = (v: unknown): string[] => {
    try {
      const a = JSON.parse(String(v || '[]'));
      return Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  };
  return {
    id: String(row.id),
    userId: String(row.user_id),
    storyId: row.story_id ? String(row.story_id) : null,
    sourceName: String(row.source_name || ''),
    sourceUrl: String(row.source_url || ''),
    verificationStatus: (row.verification_status as VerificationStatus) || 'unverified',
    language: (row.language as EditorialDraft['language']) || 'both',
    headlineEn: String(row.headline_en || ''),
    captionEn: String(row.caption_en || ''),
    descriptionEn: String(row.description_en || ''),
    hashtagsEn: parseArr(row.hashtags_en_json),
    headlineUr: String(row.headline_ur || ''),
    captionUr: String(row.caption_ur || ''),
    descriptionUr: String(row.description_ur || ''),
    hashtagsUr: parseArr(row.hashtags_ur_json),
    graphicAssetId: row.graphic_asset_id ? String(row.graphic_asset_id) : null,
    graphicDataUrl: row.graphic_data_url ? String(row.graphic_data_url) : null,
    status: (row.status as EditorialDraft['status']) || 'draft',
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapGraphicRow(row: Record<string, unknown>): GraphicReference {
  let tokens: GraphicLayoutTokens | null = null;
  if (row.layout_tokens_json) {
    try {
      tokens = JSON.parse(String(row.layout_tokens_json)) as GraphicLayoutTokens;
    } catch {
      tokens = null;
    }
  }
  return {
    id: String(row.id),
    userId: String(row.user_id),
    kind: (row.kind as GraphicReference['kind']) || 'reference',
    name: String(row.name),
    mimeType: String(row.mime_type),
    fileUrl: `/api/uploads/${encodeURIComponent(String(row.file_name))}`,
    width: row.width != null ? Number(row.width) : null,
    height: row.height != null ? Number(row.height) : null,
    aspectRatio: row.aspect_ratio ? String(row.aspect_ratio) : null,
    layoutTokens: tokens,
    createdAt: String(row.created_at),
  };
}

// Simple per-IP in-memory rate limit for sensitive endpoints
const rateBucket = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, maxPerMinute: number): boolean {
  const now = Date.now();
  const entry = rateBucket.get(key);
  if (!entry || now > entry.resetAt) {
    rateBucket.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= maxPerMinute) return false;
  entry.count++;
  return true;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));
  app.use(attachUser);

  // Health check endpoint (for Cloud Run / Android connectivity monitoring)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'bm-news-backend',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor((Date.now() - serverStartMs) / 1000),
    });
  });

  // ── AUTH ROUTES ────────────────────────────────────────────────────────────
  app.get('/api/auth/me', (req: AuthedRequest, res) => {
    const adminPasscodeEnvActive = Boolean(process.env.ADMIN_PASSCODE?.trim());
    const userCount = getUserCount();
    const payload: AuthState = {
      authenticated: Boolean(req.user),
      needsFirstRunSetup: userCount === 0 && !adminPasscodeEnvActive,
      adminPasscodeEnvActive,
      user: req.user ?? null,
    };
    res.json(payload);
  });

  const setupSchema = z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().max(120),
    password: z.string().min(8).max(128),
  });

  app.post('/api/auth/setup', (req, res) => {
    if (!checkRateLimit(`auth:${req.ip}`, 15)) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute.' });
      return;
    }
    if (process.env.ADMIN_PASSCODE?.trim()) {
      res.status(403).json({
        error: 'ADMIN_PASSCODE environment variable is active. Sign in using the configured passcode.',
      });
      return;
    }
    const parsed = setupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid name, email, and 8+ character password.' });
      return;
    }

    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const email = parsed.data.email.toLowerCase();
    const passwordHash = hashPassword(parsed.data.password);

    // Atomic first-run claim inside a transaction
    const claimed = db.transaction(() => {
      const cnt = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
      if (cnt > 0) return false;
      db.prepare(
        'INSERT INTO users (id, email, name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(userId, email, parsed.data.name, 'admin', passwordHash, now);
      return true;
    })();

    if (!claimed) {
      res.status(409).json({ error: 'Admin account has already been claimed. Please sign in.' });
      return;
    }

    const token = createSession(userId);
    res.status(201).json({
      token,
      user: { id: userId, email, name: parsed.data.name, role: 'admin' },
    });
  });

  const loginSchema = z.object({
    email: z.string().trim().email().max(120).optional(),
    password: z.string().min(1).max(128),
  });

  app.post('/api/auth/login', (req, res) => {
    if (!checkRateLimit(`auth:${req.ip}`, 20)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute.' });
      return;
    }
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter valid credentials.' });
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode && constantTimeCompare(parsed.data.password, envPasscode)) {
      // Ensure an admin user record exists for token ownership
      const email = (parsed.data.email || 'admin@bmnews.local').toLowerCase();
      let admin = db
        .prepare("SELECT id, email, name, role FROM users WHERE role = 'admin' LIMIT 1")
        .get() as AuthUser | undefined;
      if (!admin) {
        const id = crypto.randomUUID();
        db.prepare(
          'INSERT INTO users (id, email, name, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        ).run(id, email, 'Newsroom Admin', 'admin', hashPassword(envPasscode), new Date().toISOString());
        admin = { id, email, name: 'Newsroom Admin', role: 'admin' };
      }
      const token = createSession(admin.id);
      res.json({ token, user: admin });
      return;
    }

    if (!parsed.data.email) {
      res.status(400).json({ error: 'Email address is required.' });
      return;
    }

    const row = db
      .prepare('SELECT id, email, name, role, password_hash FROM users WHERE email = ?')
      .get(parsed.data.email.toLowerCase()) as
      | (AuthUser & { password_hash: string })
      | undefined;

    if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createSession(row.id);
    res.json({
      token,
      user: { id: row.id, email: row.email, name: row.name, role: row.role },
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const header = req.headers.authorization;
    if (header?.startsWith('Bearer ')) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(header.slice(7).trim()));
    }
    res.json({ ok: true });
  });

  // ── SYSTEM STATUS ──────────────────────────────────────────────────────────
  app.get('/api/status', (req: AuthedRequest, res) => {
    const settings = getPlatformSettings();
    const totalStories = (db.prepare('SELECT COUNT(*) as c FROM stories').get() as { c: number }).c;
    const totalClusters = (
      db.prepare('SELECT COUNT(DISTINCT cluster_id) as c FROM stories').get() as { c: number }
    ).c;
    const providers = listProviders();
    const activeProviders = providers.filter(
      (p) => p.enabled && p.lastStatus !== 'unconfigured',
    ).length;
    const lastRunRow = db
      .prepare('SELECT * FROM discovery_runs ORDER BY started_at DESC LIMIT 1')
      .get() as Record<string, unknown> | undefined;
    const totalPublished = (
      db
        .prepare("SELECT COUNT(*) as c FROM publishing_history WHERE status = 'published'")
        .get() as { c: number }
    ).c;
    const totalFailed = (
      db
        .prepare("SELECT COUNT(*) as c FROM publishing_history WHERE status = 'failed'")
        .get() as { c: number }
    ).c;
    const metaStatus = getMetaConnectionStatus(req.user?.id ?? null);

    const status: SystemStatus = {
      healthy: true,
      serverTime: new Date().toISOString(),
      uptimeSeconds: Math.floor((Date.now() - serverStartMs) / 1000),
      totalStories,
      totalClusters,
      activeProviders,
      schedulerRunning: true,
      discoveryInProgress: isDiscoveryRunning(),
      discoveryIntervalMinutes: settings.discoveryIntervalMinutes,
      lastDiscoveryRun: lastRunRow ? mapDiscoveryRun(lastRunRow) : null,
      nextScheduledRunAt: getNextScheduledRunAt(),
      globalPaused: settings.globalPaused,
      autoPublishEnabled: settings.autoPublishEnabled,
      totalPublished,
      totalFailed,
      integrations: {
        geminiConfigured: isGeminiConfigured(),
        geminiImageGenConfigured: false, // Paid generative photo model intentionally disabled unless enabled via paid key flow
        metaConfigured: isMetaConfigured(),
        metaConnected: metaStatus.connected,
        newsApiConfigured: Boolean(process.env.NEWSAPI_KEY?.trim()),
        gNewsConfigured: Boolean(process.env.GNEWS_API_KEY?.trim()),
      },
    };
    res.json(status);
  });

  // ── STORIES & TRENDING & DISCOVERY ─────────────────────────────────────────
  app.get('/api/stories', (req, res) => {
    const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    const country = typeof req.query.country === 'string' ? req.query.country.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const verification =
      typeof req.query.verification === 'string' ? req.query.verification.trim() : '';
    const sort = req.query.sort === 'trending' ? 'trending' : 'latest';
    const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 40));

    const where: string[] = ['is_primary = 1'];
    const params: unknown[] = [];

    if (search) {
      where.push('(title LIKE ? OR summary LIKE ? OR source_name LIKE ?)');
      const pat = `%${search}%`;
      params.push(pat, pat, pat);
    }
    if (country && country !== 'All') {
      where.push('country = ?');
      params.push(country);
    }
    if (category && category !== 'All') {
      where.push('category = ?');
      params.push(category);
    }
    if (verification && verification !== 'All') {
      where.push('verification_status = ?');
      params.push(verification);
    }

    const orderBy =
      sort === 'trending'
        ? 'trend_score DESC, published_at DESC'
        : 'published_at DESC, trend_score DESC';

    const rows = db
      .prepare(`SELECT * FROM stories WHERE ${where.join(' AND ')} ORDER BY ${orderBy} LIMIT ?`)
      .all(...params, limit) as Record<string, unknown>[];

    // Attach related duplicate/corroborating articles for multi-source clusters
    const clusterIds = rows
      .filter((r) => Number(r.source_count ?? 1) > 1)
      .map((r) => String(r.cluster_id));

    const relatedByCluster = new Map<string, RelatedArticle[]>();
    if (clusterIds.length > 0) {
      const placeholders = clusterIds.map(() => '?').join(',');
      const relRows = db
        .prepare(
          `SELECT id, cluster_id, title, source_name, url, published_at
           FROM stories
           WHERE cluster_id IN (${placeholders}) AND is_primary = 0
           ORDER BY published_at DESC`,
        )
        .all(...clusterIds) as Array<{
        id: string;
        cluster_id: string;
        title: string;
        source_name: string;
        url: string;
        published_at: string;
      }>;
      for (const rel of relRows) {
        const list = relatedByCluster.get(rel.cluster_id) ?? [];
        list.push({
          id: rel.id,
          title: rel.title,
          sourceName: rel.source_name,
          url: rel.url,
          publishedAt: rel.published_at,
        });
        relatedByCluster.set(rel.cluster_id, list);
      }
    }

    const stories = rows.map((r) => mapStoryRow(r, relatedByCluster.get(String(r.cluster_id)) ?? []));
    res.json({ stories, total: stories.length });
  });

  app.post('/api/discovery/run', async (req: AuthedRequest, res) => {
    if (!checkRateLimit(`discovery:${req.ip}`, 6)) {
      res.status(429).json({ error: 'Discovery refresh limit reached. Try again in a minute.' });
      return;
    }
    const run = await runNewsDiscovery('manual');
    res.json({ run });
  });

  app.get('/api/discovery/runs', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM discovery_runs ORDER BY started_at DESC LIMIT 20')
      .all() as Record<string, unknown>[];
    res.json({ runs: rows.map(mapDiscoveryRun) });
  });

  // ── ANALYTICS ──────────────────────────────────────────────────────────────
  app.get('/api/analytics', (_req, res) => {
    const regionCounts = db
      .prepare(
        `SELECT country as region, COUNT(*) as stories, ROUND(AVG(trend_score), 1) as avgTrend
         FROM stories WHERE is_primary = 1
         GROUP BY country
         ORDER BY stories DESC`,
      )
      .all() as AnalyticsSummary['regionCounts'];

    const categoryCounts = db
      .prepare(
        `SELECT category, COUNT(*) as stories, ROUND(AVG(trend_score), 1) as avgTrend
         FROM stories WHERE is_primary = 1
         GROUP BY category
         ORDER BY stories DESC`,
      )
      .all() as AnalyticsSummary['categoryCounts'];

    const verificationCounts = db
      .prepare(
        `SELECT verification_status as status, COUNT(*) as count
         FROM stories WHERE is_primary = 1
         GROUP BY verification_status`,
      )
      .all() as AnalyticsSummary['verificationCounts'];

    // Build real 24-hour bucketed timeline from stored published_at timestamps
    const now = Date.now();
    const cutoff = new Date(now - 24 * 60 * 60 * 1000).toISOString();
    const recentStories = db
      .prepare(
        `SELECT published_at, trend_score FROM stories
         WHERE is_primary = 1 AND published_at >= ?`,
      )
      .all(cutoff) as Array<{ published_at: string; trend_score: number }>;

    const buckets = new Map<number, { count: number; sumTrend: number }>();
    for (let h = 23; h >= 0; h -= 2) {
      buckets.set(h, { count: 0, sumTrend: 0 });
    }
    for (const s of recentStories) {
      const ageH = Math.max(0, Math.min(23.9, (now - Date.parse(s.published_at)) / 3600000));
      const key = Math.min(23, Math.floor(ageH / 2) * 2 + 1);
      const b = buckets.get(key);
      if (b) {
        b.count++;
        b.sumTrend += s.trend_score;
      }
    }
    const hourlyTimeline = Array.from(buckets.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([hoursAgo, b]) => {
        const dt = new Date(now - hoursAgo * 3600000);
        const label = `${String(dt.getUTCHours()).padStart(2, '0')}:00`;
        return {
          hour: label,
          stories: b.count,
          avgTrend: b.count > 0 ? Math.round((b.sumTrend / b.count) * 10) / 10 : 0,
        };
      });

    const uniqueCounts = db
      .prepare(
        `SELECT source_id, COUNT(DISTINCT cluster_id) as uniqueClusters
         FROM stories GROUP BY source_id`,
      )
      .all() as Array<{ source_id: string; uniqueClusters: number }>;
    const uniqueMap = new Map(uniqueCounts.map((u) => [u.source_id, u.uniqueClusters]));

    const providerHealth = listProviders().map((p) => ({
      id: p.id,
      name: p.name,
      country: p.country,
      type: p.type,
      enabled: p.enabled,
      lastStatus: p.lastStatus,
      itemsFetchedLast: p.itemsFetchedLast,
      totalItemsStored: p.totalItemsStored,
      uniqueClusters: uniqueMap.get(p.id) ?? 0,
      lastFetchedAt: p.lastFetchedAt,
      lastError: p.lastError,
    }));

    const recentRuns = (
      db
        .prepare('SELECT * FROM discovery_runs ORDER BY started_at DESC LIMIT 12')
        .all() as Record<string, unknown>[]
    ).map(mapDiscoveryRun);

    const payload: AnalyticsSummary = {
      regionCounts,
      categoryCounts,
      hourlyTimeline,
      verificationCounts,
      providerHealth,
      recentRuns,
    };
    res.json(payload);
  });

  // ── PROVIDERS ──────────────────────────────────────────────────────────────
  app.get('/api/providers', (_req, res) => {
    res.json({ providers: listProviders() });
  });

  app.patch('/api/providers/:id', requireAuth, (req, res) => {
    const schema = z.object({ enabled: z.boolean() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid provider update payload.' });
      return;
    }
    const info = db
      .prepare('UPDATE providers SET enabled = ? WHERE id = ?')
      .run(parsed.data.enabled ? 1 : 0, req.params.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Provider not found.' });
      return;
    }
    res.json({ providers: listProviders() });
  });

  // ── GEMINI AI VERIFICATION & BILINGUAL EDITORIAL ───────────────────────────
  app.post('/api/stories/:id/verify', async (req: AuthedRequest, res) => {
    if (!checkRateLimit(`ai:${req.ip}`, 15)) {
      res.status(429).json({ error: 'AI rate limit reached. Please wait a moment.' });
      return;
    }
    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }
    const row = db.prepare('SELECT * FROM stories WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Story not found.' });
      return;
    }

    const relRows = db
      .prepare(
        `SELECT id, title, source_name, url, published_at
         FROM stories WHERE cluster_id = ? AND id != ?`,
      )
      .all(String(row.cluster_id), String(row.id)) as Array<{
      id: string;
      title: string;
      source_name: string;
      url: string;
      published_at: string;
    }>;

    const related: RelatedArticle[] = relRows.map((r) => ({
      id: r.id,
      title: r.title,
      sourceName: r.source_name,
      url: r.url,
      publishedAt: r.published_at,
    }));

    try {
      const report = await verifyStoryCrossSource({
        title: String(row.title),
        summary: String(row.summary),
        sourceName: String(row.source_name),
        url: String(row.url),
        publishedAt: String(row.published_at),
        country: String(row.country),
        category: String(row.category),
        relatedArticles: related,
      });

      db.prepare(
        `UPDATE stories
         SET verification_status = ?, verification_report_json = ?
         WHERE id = ?`,
      ).run(report.status, JSON.stringify(report), String(row.id));

      const updated = db.prepare('SELECT * FROM stories WHERE id = ?').get(req.params.id) as Record<
        string,
        unknown
      >;
      res.json({ story: mapStoryRow(updated, related), report });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verification failed';
      res.status(502).json({ error: msg });
    }
  });

  const generateEditorialSchema = z.object({
    storyId: z.string().optional().nullable(),
    title: z.string().trim().min(5).max(300),
    summary: z.string().trim().min(5).max(2000),
    sourceName: z.string().trim().min(2).max(120),
    sourceUrl: z.string().trim().max(500).optional().default(''),
    country: z.string().trim().max(80).optional().default('Global'),
    category: z.string().trim().max(80).optional().default('World'),
    verificationStatus: z
      .enum(['unverified', 'developing', 'confirmed', 'disputed'])
      .optional()
      .default('unverified'),
    tone: z.enum(['authoritative', 'concise', 'analytical']).optional().default('authoritative'),
    customGuidance: z.string().trim().max(400).optional(),
  });

  app.post('/api/ai/editorial', async (req, res) => {
    if (!checkRateLimit(`ai:${req.ip}`, 15)) {
      res.status(429).json({ error: 'AI rate limit reached. Please wait a moment.' });
      return;
    }
    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }
    const parsed = generateEditorialSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid story headline, summary, and source.' });
      return;
    }
    try {
      const result = await generateBilingualEditorial(parsed.data);
      res.json({ editorial: result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Editorial generation failed';
      res.status(502).json({ error: msg });
    }
  });

  // ── EDITORIAL DRAFTS (user-isolated) ───────────────────────────────────────
  app.get('/api/drafts', (req: AuthedRequest, res) => {
    if (!req.user) {
      res.json({ drafts: [] });
      return;
    }
    const rows = db
      .prepare('SELECT * FROM drafts WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50')
      .all(req.user.id) as Record<string, unknown>[];
    res.json({ drafts: rows.map(mapDraftRow) });
  });

  const draftSchema = z.object({
    id: z.string().optional(),
    storyId: z.string().nullable().optional(),
    sourceName: z.string().max(120).optional().default(''),
    sourceUrl: z.string().max(500).optional().default(''),
    verificationStatus: z
      .enum(['unverified', 'developing', 'confirmed', 'disputed'])
      .optional()
      .default('unverified'),
    language: z.enum(['en', 'ur', 'both']).optional().default('both'),
    headlineEn: z.string().max(300).optional().default(''),
    captionEn: z.string().max(1000).optional().default(''),
    descriptionEn: z.string().max(4000).optional().default(''),
    hashtagsEn: z.array(z.string().max(60)).max(15).optional().default([]),
    headlineUr: z.string().max(300).optional().default(''),
    captionUr: z.string().max(1000).optional().default(''),
    descriptionUr: z.string().max(4000).optional().default(''),
    hashtagsUr: z.array(z.string().max(60)).max(15).optional().default([]),
    graphicAssetId: z.string().nullable().optional(),
    graphicDataUrl: z.string().max(7_000_000).nullable().optional(),
    status: z.enum(['draft', 'ready', 'published', 'failed']).optional().default('draft'),
  });

  app.post('/api/drafts', requireAuth, (req: AuthedRequest, res) => {
    const parsed = draftSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid draft payload.' });
      return;
    }
    const d = parsed.data;
    if (d.sourceUrl && !isSafePublicUrl(d.sourceUrl)) {
      res.status(400).json({ error: 'Source URL must be a valid public http/https link.' });
      return;
    }
    const now = new Date().toISOString();
    const id = d.id || crypto.randomUUID();

    if (d.id) {
      const existing = db
        .prepare('SELECT user_id FROM drafts WHERE id = ?')
        .get(d.id) as { user_id: string } | undefined;
      if (existing && existing.user_id !== req.user!.id) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
    }

    db.prepare(
      `INSERT INTO drafts (
        id, user_id, story_id, source_name, source_url, verification_status,
        language, headline_en, caption_en, description_en, hashtags_en_json,
        headline_ur, caption_ur, description_ur, hashtags_ur_json,
        graphic_asset_id, graphic_data_url, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        story_id = excluded.story_id,
        source_name = excluded.source_name,
        source_url = excluded.source_url,
        verification_status = excluded.verification_status,
        language = excluded.language,
        headline_en = excluded.headline_en,
        caption_en = excluded.caption_en,
        description_en = excluded.description_en,
        hashtags_en_json = excluded.hashtags_en_json,
        headline_ur = excluded.headline_ur,
        caption_ur = excluded.caption_ur,
        description_ur = excluded.description_ur,
        hashtags_ur_json = excluded.hashtags_ur_json,
        graphic_asset_id = excluded.graphic_asset_id,
        graphic_data_url = excluded.graphic_data_url,
        status = excluded.status,
        updated_at = excluded.updated_at`,
    ).run(
      id,
      req.user!.id,
      d.storyId ?? null,
      d.sourceName,
      d.sourceUrl,
      d.verificationStatus,
      d.language,
      d.headlineEn,
      d.captionEn,
      d.descriptionEn,
      JSON.stringify(d.hashtagsEn),
      d.headlineUr,
      d.captionUr,
      d.descriptionUr,
      JSON.stringify(d.hashtagsUr),
      d.graphicAssetId ?? null,
      d.graphicDataUrl ?? null,
      d.status,
      now,
      now,
    );

    const saved = db.prepare('SELECT * FROM drafts WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({ draft: mapDraftRow(saved) });
  });

  app.delete('/api/drafts/:id', requireAuth, (req: AuthedRequest, res) => {
    const info = db
      .prepare('DELETE FROM drafts WHERE id = ? AND user_id = ?')
      .run(req.params.id, req.user!.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Draft not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ── REFERENCE GRAPHICS & LOGO LIBRARY ──────────────────────────────────────
  app.get('/api/graphics', (req: AuthedRequest, res) => {
    if (!req.user) {
      res.json({ graphics: [] });
      return;
    }
    const rows = db
      .prepare('SELECT * FROM graphics WHERE user_id = ? ORDER BY created_at DESC LIMIT 60')
      .all(req.user.id) as Record<string, unknown>[];
    res.json({ graphics: rows.map(mapGraphicRow) });
  });

  const uploadGraphicSchema = z.object({
    kind: z.enum(['reference', 'logo', 'generated']),
    name: z.string().trim().min(1).max(120),
    dataUrl: z.string().min(30).max(7_500_000),
    width: z.number().int().positive().max(8000).optional().nullable(),
    height: z.number().int().positive().max(8000).optional().nullable(),
    aspectRatio: z.string().max(20).optional().nullable(),
    analyzeWithAi: z.boolean().optional().default(false),
  });

  app.post('/api/graphics', requireAuth, async (req: AuthedRequest, res) => {
    const parsed = uploadGraphicSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid image upload payload.' });
      return;
    }
    const image = parseBase64Image(parsed.data.dataUrl);
    if (!image) {
      res.status(400).json({ error: 'Only PNG, JPEG, or WebP images up to 5 MB are allowed.' });
      return;
    }

    const id = crypto.randomUUID();
    const fileName = `${id}.${image.ext}`;
    const safePath = resolveSafeUploadPath(fileName);
    if (!safePath) {
      res.status(400).json({ error: 'Invalid upload filename.' });
      return;
    }
    fs.writeFileSync(safePath, image.buffer);

    let layoutTokens: GraphicLayoutTokens | null = null;
    if (parsed.data.kind === 'reference' && parsed.data.analyzeWithAi && isGeminiConfigured()) {
      try {
        layoutTokens = await analyzeReferenceGraphic(image.buffer, image.mimeType);
      } catch {
        layoutTokens = null;
      }
    }

    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO graphics (
        id, user_id, kind, name, mime_type, file_name, width, height, aspect_ratio,
        layout_tokens_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      req.user!.id,
      parsed.data.kind,
      parsed.data.name,
      image.mimeType,
      fileName,
      parsed.data.width ?? null,
      parsed.data.height ?? null,
      parsed.data.aspectRatio ?? null,
      layoutTokens ? JSON.stringify(layoutTokens) : null,
      now,
    );

    const row = db.prepare('SELECT * FROM graphics WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    res.status(201).json({ graphic: mapGraphicRow(row) });
  });

  app.post('/api/graphics/:id/analyze', requireAuth, async (req: AuthedRequest, res) => {
    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }
    const row = db
      .prepare('SELECT * FROM graphics WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Reference graphic not found.' });
      return;
    }
    const safePath = resolveSafeUploadPath(String(row.file_name));
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'Image file not found on server.' });
      return;
    }
    try {
      const buffer = fs.readFileSync(safePath);
      const tokens = await analyzeReferenceGraphic(buffer, String(row.mime_type));
      db.prepare('UPDATE graphics SET layout_tokens_json = ? WHERE id = ?').run(
        JSON.stringify(tokens),
        req.params.id,
      );
      const updated = db.prepare('SELECT * FROM graphics WHERE id = ?').get(req.params.id) as Record<
        string,
        unknown
      >;
      res.json({ graphic: mapGraphicRow(updated), tokens });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Reference analysis failed';
      res.status(502).json({ error: msg });
    }
  });

  app.delete('/api/graphics/:id', requireAuth, (req: AuthedRequest, res) => {
    const row = db
      .prepare('SELECT file_name FROM graphics WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user!.id) as { file_name: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Graphic not found.' });
      return;
    }
    const safePath = resolveSafeUploadPath(row.file_name);
    if (safePath && fs.existsSync(safePath)) {
      fs.unlinkSync(safePath);
    }
    db.prepare('DELETE FROM graphics WHERE id = ? AND user_id = ?').run(
      req.params.id,
      req.user!.id,
    );
    res.json({ ok: true });
  });

  // Confined upload asset serving
  app.get('/api/uploads/:filename', (req, res) => {
    const safePath = resolveSafeUploadPath(req.params.filename);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(safePath);
  });

  // ── META GRAPH API (FACEBOOK PAGES) ────────────────────────────────────────
  app.get('/api/meta/status', (req: AuthedRequest, res) => {
    res.json(getMetaConnectionStatus(req.user?.id ?? null));
  });

  app.get('/api/meta/auth-url', requireAuth, (req: AuthedRequest, res) => {
    try {
      const { url } = buildMetaAuthUrl(req.user!.id);
      res.json({ url });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Meta OAuth is not configured.';
      res.status(503).json({ error: msg });
    }
  });

  const metaCallbackHandler = async (req: Request, res: Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const oauthError =
      typeof req.query.error_description === 'string'
        ? req.query.error_description
        : typeof req.query.error === 'string'
          ? req.query.error
          : '';

    const renderPopupPage = (ok: boolean, message: string) => {
      const safeJson = JSON.stringify({
        type: ok ? 'META_OAUTH_SUCCESS' : 'META_OAUTH_ERROR',
        message,
      });
      const escapedMsg = message
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(`<!doctype html>
<html>
  <head><title>BM NEWS — Meta Connection</title></head>
  <body style="font-family:system-ui,sans-serif;background:#0B1220;color:#F1F5F9;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;">
    <div>
      <h2 style="margin:0 0 8px;color:#C9A24D;">BM NEWS</h2>
      <p style="margin:0;font-size:14px;opacity:0.9;">${escapedMsg}</p>
    </div>
    <script>
      if (window.opener) {
        window.opener.postMessage(${safeJson}, '*');
        setTimeout(function () { window.close(); }, 600);
      }
    </script>
  </body>
</html>`);
    };

    if (oauthError) {
      renderPopupPage(false, `Authorization declined: ${oauthError}`);
      return;
    }
    if (!code || !state) {
      renderPopupPage(false, 'Missing authorization code or state parameter.');
      return;
    }

    try {
      await handleMetaOAuthCallback(code, state);
      renderPopupPage(true, 'Facebook account connected successfully. Closing window…');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to complete Facebook connection.';
      renderPopupPage(false, msg);
    }
  };

  app.get(['/api/meta/callback', '/api/meta/callback/'], metaCallbackHandler);

  app.post('/api/meta/refresh', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const status = await syncMetaAccountDetails(req.user!.id);
      res.json(status);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to refresh Meta connection.';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/meta/select-page', requireAuth, async (req: AuthedRequest, res) => {
    const schema = z.object({ pageId: z.string().min(1).max(80) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid pageId is required.' });
      return;
    }
    try {
      const status = await selectFacebookPage(req.user!.id, parsed.data.pageId);
      res.json(status);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to select Facebook Page.';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/meta/disconnect', requireAuth, (req: AuthedRequest, res) => {
    disconnectMeta(req.user!.id);
    res.json(getMetaConnectionStatus(req.user!.id));
  });

  // ── PUBLISHING & HISTORY ───────────────────────────────────────────────────
  const publishSchema = z.object({
    draftId: z.string().nullable().optional(),
    storyId: z.string().nullable().optional(),
    storyTitle: z.string().trim().min(2).max(300),
    message: z.string().trim().min(5).max(8000),
    sourceUrl: z.string().max(500).optional().default(''),
    language: z.enum(['en', 'ur', 'both']).optional().default('both'),
    verificationStatus: z
      .enum(['unverified', 'developing', 'confirmed', 'disputed'])
      .optional()
      .default('unverified'),
    graphicDataUrl: z.string().max(7_500_000).nullable().optional(),
    mode: z.enum(['manual', 'automated']).optional().default('manual'),
  });

  app.post('/api/publish/facebook', requireAuth, async (req: AuthedRequest, res) => {
    const parsed = publishSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid publishing request payload.' });
      return;
    }
    if (parsed.data.sourceUrl && !isSafePublicUrl(parsed.data.sourceUrl)) {
      res.status(400).json({ error: 'Source URL must be a valid public http/https link.' });
      return;
    }

    let trendScore: number | undefined;
    let sourceCount: number | undefined;
    if (parsed.data.storyId) {
      const storyRow = db
        .prepare('SELECT trend_score, source_count FROM stories WHERE id = ?')
        .get(parsed.data.storyId) as { trend_score: number; source_count: number } | undefined;
      if (storyRow) {
        trendScore = storyRow.trend_score;
        sourceCount = storyRow.source_count;
      }
    }

    const record = await publishToFacebookPage({
      userId: req.user!.id,
      draftId: parsed.data.draftId ?? null,
      storyId: parsed.data.storyId ?? null,
      storyTitle: parsed.data.storyTitle,
      message: parsed.data.message,
      sourceUrl: parsed.data.sourceUrl,
      language: parsed.data.language,
      verificationStatus: parsed.data.verificationStatus,
      trendScore,
      sourceCount,
      graphicDataUrl: parsed.data.graphicDataUrl ?? null,
      mode: parsed.data.mode,
    });

    const httpCode = record.status === 'published' ? 200 : 422;
    res.status(httpCode).json({ record });
  });

  app.post('/api/publish/:id/retry', requireAuth, async (req: AuthedRequest, res) => {
    const row = db
      .prepare('SELECT * FROM publishing_history WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Publishing record not found.' });
      return;
    }
    const draft = row.draft_id
      ? (db
          .prepare('SELECT * FROM drafts WHERE id = ? AND user_id = ?')
          .get(String(row.draft_id), req.user!.id) as Record<string, unknown> | undefined)
      : undefined;

    if (!draft) {
      res.status(400).json({ error: 'Original draft is no longer available to retry.' });
      return;
    }
    const d = mapDraftRow(draft);
    const parts: string[] = [];
    if (d.language === 'en' || d.language === 'both') {
      parts.push(
        [d.headlineEn, d.captionEn, d.descriptionEn, d.hashtagsEn.join(' ')].filter(Boolean).join('\n\n'),
      );
    }
    if (d.language === 'ur' || d.language === 'both') {
      parts.push(
        [d.headlineUr, d.captionUr, d.descriptionUr, d.hashtagsUr.join(' ')].filter(Boolean).join('\n\n'),
      );
    }
    if (d.sourceName && d.sourceUrl) {
      parts.push(`Source: ${d.sourceName} — ${d.sourceUrl}`);
    }

    const record = await publishToFacebookPage({
      userId: req.user!.id,
      draftId: d.id,
      storyId: d.storyId,
      storyTitle: d.headlineEn || d.headlineUr || String(row.story_title),
      message: parts.join('\n\n—\n\n'),
      sourceUrl: d.sourceUrl,
      language: d.language,
      verificationStatus: d.verificationStatus,
      graphicDataUrl: d.graphicDataUrl,
      mode: 'manual',
    });

    res.status(record.status === 'published' ? 200 : 422).json({ record });
  });

  app.get('/api/history', (req: AuthedRequest, res) => {
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';
    const where: string[] = [];
    const params: unknown[] = [];

    if (req.user) {
      where.push('user_id = ?');
      params.push(req.user.id);
    } else {
      // Unauthenticated preview sees empty private publishing history
      res.json({ records: [] });
      return;
    }

    if (statusFilter !== 'all') {
      where.push('status = ?');
      params.push(statusFilter);
    }

    const rows = db
      .prepare(
        `SELECT * FROM publishing_history
         ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
         ORDER BY created_at DESC LIMIT 100`,
      )
      .all(...params) as Record<string, unknown>[];

    res.json({ records: rows.map(mapPublishingRecord) });
  });

  // ── SETTINGS ───────────────────────────────────────────────────────────────
  app.get('/api/settings', (_req, res) => {
    res.json({ settings: getPlatformSettings() });
  });

  const settingsSchema = z.object({
    globalPaused: z.boolean().optional(),
    autoPublishEnabled: z.boolean().optional(),
    discoveryIntervalMinutes: z.number().int().min(5).max(120).optional(),
    minTrendScoreToPublish: z.number().min(30).max(100).optional(),
    minSourcesToPublish: z.number().int().min(1).max(10).optional(),
    requireVerificationForAutoPublish: z.boolean().optional(),
    duplicateCooldownHours: z.number().int().min(1).max(168).optional(),
    preventRepeatedGraphics: z.boolean().optional(),
    defaultPostLanguage: z.enum(['en', 'ur', 'both']).optional(),
    regionPriorities: z.record(z.string(), z.number().min(0).max(100)).optional(),
  });

  app.put('/api/settings', requireAuth, (req, res) => {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings configuration.' });
      return;
    }
    const current = getPlatformSettings();
    const intervalChanged =
      parsed.data.discoveryIntervalMinutes !== undefined &&
      parsed.data.discoveryIntervalMinutes !== current.discoveryIntervalMinutes;

    const updated = savePlatformSettings({
      ...current,
      ...parsed.data,
      regionPriorities: parsed.data.regionPriorities
        ? { ...current.regionPriorities, ...parsed.data.regionPriorities }
        : current.regionPriorities,
    });

    if (parsed.data.regionPriorities) {
      recomputeAllTrendScores();
    }
    if (intervalChanged) {
      startDiscoveryScheduler();
    }

    res.json({ settings: updated });
  });

  // Quick global pause toggle
  app.post('/api/settings/pause', requireAuth, (req, res) => {
    const schema = z.object({ paused: z.boolean() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'paused boolean is required.' });
      return;
    }
    const current = getPlatformSettings();
    const updated = savePlatformSettings({ ...current, globalPaused: parsed.data.paused });
    res.json({ settings: updated });
  });

  // ── VITE / STATIC FRONTEND SERVING ─────────────────────────────────────────
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`[BM NEWS] Server listening on http://0.0.0.0:${port}`);
    // Start independent 15-minute cloud discovery scheduler
    startDiscoveryScheduler();
  });
}

void startServer();
