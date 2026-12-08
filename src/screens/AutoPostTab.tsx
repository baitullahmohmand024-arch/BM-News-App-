import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Link2Off,
  Moon,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { API_BASE, api } from '../lib/api';
import { formatExactTime, formatRelativeTime } from '../lib/format';
import type {
  AuthState,
  MetaConnectionStatus,
  NewsProviderRecord,
  PlatformSettings,
  PublishingRecord,
} from '../shared/types';

interface AutoPostTabProps {
  authState: AuthState;
  onRequireAuth: () => void;
  onStatusChanged: () => void;
}

export function AutoPostTab({
  authState,
  onRequireAuth,
  onStatusChanged,
}: AutoPostTabProps) {
  const [meta, setMeta] = useState<MetaConnectionStatus | null>(null);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [records, setRecords] = useState<PublishingRecord[]>([]);
  const [providers, setProviders] = useState<NewsProviderRecord[]>([]);
  const [showSources, setShowSources] = useState(false);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [runningAuto, setRunningAuto] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [copiedUri, setCopiedUri] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [mRes, sRes, hRes, pRes] = await Promise.all([
        api.getMetaStatus(),
        api.getSettings(),
        api.getHistory('all'),
        api.getProviders(),
      ]);
      setMeta(mRes ?? null);
      if (sRes?.settings) setSettings(sRes.settings);
      setRecords(Array.isArray(hRes?.records) ? hRes.records : []);
      setProviders(Array.isArray(pRes?.providers) ? pRes.providers : []);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load Facebook status.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [authState.authenticated]);

  // Listen for Meta OAuth popup callback
  useEffect(() => {
    let backendOrigin = '';
    if (API_BASE) {
      try {
        backendOrigin = new URL(API_BASE).origin;
      } catch {
        backendOrigin = '';
      }
    }
    const onMessage = (event: MessageEvent) => {
      const origin = event.origin;
      if (
        origin !== window.location.origin &&
        origin !== backendOrigin &&
        !origin.endsWith('.run.app') &&
        !origin.includes('localhost')
      ) {
        return;
      }
      if (event.data?.type === 'META_OAUTH_SUCCESS') {
        setNotice({ type: 'ok', text: 'Facebook connected! Fresh BM News token saved.' });
        void api
          .getMetaVault()
          .then((v) => {
            if (v.vault) window.localStorage.setItem('bmnews_meta_vault_v2', v.vault);
          })
          .catch(() => undefined);
        void load();
        onStatusChanged();
      } else if (event.data?.type === 'META_OAUTH_ERROR') {
        setNotice({
          type: 'err',
          text: String(event.data.message || 'Facebook authorization failed.'),
        });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onStatusChanged]);

  const handleConnect = async () => {
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const { url } = await api.getMetaAuthUrl();
      const popup = window.open(url, 'bmnews_meta_oauth', 'width=620,height=720');
      if (!popup) {
        setNotice({
          type: 'err',
          text: 'Popup blocked by browser. Allow popups for this site and click Connect again.',
        });
      }
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Cannot start Facebook login.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSelectPage = async (pageId: string) => {
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await api.selectMetaPage(pageId);
      setMeta(res);
      void api
        .getMetaVault()
        .then((v) => {
          if (v.vault) window.localStorage.setItem('bmnews_meta_vault_v2', v.vault);
        })
        .catch(() => undefined);
      setNotice({ type: 'ok', text: `Active Page set to ${res.selectedPageName?.trim()}.` });
      onStatusChanged();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not change Page.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    try {
      const res = await api.disconnectMeta();
      setMeta(res);
      try {
        window.localStorage.removeItem('bmnews_meta_vault_v1');
        window.localStorage.removeItem('bmnews_meta_vault_v2');
      } catch {
        // ignore
      }
      setNotice({ type: 'ok', text: 'Facebook account disconnected.' });
      onStatusChanged();
    } finally {
      setBusy(false);
    }
  };

  const updateSetting = async (patch: Partial<PlatformSettings>, okMsg: string) => {
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await api.updateSettings(patch);
      setSettings(res.settings);
      onStatusChanged();
      setNotice({ type: 'ok', text: okMsg });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not save setting.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRunAutoNow = async () => {
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    setRunningAuto(true);
    setNotice(null);
    try {
      const { result } = await api.runAutoPublish();
      await load();
      onStatusChanged();
      if (result.published && result.record) {
        setNotice({
          type: 'ok',
          text: `Auto-posted to ${result.pageName || 'BM News'}: "${result.record.storyTitle}"`,
        });
      } else {
        setNotice({
          type: result.attempted ? 'err' : 'ok',
          text: result.skippedReason || 'No new qualifying story to publish right now.',
        });
      }
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Auto-post failed.',
      });
    } finally {
      setRunningAuto(false);
    }
  };

  const handleRetry = async (id: string) => {
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    setRetryingId(id);
    setNotice(null);
    try {
      const { record, ok } = await api.retryPublish(id);
      await load();
      onStatusChanged();
      setNotice({
        type: ok && record.status === 'published' ? 'ok' : 'err',
        text:
          ok && record.status === 'published'
            ? `Published: "${record.storyTitle}"`
            : record.errorMessage || 'Retry failed.',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Retry failed.',
      });
    } finally {
      setRetryingId(null);
    }
  };

  const handleToggleProvider = async (p: NewsProviderRecord) => {
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    try {
      const res = await api.toggleProvider(p.id, !p.enabled);
      if (Array.isArray(res?.providers)) {
        setProviders(res.providers);
      }
    } catch {
      // ignore
    }
  };

  const callbackUri = API_BASE
    ? `${API_BASE}/api/meta/callback`
    : typeof window !== 'undefined'
      ? `${window.location.origin}/api/meta/callback`
      : meta?.redirectUriDev || '/api/meta/callback';

  const copyCallback = async () => {
    try {
      await navigator.clipboard.writeText(callbackUri);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      // ignore
    }
  };

  if (loading && !meta) {
    return (
      <div className="h-64 animate-pulse border border-[#E2DFD7] bg-white dark:border-white/10 dark:bg-[#0A1935]" />
    );
  }

  const pageName = meta?.selectedPageName?.trim() || 'BM News';

  return (
    <div className="space-y-8">
      <div className="border-b border-[#E2DFD7] pb-5 dark:border-white/10">
        <p className="text-xs font-medium text-[#9A7424] dark:text-[#F0B93A]">
          Official Meta Graph API · Encrypted Server Tokens · Picture Posts Only
        </p>
        <h1 className="mt-1 font-serif text-3xl font-bold tracking-tight">
          Facebook &amp; Auto-Post
        </h1>
      </div>

      {notice && (
        <div
          className={`border px-4 py-3 text-xs ${
            notice.type === 'ok'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Top Grid: Facebook Connection + Auto-Post Controls */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Facebook Page Connection */}
        {meta && (
          <section className="flex flex-col justify-between gap-5 border border-[#E2DFD7] bg-white p-6 dark:border-white/10 dark:bg-[#0A1935]">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Facebook Page</p>
                  <h2 className="mt-1 font-serif text-2xl font-semibold">
                    {meta.connected
                      ? pageName
                      : meta.tokenExpired
                        ? 'Reconnect Needed'
                        : 'Not Connected'}
                  </h2>
                  {meta.connected && meta.userName && (
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Account: {meta.userName} ·{' '}
                      {meta.tokenExpiresAt
                        ? `Valid until ${formatExactTime(meta.tokenExpiresAt)}`
                        : 'Saved permanently (never expires)'}
                    </p>
                  )}
                </div>
                {meta.connected ? (
                  <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <ShieldAlert className="h-6 w-6 shrink-0 text-[#9A7424] dark:text-[#F0B93A]" />
                )}
              </div>

              {meta.lastError && (
                <p className="border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {meta.lastError}
                </p>
              )}

              {meta.connected && Array.isArray(meta.pages) && meta.pages.length > 0 && (
                <label className="block text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Target Page</span>
                  <select
                    value={meta.selectedPageId || ''}
                    disabled={busy}
                    onChange={(e) => void handleSelectPage(e.target.value)}
                    className="mt-1 w-full border border-[#E2DFD7] bg-[#F7F5F0] px-3 py-2.5 text-xs font-semibold dark:border-white/15 dark:bg-[#041029]"
                  >
                    {meta.pages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name.trim()} ({p.category})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="flex items-center gap-2 border border-[#E2DFD7] bg-[#F7F5F0] px-3 py-2 text-[11px] dark:border-white/10 dark:bg-[#041029]">
                <span className="shrink-0 text-slate-500 dark:text-slate-400">Callback:</span>
                <code className="flex-1 truncate font-mono">{callbackUri}</code>
                <button
                  type="button"
                  onClick={() => void copyCallback()}
                  className="shrink-0 text-[#9A7424] hover:underline dark:text-[#F0B93A]"
                >
                  {copiedUri ? 'Copied' : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-[#E2DFD7] pt-4 dark:border-white/10">
              <button
                type="button"
                onClick={() => void handleConnect()}
                disabled={busy || !meta.configured}
                className="bg-[#041029] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0B224E] disabled:opacity-45 dark:bg-[#F0B93A] dark:text-[#041029] dark:hover:bg-[#F8CB5C]"
              >
                {meta.connected ? 'Reconnect Facebook' : 'Connect Facebook Page'}
              </button>
              {meta.connected && (
                <button
                  type="button"
                  onClick={() => void handleDisconnect()}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-600 hover:underline dark:text-rose-400"
                >
                  <Link2Off className="h-3.5 w-3.5" />
                  Disconnect
                </button>
              )}
            </div>
          </section>
        )}

        {/* Automatic Urdu Picture Posting */}
        {settings && (
          <section className="flex flex-col justify-between gap-5 border border-[#E2DFD7] bg-white p-6 dark:border-white/10 dark:bg-[#0A1935]">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Automatic Sharing</p>
                  <h2 className="mt-1 font-serif text-2xl font-semibold">
                    {settings.autoPublishEnabled && !settings.globalPaused ? (
                      <span className="text-emerald-700 dark:text-emerald-400">Auto-Post is ON</span>
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400">Auto-Post is OFF</span>
                    )}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Finds trending Pakistani Urdu news on the server and posts 1 picture post per cycle with Urdu caption &amp; hashtags — no website link attached.
                  </p>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 border border-[#E2DFD7] px-3.5 py-2 text-xs font-semibold dark:border-white/15">
                  <input
                    type="checkbox"
                    checked={settings.autoPublishEnabled && !settings.globalPaused}
                    disabled={busy}
                    onChange={(e) =>
                      void updateSetting(
                        { autoPublishEnabled: e.target.checked, globalPaused: false },
                        e.target.checked
                          ? `Automatic posting turned ON for ${pageName}.`
                          : `Automatic posting turned OFF for ${pageName}.`,
                      )
                    }
                    className="h-4 w-4 accent-[#F0B93A]"
                  />
                  {settings.autoPublishEnabled && !settings.globalPaused ? 'ON' : 'OFF'}
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                <label className="block">
                  <span className="text-slate-500 dark:text-slate-400">Check Every</span>
                  <select
                    value={settings.discoveryIntervalMinutes}
                    disabled={busy}
                    onChange={(e) =>
                      void updateSetting(
                        { discoveryIntervalMinutes: Number(e.target.value) },
                        `Schedule updated to every ${e.target.value} minutes.`,
                      )
                    }
                    className="mt-1 w-full border border-[#E2DFD7] bg-[#F7F5F0] px-2.5 py-2 font-medium dark:border-white/15 dark:bg-[#041029]"
                  >
                    <option value={10}>10 min</option>
                    <option value={15}>15 min</option>
                    <option value={30}>30 min</option>
                    <option value={60}>60 min</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-slate-500 dark:text-slate-400">Post Language</span>
                  <select
                    value={settings.defaultPostLanguage}
                    disabled={busy}
                    onChange={(e) =>
                      void updateSetting(
                        { defaultPostLanguage: e.target.value as 'ur' | 'en' | 'both' },
                        'Auto-post language saved.',
                      )
                    }
                    className="mt-1 w-full border border-[#E2DFD7] bg-[#F7F5F0] px-2.5 py-2 font-medium dark:border-white/15 dark:bg-[#041029]"
                  >
                    <option value="ur">Urdu Only (اردو)</option>
                    <option value="both">Urdu + English</option>
                    <option value="en">English Only</option>
                  </select>
                </label>

                <label className="block col-span-2 sm:col-span-1">
                  <span className="text-slate-500 dark:text-slate-400">Min Trend Score</span>
                  <select
                    value={settings.minTrendScoreToPublish}
                    disabled={busy}
                    onChange={(e) =>
                      void updateSetting(
                        { minTrendScoreToPublish: Number(e.target.value) },
                        `Minimum trend score set to ${e.target.value}.`,
                      )
                    }
                    className="mt-1 w-full border border-[#E2DFD7] bg-[#F7F5F0] px-2.5 py-2 font-mono font-medium dark:border-white/15 dark:bg-[#041029]"
                  >
                    <option value={45}>45 (More posts)</option>
                    <option value={58}>58 (Balanced)</option>
                    <option value={68}>68 (Top only)</option>
                    <option value={75}>75 (Strict)</option>
                  </select>
                </label>
              </div>

              {/* Night Pause / Fajr Quiet Hours */}
              <div className="border border-[#E2DFD7] bg-[#F7F5F0] p-3.5 text-xs dark:border-white/10 dark:bg-[#041029]">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Moon className="h-3.5 w-3.5 text-[#9A7424] dark:text-[#F0B93A]" />
                    <span className="font-semibold">Night Pause (Pakistan Time · PKT)</span>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.quietHoursEnabled)}
                      disabled={busy}
                      onChange={(e) =>
                        void updateSetting(
                          { quietHoursEnabled: e.target.checked },
                          e.target.checked
                            ? 'Night pause turned ON — auto-posting will rest overnight and resume automatically.'
                            : 'Night pause turned OFF — auto-posting runs 24/7.',
                        )
                      }
                      className="h-3.5 w-3.5 accent-[#F0B93A]"
                    />
                    {settings.quietHoursEnabled ? 'ON' : 'OFF'}
                  </label>
                </div>

                {settings.quietHoursEnabled && (
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Stop At (Night)
                      </span>
                      <select
                        value={settings.quietHoursStartHour ?? 0}
                        disabled={busy}
                        onChange={(e) =>
                          void updateSetting(
                            { quietHoursStartHour: Number(e.target.value) },
                            'Night pause stop time saved.',
                          )
                        }
                        className="mt-1 w-full border border-[#E2DFD7] bg-white px-2.5 py-1.5 font-medium dark:border-white/15 dark:bg-[#0A1935]"
                      >
                        <option value={22}>10:00 PM</option>
                        <option value={23}>11:00 PM</option>
                        <option value={0}>12:00 AM (Midnight)</option>
                        <option value={1}>1:00 AM</option>
                        <option value={2}>2:00 AM</option>
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Resume At (Subh / Fajr)
                      </span>
                      <select
                        value={settings.quietHoursEndHour ?? 5}
                        disabled={busy}
                        onChange={(e) =>
                          void updateSetting(
                            { quietHoursEndHour: Number(e.target.value) },
                            'Morning auto-resume time saved.',
                          )
                        }
                        className="mt-1 w-full border border-[#E2DFD7] bg-white px-2.5 py-1.5 font-medium dark:border-white/15 dark:bg-[#0A1935]"
                      >
                        <option value={4}>4:00 AM</option>
                        <option value={5}>5:00 AM</option>
                        <option value={6}>6:00 AM</option>
                        <option value={7}>7:00 AM</option>
                        <option value={8}>8:00 AM</option>
                      </select>
                    </label>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-[#E2DFD7] pt-4 dark:border-white/10">
              <button
                type="button"
                onClick={() => void handleRunAutoNow()}
                disabled={runningAuto || busy}
                className="inline-flex items-center gap-2 bg-[#041029] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0B224E] disabled:opacity-45 dark:bg-[#F0B93A] dark:text-[#041029] dark:hover:bg-[#F8CB5C]"
              >
                {runningAuto ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                {runningAuto ? 'Posting Trending News…' : 'Post Trending News Now'}
              </button>
            </div>
          </section>
        )}
      </div>

      {/* Collapsible News Feeds Toggle */}
      <section className="border border-[#E2DFD7] bg-white dark:border-white/10 dark:bg-[#0A1935]">
        <button
          type="button"
          onClick={() => setShowSources((v) => !v)}
          className="flex w-full items-center justify-between px-6 py-4 text-left text-xs font-semibold"
        >
          <span>
            News Sources ({(Array.isArray(providers) ? providers : []).filter((p) => p.enabled).length} active / {(Array.isArray(providers) ? providers : []).length} total)
          </span>
          {showSources ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {showSources && (
          <div className="divide-y divide-[#E2DFD7] border-t border-[#E2DFD7] px-6 text-xs dark:divide-white/10 dark:border-white/10">
            {(Array.isArray(providers) ? providers : []).map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="font-medium">
                    {p.name}{' '}
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      · {p.country}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleProvider(p)}
                  className={`shrink-0 border px-3 py-1 text-[11px] font-semibold ${
                    p.enabled
                      ? 'border-emerald-600/35 text-emerald-700 dark:text-emerald-400'
                      : 'border-[#E2DFD7] text-slate-400 dark:border-white/15'
                  }`}
                >
                  {p.enabled ? 'On' : 'Off'}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent Facebook Posts History */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold">Recent Facebook Posts</h2>
          <button
            type="button"
            onClick={() => void load()}
            className="text-xs font-medium text-slate-500 hover:text-[#9A7424] dark:text-slate-400 dark:hover:text-[#F0B93A]"
          >
            Refresh List
          </button>
        </div>

        {!authState.authenticated ? (
          <div className="border border-[#E2DFD7] bg-white p-6 text-center text-xs dark:border-white/10 dark:bg-[#0A1935]">
            <p className="text-slate-500 dark:text-slate-400">
              Sign in as editor to view and retry your Facebook publishing history.
            </p>
            <button
              type="button"
              onClick={onRequireAuth}
              className="mt-3 bg-[#041029] px-4 py-2 font-semibold text-white dark:bg-[#F0B93A] dark:text-[#041029]"
            >
              Sign In
            </button>
          </div>
        ) : records.length === 0 ? (
          <div className="border border-[#E2DFD7] bg-white p-6 text-center text-xs text-slate-500 dark:border-white/10 dark:bg-[#0A1935] dark:text-slate-400">
            No Facebook posts yet. Share one from the Create tab or click Post Trending News Now.
          </div>
        ) : (
          <div className="divide-y divide-[#E2DFD7] border border-[#E2DFD7] bg-white dark:divide-white/10 dark:border-white/10 dark:bg-[#0A1935]">
            {records.slice(0, 25).map((r) => (
              <div
                key={r.id}
                className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span
                      className={`font-semibold ${
                        r.status === 'published'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {r.status === 'published' ? 'Published' : 'Failed'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{r.pageName?.trim() || 'BM News'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{r.mode === 'automated' ? 'Auto' : 'Manual'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeTime(r.createdAt)}</span>
                  </div>
                  <p className="truncate text-sm font-semibold text-[#041029] dark:text-white">
                    {r.storyTitle}
                  </p>
                  {r.errorMessage && r.status !== 'published' && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-300">
                      {r.errorMessage}
                    </p>
                  )}
                </div>

                <div className="shrink-0">
                  {r.status === 'published' && r.externalPostUrl ? (
                    <a
                      href={r.externalPostUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#9A7424] hover:underline dark:text-[#F0B93A]"
                    >
                      View Post
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleRetry(r.id)}
                      disabled={retryingId === r.id}
                      className="inline-flex items-center gap-1.5 border border-[#E2DFD7] px-3 py-1.5 text-xs font-semibold hover:border-[#9A7424] disabled:opacity-50 dark:border-white/15 dark:hover:border-[#F0B93A]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {retryingId === r.id ? 'Retrying…' : 'Retry'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
