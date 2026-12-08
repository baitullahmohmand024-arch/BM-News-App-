export type ScreenId =
  | 'dashboard'
  | 'global-news'
  | 'trending'
  | 'analysis'
  | 'post-studio'
  | 'graphics'
  | 'facebook'
  | 'history'
  | 'settings';

export type ThemeMode = 'dark' | 'light';
export type UiLanguage = 'en' | 'ur';

export const PRIORITY_REGIONS = [
  'Pakistan',
  'United States',
  'United Kingdom',
  'China',
  'India',
  'Afghanistan',
  'Middle East',
  'Turkey',
] as const;

export const ALL_REGIONS = [...PRIORITY_REGIONS, 'Global'] as const;
export type RegionName = (typeof ALL_REGIONS)[number];

export const NEWS_CATEGORIES = [
  'Breaking News',
  'World',
  'Politics',
  'International Conflicts',
  'Technology',
  'Business',
  'Science',
  'Climate',
  'Health',
  'Sports',
  'Entertainment',
  'Education',
] as const;

export type NewsCategory = (typeof NEWS_CATEGORIES)[number];

export type VerificationStatus =
  | 'unverified'
  | 'developing'
  | 'confirmed'
  | 'disputed';

export interface TrendBreakdown {
  freshnessScore: number; // 0-25 (measured from pubDate)
  coverageScore: number; // 0-25 (measured independent source count)
  regionScore: number; // 0-20 (configured regional priority)
  importanceScore: number; // 0-15 (category & editorial importance weight)
  engagementPotential: number; // 0-15 (explicitly estimated potential, NOT measured pageviews)
  measuredSubtotal: number;
  estimatedSubtotal: number;
  explanation: string;
}

export interface VerificationReport {
  status: VerificationStatus;
  summary: string;
  confirmedFacts: string[];
  developingReports: string[];
  unverifiedClaims: string[];
  crossCheckedSources: { title: string; url: string; publisher?: string }[];
  checkedAt: string;
}

export interface RelatedArticle {
  id: string;
  title: string;
  sourceName: string;
  url: string;
  publishedAt: string;
}

export interface NewsStory {
  id: string;
  clusterId: string;
  title: string;
  summary: string;
  url: string;
  imageUrl: string | null;
  sourceId: string;
  sourceName: string;
  country: string;
  category: string;
  publishedAt: string;
  fetchedAt: string;
  sourceCount: number;
  isPrimary: boolean;
  trendScore: number;
  trendBreakdown: TrendBreakdown;
  verificationStatus: VerificationStatus;
  verificationReport: VerificationReport | null;
  relatedArticles?: RelatedArticle[];
}

export interface NewsProviderRecord {
  id: string;
  name: string;
  type: 'rss' | 'newsapi' | 'gnews';
  url: string;
  country: string;
  defaultCategory: string;
  enabled: boolean;
  requiresKey: string | null;
  lastFetchedAt: string | null;
  lastStatus: 'idle' | 'ok' | 'error' | 'unconfigured';
  lastError: string | null;
  itemsFetchedLast: number;
  totalItemsStored: number;
}

export interface DiscoveryRun {
  id: string;
  startedAt: string;
  finishedAt: string | null;
  trigger: 'scheduled' | 'manual' | 'startup';
  status: 'running' | 'completed' | 'failed';
  providersChecked: number;
  providersSucceeded: number;
  itemsFetched: number;
  newStoriesAdded: number;
  duplicatesMerged: number;
  errorMessage: string | null;
}

export interface EditorialDraft {
  id: string;
  userId: string;
  storyId: string | null;
  sourceName: string;
  sourceUrl: string;
  verificationStatus: VerificationStatus;
  language: 'en' | 'ur' | 'both';
  headlineEn: string;
  captionEn: string;
  descriptionEn: string;
  hashtagsEn: string[];
  headlineUr: string;
  captionUr: string;
  descriptionUr: string;
  hashtagsUr: string[];
  graphicAssetId: string | null;
  graphicDataUrl: string | null;
  status: 'draft' | 'ready' | 'published' | 'failed';
  createdAt: string;
  updatedAt: string;
}

export interface GraphicLayoutTokens {
  layoutStyle:
    | 'bm-urdu-card'
    | 'bm-broadcast'
    | 'broadsheet-split'
    | 'navy-gold-frame'
    | 'minimal-dark'
    | 'editorial-banner';
  backgroundColor: string;
  surfaceColor: string;
  accentColor: string;
  textColor: string;
  mutedTextColor: string;
  headlineAlignment: 'left' | 'center' | 'right';
  logoPosition: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  showAccentRule: boolean;
  showSourceFooter: boolean;
  designNotes: string;
}

export interface GraphicReference {
  id: string;
  userId: string;
  kind: 'reference' | 'logo' | 'generated';
  name: string;
  mimeType: string;
  fileUrl: string;
  width: number | null;
  height: number | null;
  aspectRatio: string | null;
  layoutTokens: GraphicLayoutTokens | null;
  createdAt: string;
}

export interface PublishingRecord {
  id: string;
  userId: string;
  draftId: string | null;
  storyId: string | null;
  storyTitle: string;
  platform: 'facebook' | 'instagram';
  pageId: string | null;
  pageName: string | null;
  language: 'en' | 'ur' | 'both';
  mode: 'manual' | 'automated';
  status: 'published' | 'failed' | 'blocked_by_rule';
  externalPostId: string | null;
  externalPostUrl: string | null;
  graphicHash: string | null;
  errorMessage: string | null;
  ruleChecks: { label: string; passed: boolean; detail: string }[];
  createdAt: string;
}

export interface AutoPublishRunResult {
  attempted: boolean;
  published: boolean;
  pageName: string | null;
  record: PublishingRecord | null;
  skippedReason: string | null;
}

export interface FacebookPageSummary {
  id: string;
  name: string;
  category: string;
  tasks: string[];
  hasInstagramLink: boolean;
}

export interface MetaConnectionStatus {
  configured: boolean;
  connected: boolean;
  appIdPresent: boolean;
  appSecretPresent: boolean;
  redirectUriDev: string;
  redirectUriHint: string;
  userName: string | null;
  tokenExpiresAt: string | null;
  tokenExpired: boolean;
  permissions: { permission: string; status: string }[];
  pages: FacebookPageSummary[];
  selectedPageId: string | null;
  selectedPageName: string | null;
  lastCheckedAt: string | null;
  lastError: string | null;
  instagramStatus: 'not_connected_planned';
}

export interface PlatformSettings {
  globalPaused: boolean;
  autoPublishEnabled: boolean;
  discoveryIntervalMinutes: number;
  minTrendScoreToPublish: number;
  minSourcesToPublish: number;
  requireVerificationForAutoPublish: boolean;
  duplicateCooldownHours: number;
  preventRepeatedGraphics: boolean;
  defaultPostLanguage: 'en' | 'ur' | 'both';
  quietHoursEnabled: boolean;
  quietHoursStartHour: number; // 0-23 (0 = 12:00 AM)
  quietHoursEndHour: number; // 0-23 (5 = 5:00 AM)
  quietHoursTimezone: string; // e.g. 'Asia/Karachi' (PKT)
  regionPriorities: Record<string, number>;
  updatedAt: string;
}

export interface SystemStatus {
  healthy: boolean;
  serverTime: string;
  uptimeSeconds: number;
  totalStories: number;
  totalClusters: number;
  activeProviders: number;
  schedulerRunning: boolean;
  discoveryInProgress: boolean;
  discoveryIntervalMinutes: number;
  lastDiscoveryRun: DiscoveryRun | null;
  nextScheduledRunAt: string | null;
  globalPaused: boolean;
  autoPublishEnabled: boolean;
  totalPublished: number;
  totalFailed: number;
  integrations: {
    geminiConfigured: boolean;
    geminiImageGenConfigured: boolean;
    metaConfigured: boolean;
    metaConnected: boolean;
    newsApiConfigured: boolean;
    gNewsConfigured: boolean;
  };
}

export interface AuthState {
  authenticated: boolean;
  needsFirstRunSetup: boolean;
  adminPasscodeEnvActive: boolean;
  user: {
    id: string;
    email: string;
    name: string;
    role: 'admin' | 'editor';
  } | null;
}

export interface AnalyticsSummary {
  regionCounts: { region: string; stories: number; avgTrend: number }[];
  categoryCounts: { category: string; stories: number; avgTrend: number }[];
  hourlyTimeline: { hour: string; stories: number; avgTrend: number }[];
  verificationCounts: { status: string; count: number }[];
  providerHealth: {
    id: string;
    name: string;
    country: string;
    type: string;
    enabled: boolean;
    lastStatus: string;
    itemsFetchedLast: number;
    totalItemsStored: number;
    uniqueClusters: number;
    lastFetchedAt: string | null;
    lastError: string | null;
  }[];
  recentRuns: DiscoveryRun[];
}
