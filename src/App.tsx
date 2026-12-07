/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { AuthModal } from './components/AuthModal';
import { VerificationModal } from './components/VerificationModal';
import { api, readPublicCache, setAuthToken, writePublicCache } from './lib/api';
import { AiPostStudioScreen } from './screens/AiPostStudioScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { FacebookConnectionScreen } from './screens/FacebookConnectionScreen';
import { GlobalNewsScreen } from './screens/GlobalNewsScreen';
import { GraphicReferencesScreen } from './screens/GraphicReferencesScreen';
import { NewsAnalysisScreen } from './screens/NewsAnalysisScreen';
import { PublishingHistoryScreen } from './screens/PublishingHistoryScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { TrendingNewsScreen } from './screens/TrendingNewsScreen';
import type {
  AuthState,
  DiscoveryRun,
  NewsStory,
  ScreenId,
  SystemStatus,
  ThemeMode,
  UiLanguage,
} from './shared/types';

export default function App() {
  const [activeScreen, setActiveScreen] = useState<ScreenId>('dashboard');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem('bmnews_theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [uiLang, setUiLang] = useState<UiLanguage>('en');
  const [offline, setOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  const [authState, setAuthState] = useState<AuthState>({
    authenticated: false,
    needsFirstRunSetup: false,
    adminPasscodeEnvActive: false,
    user: null,
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [stories, setStories] = useState<NewsStory[]>([]);
  const [recentRuns, setRecentRuns] = useState<DiscoveryRun[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [discoveryRunning, setDiscoveryRunning] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Cross-screen editorial workflow state
  const [selectedStory, setSelectedStory] = useState<NewsStory | null>(null);
  const [attachedGraphicDataUrl, setAttachedGraphicDataUrl] = useState<string | null>(null);

  // Verification modal state
  const [verifyStory, setVerifyStory] = useState<NewsStory | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  // Sync Tailwind v4 `.dark` class on <html>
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
      metaTheme.setAttribute('content', theme === 'dark' ? '#0B1220' : '#F8F7F4');
    }
  }, [theme]);

  // Monitor network status for Android / mobile offline resilience
  useEffect(() => {
    const goOnline = () => setOffline(false);
    const goOffline = () => setOffline(true);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  const loadCoreData = useCallback(async (silent = false) => {
    if (!silent) setLoadingFeed(true);
    try {
      const [statusRes, storiesRes, runsRes, authRes] = await Promise.all([
        api.getStatus(),
        api.getStories({ sort: 'trending', limit: 100 }),
        api.getDiscoveryRuns(),
        api.getAuthState(),
      ]);
      setStatus(statusRes);
      setDiscoveryRunning(statusRes.discoveryInProgress);
      setStories(storiesRes.stories);
      setRecentRuns(runsRes.runs);
      setAuthState(authRes);
      writePublicCache('stories', storiesRes.stories);
      writePublicCache('status', statusRes);
    } catch {
      // Graceful offline / cold-start fallback from local cache (public non-sensitive news only)
      const cachedStories = readPublicCache<NewsStory[]>('stories');
      const cachedStatus = readPublicCache<SystemStatus>('status');
      if (cachedStories) setStories(cachedStories.data);
      if (cachedStatus) setStatus(cachedStatus.data);
    } finally {
      setLoadingFeed(false);
    }
  }, []);

  useEffect(() => {
    void loadCoreData();
    // Poll lightweight status every 30s so live backend discovery updates appear automatically
    const interval = window.setInterval(() => {
      if (navigator.onLine) {
        void loadCoreData(true);
      }
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [loadCoreData]);

  // When initial startup discovery is running in background, refresh once shortly after
  useEffect(() => {
    if (!discoveryRunning) return;
    const t = window.setTimeout(() => {
      void loadCoreData(true);
    }, 4500);
    return () => window.clearTimeout(t);
  }, [discoveryRunning, loadCoreData]);

  const handleRunDiscovery = async () => {
    if (discoveryRunning || offline) return;
    setDiscoveryRunning(true);
    showToast('Syncing live worldwide RSS feeds…');
    try {
      const { run } = await api.runDiscovery();
      await loadCoreData(true);
      showToast(
        `Sync complete: +${run.newStoriesAdded} new stories, ${run.duplicatesMerged} clustered across ${run.providersSucceeded}/${run.providersChecked} feeds.`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Discovery sync failed.');
    } finally {
      setDiscoveryRunning(false);
    }
  };

  const handleToggleGlobalPause = async (paused: boolean) => {
    if (!authState.authenticated) {
      setAuthModalOpen(true);
      return;
    }
    try {
      await api.setGlobalPause(paused);
      await loadCoreData(true);
      showToast(paused ? 'Global automation paused.' : 'Global automation resumed.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update pause switch.');
    }
  };

  const handleRunVerify = async (story: NewsStory) => {
    setVerifying(true);
    setVerifyError(null);
    try {
      const { story: updated } = await api.verifyStory(story.id);
      setVerifyStory(updated);
      setStories((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      if (selectedStory?.id === updated.id) {
        setSelectedStory(updated);
      }
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Cross-source verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleOpenInStudio = (story: NewsStory) => {
    setSelectedStory(story);
    setActiveScreen('post-studio');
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

  return (
    <AppShell
      activeScreen={activeScreen}
      onNavigate={setActiveScreen}
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      uiLang={uiLang}
      authState={authState}
      onOpenAuth={() => setAuthModalOpen(true)}
      onLogout={() => void handleLogout()}
      onRefreshDiscovery={() => void handleRunDiscovery()}
      discoveryRunning={discoveryRunning}
      offline={offline}
      globalPaused={Boolean(status?.globalPaused)}
    >
      {activeScreen === 'dashboard' && (
        <DashboardScreen
          status={status}
          trendingStories={stories}
          recentRuns={recentRuns}
          loading={loadingFeed}
          onNavigate={setActiveScreen}
          onOpenStoryInStudio={handleOpenInStudio}
          onInspectVerify={(s) => {
            setVerifyError(null);
            setVerifyStory(s);
          }}
          onToggleGlobalPause={(p) => void handleToggleGlobalPause(p)}
          onRunDiscovery={() => void handleRunDiscovery()}
          discoveryRunning={discoveryRunning}
        />
      )}

      {activeScreen === 'global-news' && (
        <GlobalNewsScreen
          stories={stories}
          loading={loadingFeed}
          onOpenInStudio={handleOpenInStudio}
          onInspectVerify={(s) => {
            setVerifyError(null);
            setVerifyStory(s);
          }}
          onRunDiscovery={() => void handleRunDiscovery()}
          discoveryRunning={discoveryRunning}
        />
      )}

      {activeScreen === 'trending' && (
        <TrendingNewsScreen
          stories={stories}
          loading={loadingFeed}
          onOpenInStudio={handleOpenInStudio}
          onInspectVerify={(s) => {
            setVerifyError(null);
            setVerifyStory(s);
          }}
        />
      )}

      {activeScreen === 'analysis' && <NewsAnalysisScreen theme={theme} />}

      {activeScreen === 'post-studio' && (
        <AiPostStudioScreen
          stories={stories}
          selectedStory={selectedStory}
          attachedGraphicDataUrl={attachedGraphicDataUrl}
          onClearAttachedGraphic={() => setAttachedGraphicDataUrl(null)}
          onSelectStory={setSelectedStory}
          authState={authState}
          onRequireAuth={() => setAuthModalOpen(true)}
          onNavigate={setActiveScreen}
          onPublishedOrAttempted={() => void loadCoreData(true)}
          geminiConfigured={Boolean(status?.integrations.geminiConfigured)}
        />
      )}

      {activeScreen === 'graphics' && (
        <GraphicReferencesScreen
          selectedStory={selectedStory}
          authState={authState}
          onRequireAuth={() => setAuthModalOpen(true)}
          onAttachToPostStudio={(dataUrl) => {
            setAttachedGraphicDataUrl(dataUrl);
            setActiveScreen('post-studio');
            showToast('PNG graphic attached to AI Post Studio.');
          }}
          geminiConfigured={Boolean(status?.integrations.geminiConfigured)}
        />
      )}

      {activeScreen === 'facebook' && (
        <FacebookConnectionScreen
          authState={authState}
          onRequireAuth={() => setAuthModalOpen(true)}
          onStatusChanged={() => void loadCoreData(true)}
        />
      )}

      {activeScreen === 'history' && (
        <PublishingHistoryScreen
          authState={authState}
          onRequireAuth={() => setAuthModalOpen(true)}
        />
      )}

      {activeScreen === 'settings' && (
        <SettingsScreen
          theme={theme}
          onChangeTheme={setTheme}
          uiLang={uiLang}
          onChangeUiLang={setUiLang}
          status={status}
          authState={authState}
          onRequireAuth={() => setAuthModalOpen(true)}
          onSettingsSaved={() => void loadCoreData(true)}
        />
      )}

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
          showToast(`Signed in as ${user.name}.`);
        }}
      />

      <VerificationModal
        story={verifyStory}
        verifying={verifying}
        error={verifyError}
        onClose={() => setVerifyStory(null)}
        onRunVerify={(s) => void handleRunVerify(s)}
        onOpenInStudio={handleOpenInStudio}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-16 right-4 z-40 max-w-sm border border-[#E2DFD7] bg-[#0B1220] px-4 py-3 text-xs font-medium text-white shadow-lg dark:border-[#C9A24D]/40 dark:bg-[#162238] lg:bottom-6 lg:right-6"
        >
          {toast}
        </div>
      )}
    </AppShell>
  );
}
