/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  LogIn,
  LogOut,
  Moon,
  Newspaper,
  Palette,
  PenSquare,
  Radio,
  Sun,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { api, readPublicCache, setAuthToken, writePublicCache } from './lib/api';
import { DEFAULT_PRESETS, OFFICIAL_LOGO_URL } from './lib/canvasComposer';
import { AutoPostTab } from './screens/AutoPostTab';
import { BrandSetupTab } from './screens/BrandSetupTab';
import { CreatePostTab } from './screens/CreatePostTab';
import { NewsFeedTab } from './screens/NewsFeedTab';
import type {
  AuthState,
  GraphicLayoutTokens,
  GraphicReference,
  MetaConnectionStatus,
  NewsStory,
  SystemStatus,
  ThemeMode,
} from './shared/types';

type TabId = 'news' | 'create' | 'brand' | 'autopost';

const NAV_TABS: Array<{ id: TabId; label: string; urdu: string; icon: typeof Newspaper }> = [
  { id: 'news', label: 'News', urdu: 'خبریں', icon: Newspaper },
  { id: 'create', label: 'Create', urdu: 'پوسٹ', icon: PenSquare },
  { id: 'brand', label: 'Brand', urdu: 'لوگو', icon: Palette },
  { id: 'autopost', label: 'Auto-Post', urdu: 'آٹو پوسٹ', icon: Radio },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('news');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return window.localStorage.getItem('bmnews_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [authState, setAuthState] = useState<AuthState>({
    authenticated: false,
    needsFirstRunSetup: false,
    adminPasscodeEnvActive: false,
    user: null,
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [metaStatus, setMetaStatus] = useState<MetaConnectionStatus | null>(null);
  const [stories, setStories] = useState<NewsStory[]>([]);
  const [graphics, setGraphics] = useState<GraphicReference[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Active post & brand setup state
  const [selectedStory, setSelectedStory] = useState<NewsStory | null>(null);
  const [autoGenSignal, setAutoGenSignal] = useState(0);
  const [activeLogoUrl, setActiveLogoUrl] = useState<string | null>(() => {
    try {
      const saved = window.localStorage.getItem('bmnews_active_logo');
      if (saved === '__none__') return null;
      return saved || OFFICIAL_LOGO_URL;
    } catch {
      return OFFICIAL_LOGO_URL;
    }
  });
  const [activePresetKey, setActivePresetKey] = useState<string>('bm-urdu-card');
  const [activeRefId, setActiveRefId] = useState<string | null>(null);
  const [activeTokens, setActiveTokens] = useState<GraphicLayoutTokens>(
    DEFAULT_PRESETS['bm-urdu-card'].tokens,
  );
  const [activeStyleLabel, setActiveStyleLabel] = useState<string>('BM Urdu Card (Official)');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  // Sync Tailwind dark mode class
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('bmnews_theme', theme);
    } catch {
      // ignore
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#041029' : '#F7F5F0');
    }
  }, [theme]);

  const handleSelectLogo = (url: string | null) => {
    setActiveLogoUrl(url);
    try {
      if (url) window.localStorage.setItem('bmnews_active_logo', url);
      else window.localStorage.setItem('bmnews_active_logo', '__none__');
    } catch {
      // ignore
    }
  };

  const loadGraphics = useCallback(async () => {
    try {
      const res = await api.getGraphics();
      setGraphics(res.graphics);
    } catch {
      // Unauthenticated or empty
    }
  }, []);

  const loadCoreData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [statusRes, storiesRes, authRes, metaRes] = await Promise.all([
        api.getStatus(),
        api.getStories({ sort: 'latest', limit: 100 }),
        api.getAuthState(),
        api.getMetaStatus(),
      ]);
      let resolvedMeta = metaRes;
      const VAULT_KEY = 'bmnews_meta_vault_v2';
      try {
        window.localStorage.removeItem('bmnews_meta_vault_v1');
        if (metaRes.connected) {
          if (authRes.authenticated) {
            void api
              .getMetaVault()
              .then((v) => {
                if (v.vault) window.localStorage.setItem(VAULT_KEY, v.vault);
              })
              .catch(() => undefined);
          }
        } else if (metaRes.tokenExpired) {
          window.localStorage.removeItem(VAULT_KEY);
        } else {
          const savedVault = window.localStorage.getItem(VAULT_KEY);
          if (savedVault) {
            const restored = await api.restoreMetaVault(savedVault).catch(() => null);
            if (restored?.connected) {
              resolvedMeta = restored;
              statusRes.integrations.metaConnected = true;
            }
          }
        }
      } catch {
        // Ignore storage errors in restricted browsing modes
      }
      setStatus(statusRes);
      setSyncing(statusRes.discoveryInProgress);
      setStories(storiesRes.stories);
      setAuthState(authRes);
      setMetaStatus(resolvedMeta);
      writePublicCache('stories', storiesRes.stories);
      writePublicCache('status', statusRes);
      if (authRes.authenticated) {
        try {
          const gRes = await api.getGraphics();
          setGraphics(gRes.graphics);
        } catch {
          // ignore
        }
      }
    } catch {
      const cachedStories = readPublicCache<NewsStory[]>('stories');
      const cachedStatus = readPublicCache<SystemStatus>('status');
      if (cachedStories) setStories(cachedStories.data);
      if (cachedStatus) setStatus(cachedStatus.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCoreData();
    const timer = window.setInterval(() => {
      if (navigator.onLine) void loadCoreData(true);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [loadCoreData]);

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    showToast('Searching latest Pakistani Urdu news…');
    try {
      const { run } = await api.runDiscovery();
      await loadCoreData(true);
      showToast(`Updated: +${run.newStoriesAdded} new stories found.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'News refresh failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handlePickStory = (story: NewsStory, autoWriteUrdu: boolean) => {
    setSelectedStory(story);
    setActiveTab('create');
    if (autoWriteUrdu) {
      setAutoGenSignal((n) => n + 1);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setAuthToken(null);
    setAuthState((prev) => ({ ...prev, authenticated: false, user: null }));
    showToast('Signed out.');
  };

  const targetPageName = metaStatus?.selectedPageName?.trim() || 'BM News';

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#041029] transition-colors dark:bg-[#041029] dark:text-slate-100">
      {/* Clean Single-Row Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#E2DFD7] bg-[#F7F5F0]/95 backdrop-blur dark:border-white/10 dark:bg-[#041029]/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          {/* Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('news')}
            className="flex items-center gap-2.5 text-left"
          >
            {activeLogoUrl ? (
              <img
                src={activeLogoUrl}
                alt="BM NEWS"
                className="h-8 w-auto max-w-[110px] object-contain"
              />
            ) : (
              <span className="font-serif text-xl font-bold tracking-tight">
                <span className="text-[#041029] dark:text-white">BM</span>{' '}
                <span className="text-[#9A7424] dark:text-[#F0B93A]">NEWS</span>
              </span>
            )}
          </button>

          {/* Desktop 4-Tab Clean Typography Nav */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-7 md:flex">
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative py-5 text-xs font-semibold transition-colors ${
                    active
                      ? 'text-[#041029] dark:text-[#F0B93A]'
                      : 'text-slate-500 hover:text-[#041029] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#9A7424] dark:bg-[#F0B93A]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: Theme + Sign In/Out */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Toggle theme"
              className="flex h-9 w-9 items-center justify-center border border-[#E2DFD7] text-slate-600 hover:border-[#9A7424] dark:border-white/15 dark:text-slate-300 dark:hover:border-[#F0B93A]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {authState.authenticated ? (
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex h-9 items-center gap-1.5 border border-[#E2DFD7] px-3 text-xs font-medium text-slate-600 hover:border-[#9A7424] dark:border-white/15 dark:text-slate-200 dark:hover:border-[#F0B93A]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 bg-[#041029] px-3.5 text-xs font-semibold text-white hover:bg-[#0B224E] dark:bg-[#F0B93A] dark:text-[#041029] dark:hover:bg-[#F8CB5C]"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-7 sm:px-6 md:pb-12">
        {activeTab === 'news' && (
          <NewsFeedTab
            stories={stories}
            loading={loading}
            syncing={syncing}
            onSync={() => void handleSync()}
            onPickStory={handlePickStory}
          />
        )}

        {activeTab === 'create' && (
          <CreatePostTab
            story={selectedStory}
            stories={stories}
            autoGenerateSignal={autoGenSignal}
            activeLogoUrl={activeLogoUrl}
            activeTokens={activeTokens}
            activeStyleLabel={activeStyleLabel}
            targetPageName={targetPageName}
            metaConnected={metaStatus === null ? true : metaStatus.connected}
            geminiConfigured={Boolean(status?.integrations.geminiConfigured)}
            authState={authState}
            onRequireAuth={() => setAuthModalOpen(true)}
            onSelectStory={(s) => setSelectedStory(s)}
            onGoToBrand={() => setActiveTab('brand')}
            onGoToAutoPost={() => setActiveTab('autopost')}
            onPublished={() => void loadCoreData(true)}
          />
        )}

        {activeTab === 'brand' && (
          <BrandSetupTab
            graphics={graphics}
            activeLogoUrl={activeLogoUrl}
            activePresetKey={activePresetKey}
            activeRefId={activeRefId}
            authState={authState}
            geminiConfigured={Boolean(status?.integrations.geminiConfigured)}
            onRequireAuth={() => setAuthModalOpen(true)}
            onSelectLogo={handleSelectLogo}
            onSelectPreset={(key, tokens) => {
              setActivePresetKey(key);
              setActiveRefId(null);
              setActiveTokens(tokens);
              setActiveStyleLabel(DEFAULT_PRESETS[key]?.label || 'BM Broadcast');
              showToast(`Design set to ${DEFAULT_PRESETS[key]?.label || key}.`);
            }}
            onSelectReference={(ref) => {
              setActiveRefId(ref.id);
              setActiveTokens(ref.layoutTokens || DEFAULT_PRESETS['bm-broadcast'].tokens);
              setActiveStyleLabel(ref.name);
              showToast(`Using reference design: ${ref.name}`);
            }}
            onReloadGraphics={loadGraphics}
            onGoToCreate={() => setActiveTab('create')}
          />
        )}

        {activeTab === 'autopost' && (
          <AutoPostTab
            authState={authState}
            onRequireAuth={() => setAuthModalOpen(true)}
            onStatusChanged={() => void loadCoreData(true)}
          />
        )}
      </main>

      {/* Mobile / Android Bottom 4-Tab Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-[#E2DFD7] bg-[#F7F5F0]/95 backdrop-blur dark:border-white/10 dark:bg-[#041029]/95 md:hidden"
      >
        {NAV_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex min-h-[58px] flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                active
                  ? 'text-[#9A7424] dark:text-[#F0B93A]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Editor Sign-In Modal (preserves existing account & password) */}
      <AuthModal
        open={authModalOpen}
        authState={authState}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(user) => {
          setAuthState((prev) => ({
            ...prev,
            authenticated: true,
            needsFirstRunSetup: false,
            user,
          }));
          void loadGraphics();
          showToast(`Signed in as ${user.name}.`);
        }}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 right-4 z-40 max-w-xs border border-[#E2DFD7] bg-[#041029] px-4 py-3 text-xs font-medium text-white shadow-lg dark:border-[#F0B93A]/40 dark:bg-[#0A1935] md:bottom-6 md:right-6"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
