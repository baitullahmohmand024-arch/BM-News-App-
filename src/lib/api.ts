import type {
  AnalyticsSummary,
  AuthState,
  AutoPublishRunResult,
  DiscoveryRun,
  EditorialDraft,
  GraphicLayoutTokens,
  GraphicReference,
  MetaConnectionStatus,
  NewsProviderRecord,
  NewsStory,
  PlatformSettings,
  PublishingRecord,
  SystemStatus,
  VerificationReport,
  VerificationStatus,
} from '../shared/types';

// Support pointing Vercel frontend or Capacitor Android APK at a deployed backend URL via VITE_API_BASE_URL.
// Empty string resolves same-origin in local dev & AI Studio preview.
export const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export function resolveApiUrl(path: string): string {
  if (!path) return path;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

// Auth session token held strictly in memory (never written to localStorage/sessionStorage).
let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers,
  });

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    const errMsg =
      (data as { error?: string } | null)?.error || `Request failed (HTTP ${res.status})`;
    throw new ApiError(errMsg, res.status);
  }

  return data as T;
}

// Non-sensitive local cache helpers for offline Android resilience (public news views only)
const CACHE_PREFIX = 'bmnews_cache_v1_';

export function readPublicCache<T>(key: string): { data: T; cachedAt: string } | null {
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    return JSON.parse(raw) as { data: T; cachedAt: string };
  } catch {
    return null;
  }
}

export function writePublicCache<T>(key: string, data: T): void {
  try {
    window.localStorage.setItem(
      `${CACHE_PREFIX}${key}`,
      JSON.stringify({ data, cachedAt: new Date().toISOString() }),
    );
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export const api = {
  // Auth
  getAuthState: () => request<AuthState>('/api/auth/me'),
  setupAdmin: (payload: { name: string; email: string; password: string }) =>
    request<{ token: string; user: NonNullable<AuthState['user']> }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email?: string; password: string }) =>
    request<{ token: string; user: NonNullable<AuthState['user']> }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // Status & discovery
  getStatus: () => request<SystemStatus>('/api/status'),
  runDiscovery: () => request<{ run: DiscoveryRun }>('/api/discovery/run', { method: 'POST' }),
  getDiscoveryRuns: () => request<{ runs: DiscoveryRun[] }>('/api/discovery/runs'),

  // Stories
  getStories: (params?: {
    q?: string;
    country?: string;
    category?: string;
    verification?: string;
    sort?: 'latest' | 'trending';
    limit?: number;
  }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.country && params.country !== 'All') sp.set('country', params.country);
    if (params?.category && params.category !== 'All') sp.set('category', params.category);
    if (params?.verification && params.verification !== 'All') {
      sp.set('verification', params.verification);
    }
    if (params?.sort) sp.set('sort', params.sort);
    if (params?.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    return request<{ stories: NewsStory[]; total: number }>(`/api/stories${qs ? `?${qs}` : ''}`);
  },

  verifyStory: (storyId: string) =>
    request<{ story: NewsStory; report: VerificationReport }>(
      `/api/stories/${encodeURIComponent(storyId)}/verify`,
      { method: 'POST' },
    ),

  // Analytics & Providers
  getAnalytics: () => request<AnalyticsSummary>('/api/analytics'),
  getProviders: () => request<{ providers: NewsProviderRecord[] }>('/api/providers'),
  toggleProvider: (id: string, enabled: boolean) =>
    request<{ providers: NewsProviderRecord[] }>(`/api/providers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }),

  // Gemini Editorial AI
  generateEditorial: (payload: {
    storyId?: string | null;
    title: string;
    summary: string;
    sourceName: string;
    sourceUrl?: string;
    country?: string;
    category?: string;
    verificationStatus?: VerificationStatus;
    tone?: 'authoritative' | 'concise' | 'analytical';
    customGuidance?: string;
  }) =>
    request<{
      editorial: {
        headlineEn: string;
        captionEn: string;
        descriptionEn: string;
        hashtagsEn: string[];
        headlineUr: string;
        captionUr: string;
        descriptionUr: string;
        hashtagsUr: string[];
      };
    }>('/api/ai/editorial', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Drafts
  getDrafts: () => request<{ drafts: EditorialDraft[] }>('/api/drafts'),
  saveDraft: (payload: Partial<EditorialDraft>) =>
    request<{ draft: EditorialDraft }>('/api/drafts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteDraft: (id: string) =>
    request<{ ok: boolean }>(`/api/drafts/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Graphics
  getGraphics: () => request<{ graphics: GraphicReference[] }>('/api/graphics'),
  uploadGraphic: (payload: {
    kind: 'reference' | 'logo' | 'generated';
    name: string;
    dataUrl: string;
    width?: number | null;
    height?: number | null;
    aspectRatio?: string | null;
    analyzeWithAi?: boolean;
  }) =>
    request<{ graphic: GraphicReference }>('/api/graphics', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  analyzeGraphic: (id: string) =>
    request<{ graphic: GraphicReference; tokens: GraphicLayoutTokens }>(
      `/api/graphics/${encodeURIComponent(id)}/analyze`,
      { method: 'POST' },
    ),
  deleteGraphic: (id: string) =>
    request<{ ok: boolean }>(`/api/graphics/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Meta Graph API
  getMetaStatus: () => request<MetaConnectionStatus>('/api/meta/status'),
  getMetaVault: () => request<{ vault: string | null }>('/api/meta/vault'),
  restoreMetaVault: (vault: string) =>
    request<MetaConnectionStatus>('/api/meta/restore', {
      method: 'POST',
      body: JSON.stringify({ vault }),
    }),
  getMetaAuthUrl: () => request<{ url: string }>('/api/meta/auth-url'),
  refreshMeta: () => request<MetaConnectionStatus>('/api/meta/refresh', { method: 'POST' }),
  selectMetaPage: (pageId: string) =>
    request<MetaConnectionStatus>('/api/meta/select-page', {
      method: 'POST',
      body: JSON.stringify({ pageId }),
    }),
  disconnectMeta: () => request<MetaConnectionStatus>('/api/meta/disconnect', { method: 'POST' }),

  // Publishing & History
  publishToFacebook: async (payload: {
    draftId?: string | null;
    storyId?: string | null;
    storyTitle: string;
    message: string;
    sourceUrl?: string;
    language: 'en' | 'ur' | 'both';
    verificationStatus: VerificationStatus;
    graphicDataUrl?: string | null;
    includeSourceLink?: boolean;
    mode?: 'manual' | 'automated';
  }): Promise<{ record: PublishingRecord; ok: boolean }> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (memoryToken) headers.Authorization = `Bearer ${memoryToken}`;
    const res = await fetch(`${API_BASE}/api/publish/facebook`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { record?: PublishingRecord; error?: string };
    if (res.status === 401 || (!data.record && !res.ok)) {
      throw new ApiError(data.error || `Publish failed (HTTP ${res.status})`, res.status);
    }
    return { record: data.record!, ok: res.ok };
  },
  retryPublish: async (id: string): Promise<{ record: PublishingRecord; ok: boolean }> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (memoryToken) headers.Authorization = `Bearer ${memoryToken}`;
    const res = await fetch(`${API_BASE}/api/publish/${encodeURIComponent(id)}/retry`, {
      method: 'POST',
      credentials: 'include',
      headers,
    });
    const data = (await res.json()) as { record?: PublishingRecord; error?: string };
    if (!data.record && !res.ok) {
      throw new ApiError(data.error || `Retry failed (HTTP ${res.status})`, res.status);
    }
    return { record: data.record!, ok: res.ok };
  },
  getHistory: (status = 'all') =>
    request<{ records: PublishingRecord[] }>(
      `/api/history?status=${encodeURIComponent(status)}`,
    ),
  runAutoPublish: () =>
    request<{ result: AutoPublishRunResult }>('/api/autopublish/run', { method: 'POST' }),

  // Settings
  getSettings: () => request<{ settings: PlatformSettings }>('/api/settings'),
  updateSettings: (payload: Partial<PlatformSettings>) =>
    request<{ settings: PlatformSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  setGlobalPause: (paused: boolean) =>
    request<{ settings: PlatformSettings }>('/api/settings/pause', {
      method: 'POST',
      body: JSON.stringify({ paused }),
    }),
};
