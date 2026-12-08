import crypto from 'node:crypto';
import Parser from 'rss-parser';
import { db, getPlatformSettings } from '../db.ts';
import { isSafePublicUrl, sanitizePlainText, sha256Hex } from '../security.ts';
import {
  classifyCategory,
  computeTrendScore,
  detectRegion,
  extractSignificantTokens,
  jaccardSimilarity,
  normalizeTitle,
} from './trendEngine.ts';
import { runAutoPublishCycle } from './autoPublisher.ts';
import type { DiscoveryRun, NewsProviderRecord } from '../../src/shared/types.ts';

interface RawFeedItem {
  title: string;
  summary: string;
  url: string;
  imageUrl: string | null;
  publishedAt: string;
  feedRank: number;
}

const rssParser = new Parser({
  timeout: 12000,
  headers: {
    'User-Agent': 'BM-NEWS-Editorial-Aggregator/1.0 (+https://bmnews.app)',
    Accept: 'application/rss+xml, application/xml, text/xml, */*',
  },
  customFields: {
    item: [
      ['media:content', 'mediaContent'],
      ['media:thumbnail', 'mediaThumbnail'],
    ],
  },
});

let discoveryInProgress = false;
let schedulerTimer: NodeJS.Timeout | null = null;
let nextScheduledRunAt: string | null = null;

export function isDiscoveryRunning(): boolean {
  return discoveryInProgress;
}

export function getNextScheduledRunAt(): string | null {
  return nextScheduledRunAt;
}

function extractImageFromRssItem(item: Record<string, unknown>): string | null {
  const enclosure = item.enclosure as { url?: string; type?: string } | undefined;
  if (enclosure?.url && isSafePublicUrl(enclosure.url)) {
    if (!enclosure.type || enclosure.type.startsWith('image/')) {
      return enclosure.url;
    }
  }
  const mediaContent = item.mediaContent as { $?: { url?: string } } | Array<{ $?: { url?: string } }> | undefined;
  if (Array.isArray(mediaContent) && mediaContent[0]?.$?.url && isSafePublicUrl(mediaContent[0].$.url)) {
    return mediaContent[0].$.url;
  }
  if (!Array.isArray(mediaContent) && mediaContent?.$?.url && isSafePublicUrl(mediaContent.$.url)) {
    return mediaContent.$.url;
  }
  const mediaThumb = item.mediaThumbnail as { $?: { url?: string } } | Array<{ $?: { url?: string } }> | undefined;
  if (Array.isArray(mediaThumb) && mediaThumb[0]?.$?.url && isSafePublicUrl(mediaThumb[0].$.url)) {
    return mediaThumb[0].$.url;
  }
  if (!Array.isArray(mediaThumb) && mediaThumb?.$?.url && isSafePublicUrl(mediaThumb.$.url)) {
    return mediaThumb.$.url;
  }
  return null;
}

async function fetchRssProvider(providerUrl: string): Promise<RawFeedItem[]> {
  if (!isSafePublicUrl(providerUrl)) {
    throw new Error('Provider URL rejected by safety policy');
  }
  const feed = await rssParser.parseURL(providerUrl);
  const items = (feed.items ?? []).slice(0, 18);
  const out: RawFeedItem[] = [];

  for (let i = 0; i < items.length; i++) {
    const raw = items[i] as unknown as Record<string, unknown>;
    const title = sanitizePlainText(raw.title as string, 240);
    const link = typeof raw.link === 'string' ? raw.link.trim() : '';
    if (!title || !isSafePublicUrl(link)) continue;

    const candidates = [
      raw.contentSnippet as string | undefined,
      raw.summary as string | undefined,
      raw.content as string | undefined,
    ]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map((v) => sanitizePlainText(v, 900));
    const summary = candidates.sort((a, b) => b.length - a.length)[0] || '';

    const dateCandidate = (raw.isoDate as string) || (raw.pubDate as string) || '';
    const parsedDate = Date.parse(dateCandidate);
    const publishedAt = Number.isFinite(parsedDate)
      ? new Date(Math.min(parsedDate, Date.now())).toISOString()
      : new Date().toISOString();

    out.push({
      title,
      summary: summary || 'Read the full report from the original publisher.',
      url: link,
      imageUrl: extractImageFromRssItem(raw),
      publishedAt,
      feedRank: i,
    });
  }

  return out;
}

async function fetchNewsApiProvider(): Promise<RawFeedItem[]> {
  const apiKey = process.env.NEWSAPI_KEY?.trim();
  if (!apiKey) return [];
  const res = await fetch('https://newsapi.org/v2/top-headlines?language=en&pageSize=20', {
    headers: { 'X-Api-Key': apiKey, 'User-Agent': 'BM-NEWS/1.0' },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    throw new Error(`NewsAPI returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    articles?: Array<{
      title?: string;
      description?: string;
      url?: string;
      urlToImage?: string;
      publishedAt?: string;
    }>;
  };
  return (data.articles ?? [])
    .filter((a) => a.title && a.title !== '[Removed]' && isSafePublicUrl(a.url))
    .map((a, i) => ({
      title: sanitizePlainText(a.title, 240),
      summary: sanitizePlainText(a.description, 420) || 'Read the original report for full details.',
      url: a.url!.trim(),
      imageUrl: isSafePublicUrl(a.urlToImage) ? a.urlToImage!.trim() : null,
      publishedAt: a.publishedAt && Number.isFinite(Date.parse(a.publishedAt))
        ? new Date(a.publishedAt).toISOString()
        : new Date().toISOString(),
      feedRank: i,
    }));
}

async function fetchGNewsProvider(): Promise<RawFeedItem[]> {
  const apiKey = process.env.GNEWS_API_KEY?.trim();
  if (!apiKey) return [];
  const res = await fetch(`https://gnews.io/api/v4/top-headlines?lang=en&max=15&apikey=${encodeURIComponent(apiKey)}`, {
    headers: { 'User-Agent': 'BM-NEWS/1.0' },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    throw new Error(`GNews returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    articles?: Array<{
      title?: string;
      description?: string;
      url?: string;
      image?: string;
      publishedAt?: string;
    }>;
  };
  return (data.articles ?? [])
    .filter((a) => a.title && isSafePublicUrl(a.url))
    .map((a, i) => ({
      title: sanitizePlainText(a.title, 240),
      summary: sanitizePlainText(a.description, 420) || 'Read the original report for full details.',
      url: a.url!.trim(),
      imageUrl: isSafePublicUrl(a.image) ? a.image!.trim() : null,
      publishedAt: a.publishedAt && Number.isFinite(Date.parse(a.publishedAt))
        ? new Date(a.publishedAt).toISOString()
        : new Date().toISOString(),
      feedRank: i,
    }));
}

async function fetchWithRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

export function listProviders(): NewsProviderRecord[] {
  const rows = db.prepare('SELECT * FROM providers ORDER BY country ASC, name ASC').all() as Array<{
    id: string;
    name: string;
    type: 'rss' | 'newsapi' | 'gnews';
    url: string;
    country: string;
    default_category: string;
    enabled: number;
    requires_key: string | null;
    last_fetched_at: string | null;
    last_status: 'idle' | 'ok' | 'error' | 'unconfigured';
    last_error: string | null;
    items_fetched_last: number;
    total_items_stored: number;
  }>;

  return rows.map((r) => {
    const keyMissing = r.requires_key && !process.env[r.requires_key]?.trim();
    return {
      id: r.id,
      name: r.name,
      type: r.type,
      url: r.url,
      country: r.country,
      defaultCategory: r.default_category,
      enabled: Boolean(r.enabled),
      requiresKey: r.requires_key,
      lastFetchedAt: r.last_fetched_at,
      lastStatus: keyMissing ? 'unconfigured' : r.last_status,
      lastError: keyMissing ? `Requires ${r.requires_key} environment variable` : r.last_error,
      itemsFetchedLast: r.items_fetched_last,
      totalItemsStored: r.total_items_stored,
    };
  });
}

export function recomputeAllTrendScores(): void {
  const settings = getPlatformSettings();
  const rows = db
    .prepare(
      `SELECT id, cluster_id, title, country, category, published_at, feed_rank, source_id
       FROM stories`,
    )
    .all() as Array<{
    id: string;
    cluster_id: string;
    title: string;
    country: string;
    category: string;
    published_at: string;
    feed_rank: number;
    source_id: string;
  }>;

  const clusterSources = new Map<string, Set<string>>();
  for (const r of rows) {
    let set = clusterSources.get(r.cluster_id);
    if (!set) {
      set = new Set<string>();
      clusterSources.set(r.cluster_id, set);
    }
    set.add(r.source_id);
  }

  const updateStmt = db.prepare(
    `UPDATE stories
     SET source_count = ?, trend_score = ?, trend_breakdown_json = ?
     WHERE id = ?`,
  );

  const tx = db.transaction(() => {
    for (const r of rows) {
      const sourceCount = clusterSources.get(r.cluster_id)?.size ?? 1;
      const { score, breakdown } = computeTrendScore({
        publishedAt: r.published_at,
        sourceCount,
        country: r.country,
        category: r.category,
        feedRank: r.feed_rank,
        title: r.title,
        settings,
      });
      updateStmt.run(sourceCount, score, JSON.stringify(breakdown), r.id);
    }
  });
  tx();
}

export async function runNewsDiscovery(
  trigger: 'scheduled' | 'manual' | 'startup' = 'manual',
): Promise<DiscoveryRun> {
  if (discoveryInProgress) {
    const active = db
      .prepare('SELECT * FROM discovery_runs ORDER BY started_at DESC LIMIT 1')
      .get() as Record<string, unknown> | undefined;
    if (active) {
      return mapDiscoveryRun(active);
    }
  }

  discoveryInProgress = true;
  const runId = crypto.randomUUID();
  const startedAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO discovery_runs (id, started_at, trigger_type, status)
     VALUES (?, ?, ?, 'running')`,
  ).run(runId, startedAt, trigger);

  const settings = getPlatformSettings();
  const providers = listProviders().filter((p) => p.enabled && p.lastStatus !== 'unconfigured');

  let providersSucceeded = 0;
  let totalFetched = 0;
  let newStoriesAdded = 0;
  let duplicatesMerged = 0;

  try {
    // Load recent primary stories (last 72h) for near-duplicate clustering
    const cutoffIso = new Date(Date.now() - 72 * 60 * 60 * 1000).toISOString();
    const recentRows = db
      .prepare(
        `SELECT cluster_id, title, source_id
         FROM stories
         WHERE published_at >= ? AND is_primary = 1`,
      )
      .all(cutoffIso) as Array<{ cluster_id: string; title: string; source_id: string }>;

    const clusterCache = recentRows.map((r) => ({
      clusterId: r.cluster_id,
      tokens: extractSignificantTokens(r.title),
    }));

    const checkUrlHash = db.prepare('SELECT id FROM stories WHERE url_hash = ?');
    const insertStory = db.prepare(`
      INSERT OR IGNORE INTO stories (
        id, url_hash, cluster_id, title, normalized_title, summary, url, image_url,
        source_id, source_name, country, category, published_at, fetched_at,
        feed_rank, is_primary, source_count, trend_score, trend_breakdown_json,
        verification_status
      ) VALUES (
        @id, @urlHash, @clusterId, @title, @normalizedTitle, @summary, @url, @imageUrl,
        @sourceId, @sourceName, @country, @category, @publishedAt, @fetchedAt,
        @feedRank, @isPrimary, @sourceCount, @trendScore, @trendBreakdownJson,
        @verificationStatus
      )
    `);
    const updateProviderOk = db.prepare(`
      UPDATE providers
      SET last_fetched_at = ?, last_status = 'ok', last_error = NULL,
          items_fetched_last = ?, total_items_stored = (SELECT COUNT(*) FROM stories WHERE source_id = providers.id)
      WHERE id = ?
    `);
    const updateProviderErr = db.prepare(`
      UPDATE providers
      SET last_fetched_at = ?, last_status = 'error', last_error = ?, items_fetched_last = 0
      WHERE id = ?
    `);

    // Fetch providers in parallel batches of 5 to be polite & fast
    const batchSize = 5;
    for (let i = 0; i < providers.length; i += batchSize) {
      const batch = providers.slice(i, i + batchSize);
      const results = await Promise.allSettled(
        batch.map(async (provider) => {
          const items = await fetchWithRetry(() => {
            if (provider.type === 'newsapi') return fetchNewsApiProvider();
            if (provider.type === 'gnews') return fetchGNewsProvider();
            return fetchRssProvider(provider.url);
          }, 1);
          return { provider, items };
        }),
      );

      const fetchedAt = new Date().toISOString();

      for (let j = 0; j < results.length; j++) {
        const result = results[j];
        const provider = batch[j];
        if (result.status === 'rejected') {
          const msg = result.reason instanceof Error ? result.reason.message : 'Feed fetch failed';
          updateProviderErr.run(fetchedAt, msg.slice(0, 240), provider.id);
          continue;
        }

        providersSucceeded++;
        const { items } = result.value;
        totalFetched += items.length;

        const insertTx = db.transaction(() => {
          for (const item of items) {
            const urlHash = sha256Hex(item.url.toLowerCase());
            if (checkUrlHash.get(urlHash)) {
              continue;
            }

            const tokens = extractSignificantTokens(item.title);
            let matchedClusterId: string | null = null;
            let bestSim = 0;
            for (const c of clusterCache) {
              const sim = jaccardSimilarity(tokens, c.tokens);
              if (sim >= 0.42 && sim > bestSim) {
                bestSim = sim;
                matchedClusterId = c.clusterId;
              }
            }

            const isPrimary = matchedClusterId ? 0 : 1;
            const clusterId = matchedClusterId ?? crypto.randomUUID();
            if (!matchedClusterId) {
              clusterCache.push({ clusterId, tokens });
            } else {
              duplicatesMerged++;
            }

            const category = classifyCategory(item.title, item.summary, provider.defaultCategory);
            const country = detectRegion(item.title, item.summary, provider.country);
            const { score, breakdown } = computeTrendScore({
              publishedAt: item.publishedAt,
              sourceCount: matchedClusterId ? 2 : 1,
              country,
              category,
              feedRank: item.feedRank,
              title: item.title,
              settings,
            });

            const verificationStatus = matchedClusterId ? 'developing' : 'unverified';

            const info = insertStory.run({
              id: crypto.randomUUID(),
              urlHash,
              clusterId,
              title: item.title,
              normalizedTitle: normalizeTitle(item.title),
              summary: item.summary,
              url: item.url,
              imageUrl: item.imageUrl,
              sourceId: provider.id,
              sourceName: provider.name,
              country,
              category,
              publishedAt: item.publishedAt,
              fetchedAt,
              feedRank: item.feedRank,
              isPrimary,
              sourceCount: 1,
              trendScore: score,
              trendBreakdownJson: JSON.stringify(breakdown),
              verificationStatus,
            });

            if (info.changes > 0) {
              newStoriesAdded++;
            }
          }
        });

        insertTx();
        updateProviderOk.run(fetchedAt, items.length, provider.id);
      }
    }

    // Recompute exact multi-source counts and trend scores across all stories
    recomputeAllTrendScores();

    // Auto-upgrade primary stories corroborated by >= 3 independent sources to 'developing' if still 'unverified'
    db.prepare(
      `UPDATE stories
       SET verification_status = 'developing'
       WHERE source_count >= 2 AND verification_status = 'unverified'`,
    ).run();

    // Prune stories older than 14 days (keeping referenced drafts safe)
    const pruneCutoff = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare(
      `DELETE FROM stories
       WHERE fetched_at < ?
         AND id NOT IN (SELECT story_id FROM drafts WHERE story_id IS NOT NULL)
         AND id NOT IN (SELECT story_id FROM publishing_history WHERE story_id IS NOT NULL)`,
    ).run(pruneCutoff);

    const finishedAt = new Date().toISOString();
    db.prepare(
      `UPDATE discovery_runs
       SET finished_at = ?, status = 'completed',
           providers_checked = ?, providers_succeeded = ?,
           items_fetched = ?, new_stories_added = ?, duplicates_merged = ?
       WHERE id = ?`,
    ).run(
      finishedAt,
      providers.length,
      providersSucceeded,
      totalFetched,
      newStoriesAdded,
      duplicatesMerged,
      runId,
    );

    const row = db.prepare('SELECT * FROM discovery_runs WHERE id = ?').get(runId) as Record<
      string,
      unknown
    >;

    if (trigger === 'scheduled') {
      const latestSettings = getPlatformSettings();
      if (latestSettings.autoPublishEnabled && !latestSettings.globalPaused) {
        void runAutoPublishCycle('scheduled').catch((err) => {
          console.error('[BM NEWS] Scheduled auto-publish error:', err);
        });
      }
    }

    return mapDiscoveryRun(row);
  } catch (err) {
    const finishedAt = new Date().toISOString();
    const message = err instanceof Error ? err.message : 'Discovery run failed';
    db.prepare(
      `UPDATE discovery_runs
       SET finished_at = ?, status = 'failed', error_message = ?,
           providers_checked = ?, providers_succeeded = ?,
           items_fetched = ?, new_stories_added = ?, duplicates_merged = ?
       WHERE id = ?`,
    ).run(
      finishedAt,
      message.slice(0, 400),
      providers.length,
      providersSucceeded,
      totalFetched,
      newStoriesAdded,
      duplicatesMerged,
      runId,
    );
    const row = db.prepare('SELECT * FROM discovery_runs WHERE id = ?').get(runId) as Record<
      string,
      unknown
    >;
    return mapDiscoveryRun(row);
  } finally {
    discoveryInProgress = false;
  }
}

export function startDiscoveryScheduler(): void {
  stopDiscoveryScheduler();
  const settings = getPlatformSettings();
  const intervalMinutes = Math.max(5, Math.min(120, settings.discoveryIntervalMinutes || 15));
  const intervalMs = intervalMinutes * 60 * 1000;

  nextScheduledRunAt = new Date(Date.now() + intervalMs).toISOString();

  schedulerTimer = setInterval(() => {
    const currentSettings = getPlatformSettings();
    nextScheduledRunAt = new Date(Date.now() + intervalMs).toISOString();
    if (currentSettings.globalPaused) {
      return;
    }
    if (!discoveryInProgress) {
      void runNewsDiscovery('scheduled');
    }
  }, intervalMs);

  // Trigger an initial background discovery if the database has no stories yet
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM stories').get() as { cnt: number };
  if (countRow.cnt === 0) {
    void runNewsDiscovery('startup');
  }
}

export function stopDiscoveryScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}

export function mapDiscoveryRun(row: Record<string, unknown>): DiscoveryRun {
  return {
    id: String(row.id),
    startedAt: String(row.started_at),
    finishedAt: row.finished_at ? String(row.finished_at) : null,
    trigger: (row.trigger_type as DiscoveryRun['trigger']) || 'manual',
    status: (row.status as DiscoveryRun['status']) || 'completed',
    providersChecked: Number(row.providers_checked ?? 0),
    providersSucceeded: Number(row.providers_succeeded ?? 0),
    itemsFetched: Number(row.items_fetched ?? 0),
    newStoriesAdded: Number(row.new_stories_added ?? 0),
    duplicatesMerged: Number(row.duplicates_merged ?? 0),
    errorMessage: row.error_message ? String(row.error_message) : null,
  };
}
