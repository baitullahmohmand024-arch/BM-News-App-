import Database from 'better-sqlite3';
import path from 'node:path';
import { DATA_DIR, ensureDataDirs } from './security.ts';
import type { PlatformSettings } from '../src/shared/types.ts';

ensureDataDirs();

const DB_PATH = path.resolve(DATA_DIR, 'bmnews.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export const DEFAULT_SETTINGS: PlatformSettings = {
  globalPaused: false,
  autoPublishEnabled: true, // Enabled for automatic Urdu picture posting to BM News Facebook Page
  discoveryIntervalMinutes: 15,
  minTrendScoreToPublish: 58,
  minSourcesToPublish: 1,
  requireVerificationForAutoPublish: false,
  duplicateCooldownHours: 24,
  preventRepeatedGraphics: true,
  defaultPostLanguage: 'ur',
  quietHoursEnabled: true,
  quietHoursStartHour: 0, // 12:00 AM PKT
  quietHoursEndHour: 5, // 5:00 AM PKT (Fajr / Subh)
  quietHoursTimezone: 'Asia/Karachi',
  regionPriorities: {
    Pakistan: 100,
    'United States': 90,
    'United Kingdom': 85,
    China: 85,
    India: 85,
    Afghanistan: 80,
    'Middle East': 90,
    Turkey: 80,
    Global: 60,
  },
  updatedAt: new Date().toISOString(),
};

interface SeedProvider {
  id: string;
  name: string;
  type: 'rss' | 'newsapi' | 'gnews';
  url: string;
  country: string;
  defaultCategory: string;
  enabled: number;
  requiresKey: string | null;
}

const SEED_PROVIDERS: SeedProvider[] = [
  // Pakistan — Urdu (Primary Trending & Breaking Feeds)
  {
    id: 'rss-bbc-urdu',
    name: 'BBC Urdu',
    type: 'rss',
    url: 'https://feeds.bbci.co.uk/urdu/rss.xml',
    country: 'Pakistan',
    defaultCategory: 'Breaking News',
    enabled: 1,
    requiresKey: null,
  },
  {
    id: 'rss-express-urdu',
    name: 'Express News Urdu',
    type: 'rss',
    url: 'https://www.express.pk/feed/',
    country: 'Pakistan',
    defaultCategory: 'Breaking News',
    enabled: 1,
    requiresKey: null,
  },
  {
    id: 'rss-jang-urdu',
    name: 'Jang News Urdu',
    type: 'rss',
    url: 'https://jang.com.pk/rss/1/1',
    country: 'Pakistan',
    defaultCategory: 'Breaking News',
    enabled: 1,
    requiresKey: null,
  },
  {
    id: 'rss-dw-urdu',
    name: 'DW Urdu',
    type: 'rss',
    url: 'https://rss.dw.com/xml/rss-urd-all',
    country: 'Pakistan',
    defaultCategory: 'World',
    enabled: 1,
    requiresKey: null,
  },
  // Pakistan — English corroboration feeds
  {
    id: 'rss-dawn',
    name: 'Dawn News',
    type: 'rss',
    url: 'https://www.dawn.com/feeds/home',
    country: 'Pakistan',
    defaultCategory: 'World',
    enabled: 1,
    requiresKey: null,
  },
  {
    id: 'rss-tribune-pk',
    name: 'The Express Tribune',
    type: 'rss',
    url: 'https://tribune.com.pk/feed/home',
    country: 'Pakistan',
    defaultCategory: 'World',
    enabled: 1,
    requiresKey: null,
  },
  // Global / United Kingdom
  {
    id: 'rss-bbc-world',
    name: 'BBC News World',
    type: 'rss',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    country: 'United Kingdom',
    defaultCategory: 'World',
    enabled: 1,
    requiresKey: null,
  },
  {
    id: 'rss-guardian-world',
    name: 'The Guardian World',
    type: 'rss',
    url: 'https://www.theguardian.com/world/rss',
    country: 'United Kingdom',
    defaultCategory: 'World',
    enabled: 1,
    requiresKey: null,
  },
  // United States
  {
    id: 'rss-npr-world',
    name: 'NPR World',
    type: 'rss',
    url: 'https://feeds.npr.org/1004/rss.xml',
    country: 'United States',
    defaultCategory: 'World',
    enabled: 1,
    requiresKey: null,
  },
  {
    id: 'rss-nyt-world',
    name: 'New York Times World',
    type: 'rss',
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml',
    country: 'United States',
    defaultCategory: 'World',
    enabled: 1,
    requiresKey: null,
  },
  // Middle East
  {
    id: 'rss-aljazeera',
    name: 'Al Jazeera',
    type: 'rss',
    url: 'https://www.aljazeera.com/xml/rss/all.xml',
    country: 'Middle East',
    defaultCategory: 'World',
    enabled: 1,
    requiresKey: null,
  },
  // Turkey
  {
    id: 'rss-aa-turkey',
    name: 'Anadolu Agency',
    type: 'rss',
    url: 'https://www.aa.com.tr/en/rss/default?cat=world',
    country: 'Turkey',
    defaultCategory: 'World',
    enabled: 1,
    requiresKey: null,
  },
  // India
  {
    id: 'rss-thehindu',
    name: 'The Hindu',
    type: 'rss',
    url: 'https://www.thehindu.com/news/international/feeder/default.rss',
    country: 'India',
    defaultCategory: 'World',
    enabled: 1,
    requiresKey: null,
  },
  // China / Asia
  {
    id: 'rss-scmp',
    name: 'South China Morning Post',
    type: 'rss',
    url: 'https://www.scmp.com/rss/91/feed',
    country: 'China',
    defaultCategory: 'World',
    enabled: 1,
    requiresKey: null,
  },
  // Afghanistan
  {
    id: 'rss-tolonews',
    name: 'TOLOnews',
    type: 'rss',
    url: 'https://tolonews.com/rss.xml',
    country: 'Afghanistan',
    defaultCategory: 'World',
    enabled: 1,
    requiresKey: null,
  },
  // Technology & Science & Business
  {
    id: 'rss-bbc-tech',
    name: 'BBC Technology',
    type: 'rss',
    url: 'https://feeds.bbci.co.uk/news/technology/rss.xml',
    country: 'Global',
    defaultCategory: 'Technology',
    enabled: 1,
    requiresKey: null,
  },
  {
    id: 'rss-bbc-business',
    name: 'BBC Business',
    type: 'rss',
    url: 'https://feeds.bbci.co.uk/news/business/rss.xml',
    country: 'Global',
    defaultCategory: 'Business',
    enabled: 1,
    requiresKey: null,
  },
  {
    id: 'rss-bbc-science',
    name: 'BBC Science & Environment',
    type: 'rss',
    url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml',
    country: 'Global',
    defaultCategory: 'Science',
    enabled: 1,
    requiresKey: null,
  },
  {
    id: 'rss-bbc-health',
    name: 'BBC Health',
    type: 'rss',
    url: 'https://feeds.bbci.co.uk/news/health/rss.xml',
    country: 'Global',
    defaultCategory: 'Health',
    enabled: 1,
    requiresKey: null,
  },
  {
    id: 'rss-bbc-sport',
    name: 'BBC Sport',
    type: 'rss',
    url: 'https://feeds.bbci.co.uk/sport/rss.xml',
    country: 'Global',
    defaultCategory: 'Sports',
    enabled: 1,
    requiresKey: null,
  },
  // Optional API providers (activate automatically when keys are configured in env)
  {
    id: 'api-newsapi',
    name: 'NewsAPI.org Top Headlines',
    type: 'newsapi',
    url: 'https://newsapi.org/v2/top-headlines',
    country: 'Global',
    defaultCategory: 'Breaking News',
    enabled: 1,
    requiresKey: 'NEWSAPI_KEY',
  },
  {
    id: 'api-gnews',
    name: 'GNews Global API',
    type: 'gnews',
    url: 'https://gnews.io/api/v4/top-headlines',
    country: 'Global',
    defaultCategory: 'World',
    enabled: 1,
    requiresKey: 'GNEWS_API_KEY',
  },
];

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'editor',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS providers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      url TEXT NOT NULL,
      country TEXT NOT NULL,
      default_category TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      requires_key TEXT,
      last_fetched_at TEXT,
      last_status TEXT NOT NULL DEFAULT 'idle',
      last_error TEXT,
      items_fetched_last INTEGER NOT NULL DEFAULT 0,
      total_items_stored INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS stories (
      id TEXT PRIMARY KEY,
      url_hash TEXT UNIQUE NOT NULL,
      cluster_id TEXT NOT NULL,
      title TEXT NOT NULL,
      normalized_title TEXT NOT NULL,
      summary TEXT NOT NULL,
      url TEXT NOT NULL,
      image_url TEXT,
      source_id TEXT NOT NULL,
      source_name TEXT NOT NULL,
      country TEXT NOT NULL,
      category TEXT NOT NULL,
      published_at TEXT NOT NULL,
      fetched_at TEXT NOT NULL,
      feed_rank INTEGER NOT NULL DEFAULT 10,
      is_primary INTEGER NOT NULL DEFAULT 1,
      source_count INTEGER NOT NULL DEFAULT 1,
      trend_score REAL NOT NULL DEFAULT 0,
      trend_breakdown_json TEXT NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'unverified',
      verification_report_json TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_stories_cluster ON stories(cluster_id);
    CREATE INDEX IF NOT EXISTS idx_stories_published ON stories(published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_stories_trend ON stories(trend_score DESC);
    CREATE INDEX IF NOT EXISTS idx_stories_country ON stories(country);
    CREATE INDEX IF NOT EXISTS idx_stories_category ON stories(category);

    CREATE TABLE IF NOT EXISTS discovery_runs (
      id TEXT PRIMARY KEY,
      started_at TEXT NOT NULL,
      finished_at TEXT,
      trigger_type TEXT NOT NULL,
      status TEXT NOT NULL,
      providers_checked INTEGER NOT NULL DEFAULT 0,
      providers_succeeded INTEGER NOT NULL DEFAULT 0,
      items_fetched INTEGER NOT NULL DEFAULT 0,
      new_stories_added INTEGER NOT NULL DEFAULT 0,
      duplicates_merged INTEGER NOT NULL DEFAULT 0,
      error_message TEXT
    );

    CREATE TABLE IF NOT EXISTS drafts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      story_id TEXT,
      source_name TEXT NOT NULL DEFAULT '',
      source_url TEXT NOT NULL DEFAULT '',
      verification_status TEXT NOT NULL DEFAULT 'unverified',
      language TEXT NOT NULL DEFAULT 'both',
      headline_en TEXT NOT NULL DEFAULT '',
      caption_en TEXT NOT NULL DEFAULT '',
      description_en TEXT NOT NULL DEFAULT '',
      hashtags_en_json TEXT NOT NULL DEFAULT '[]',
      headline_ur TEXT NOT NULL DEFAULT '',
      caption_ur TEXT NOT NULL DEFAULT '',
      description_ur TEXT NOT NULL DEFAULT '',
      hashtags_ur_json TEXT NOT NULL DEFAULT '[]',
      graphic_asset_id TEXT,
      graphic_data_url TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS graphics (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_name TEXT NOT NULL,
      width INTEGER,
      height INTEGER,
      aspect_ratio TEXT,
      layout_tokens_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meta_connection (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      meta_user_name TEXT,
      user_access_token_enc TEXT,
      token_expires_at TEXT,
      permissions_json TEXT NOT NULL DEFAULT '[]',
      pages_json TEXT NOT NULL DEFAULT '[]',
      selected_page_id TEXT,
      selected_page_name TEXT,
      selected_page_token_enc TEXT,
      last_checked_at TEXT,
      last_error TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS oauth_states (
      state TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      redirect_uri TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS publishing_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      draft_id TEXT,
      story_id TEXT,
      story_title TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT 'facebook',
      page_id TEXT,
      page_name TEXT,
      language TEXT NOT NULL DEFAULT 'both',
      mode TEXT NOT NULL DEFAULT 'manual',
      status TEXT NOT NULL,
      external_post_id TEXT,
      external_post_url TEXT,
      graphic_hash TEXT,
      error_message TEXT,
      rule_checks_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Seed news providers if not present
  const insertProvider = db.prepare(`
    INSERT OR IGNORE INTO providers
      (id, name, type, url, country, default_category, enabled, requires_key, last_status)
    VALUES
      (@id, @name, @type, @url, @country, @defaultCategory, @enabled, @requiresKey, @lastStatus)
  `);

  const tx = db.transaction(() => {
    for (const p of SEED_PROVIDERS) {
      const configured = !p.requiresKey || Boolean(process.env[p.requiresKey]?.trim());
      insertProvider.run({
        ...p,
        lastStatus: configured ? 'idle' : 'unconfigured',
      });
    }
    const existingSettings = db
      .prepare('SELECT value_json FROM settings WHERE key = ?')
      .get('platform') as { value_json: string } | undefined;
    if (!existingSettings) {
      db.prepare('INSERT INTO settings (key, value_json, updated_at) VALUES (?, ?, ?)').run(
        'platform',
        JSON.stringify(DEFAULT_SETTINGS),
        DEFAULT_SETTINGS.updatedAt,
      );
    }
  });
  tx();
}

export function getPlatformSettings(): PlatformSettings {
  const row = db
    .prepare('SELECT value_json FROM settings WHERE key = ?')
    .get('platform') as { value_json: string } | undefined;
  if (!row) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(row.value_json) as Partial<PlatformSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      regionPriorities: {
        ...DEFAULT_SETTINGS.regionPriorities,
        ...(parsed.regionPriorities ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function savePlatformSettings(next: PlatformSettings): PlatformSettings {
  const stamped: PlatformSettings = {
    ...next,
    updatedAt: new Date().toISOString(),
  };
  db.prepare(
    `INSERT INTO settings (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
  ).run('platform', JSON.stringify(stamped), stamped.updatedAt);
  return stamped;
}
