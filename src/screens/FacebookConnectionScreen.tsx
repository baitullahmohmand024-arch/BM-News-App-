import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2Off,
  Play,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { API_BASE, api } from '../lib/api';
import { formatExactTime } from '../lib/format';
import type { AuthState, MetaConnectionStatus, PlatformSettings } from '../shared/types';

interface FacebookConnectionScreenProps {
  authState: AuthState;
  onRequireAuth: () => void;
  onStatusChanged: () => void;
}

export function FacebookConnectionScreen({
  authState,
  onRequireAuth,
  onStatusChanged,
}: FacebookConnectionScreenProps) {
  const [status, setStatus] = useState<MetaConnectionStatus | null>(null);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [runningAuto, setRunningAuto] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [metaRes, settingsRes] = await Promise.all([api.getMetaStatus(), api.getSettings()]);
      setStatus(metaRes);
      setSettings(settingsRes.settings);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Unable to check Meta status.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [authState.authenticated]);

  // Listen for OAuth popup postMessage completion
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
        setNotice({ type: 'ok', text: 'Facebook account connected via official Meta OAuth.' });
        void load();
        onStatusChanged();
      } else if (event.data?.type === 'META_OAUTH_ERROR') {
        setNotice({ type: 'err', text: String(event.data.message || 'Meta authorization failed.') });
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
      // Official Meta OAuth provider URL opened directly in popup (per iframe OAuth rules)
      const popup = window.open(url, 'bmnews_meta_oauth', 'width=620,height=720');
      if (!popup) {
        setNotice({
          type: 'err',
          text: 'Popup blocked by your browser. Allow popups for this site and click Connect again.',
        });
      }
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Cannot start Meta OAuth.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await api.refreshMeta();
      setStatus(res);
      setNotice({ type: 'ok', text: 'Permissions and Facebook Pages verified.' });
      onStatusChanged();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Token check failed.' });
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
      setStatus(res);
      setNotice({ type: 'ok', text: `Selected target Page: ${res.selectedPageName}` });
      onStatusChanged();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Page selection failed.' });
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
      setStatus(res);
      setNotice({ type: 'ok', text: 'Facebook account disconnected and server tokens removed.' });
      onStatusChanged();
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAutoPublish = async (enabled: boolean) => {
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await api.updateSettings({ autoPublishEnabled: enabled });
      setSettings(res.settings);
      onStatusChanged();
      const target = status?.selectedPageName?.trim() || 'BM News';
      setNotice({
        type: 'ok',
        text: enabled
          ? `Automatic picture posting is ON for ${target} (checks every ${res.settings.discoveryIntervalMinutes} min).`
          : `Automatic posting paused for ${target}. You can still publish manually from AI Post Studio.`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update auto-publish setting.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRunAutoPublishNow = async () => {
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    setRunningAuto(true);
    setNotice(null);
    try {
      const { result } = await api.runAutoPublish();
      onStatusChanged();
      if (result.published && result.record) {
        setNotice({
          type: 'ok',
          text: `Published to ${result.pageName || 'BM News'}: "${result.record.storyTitle}"`,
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
        text: err instanceof Error ? err.message : 'Auto-publish check failed.',
      });
    } finally {
      setRunningAuto(false);
    }
  };

  const callbackUri = API_BASE
    ? `${API_BASE}/api/meta/callback`
    : typeof window !== 'undefined'
      ? `${window.location.origin}/api/meta/callback`
      : status?.redirectUriDev || '/api/meta/callback';

  const copyCallback = async () => {
    try {
      await navigator.clipboard.writeText(callbackUri);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-[#E2DFD7] pb-5 dark:border-white/10">
        <p className="text-xs font-medium text-[#9A7424] dark:text-[#C9A24D]">
          Official Meta Graph API v21.0 · Server-Only Encrypted Token Storage
        </p>
        <h2 className="mt-1 font-serif text-3xl font-semibold">Facebook Page Connection</h2>
      </div>

      {notice && (
        <div
          className={`border px-4 py-3 text-xs ${
            notice.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {loading && !status ? (
        <div className="h-56 animate-pulse border border-[#E2DFD7] bg-white dark:border-white/10 dark:bg-[#111B2E]" />
      ) : status ? (
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Primary Facebook Status Card */}
          <div className="space-y-6 lg:col-span-7">
            <section className="space-y-5 border border-[#E2DFD7] bg-white p-6 dark:border-white/10 dark:bg-[#111B2E]">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2DFD7] pb-4 dark:border-white/10">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Connection State</p>
                  <h3 className="mt-1 font-serif text-2xl font-semibold">
                    {status.connected
                      ? `Connected · ${status.userName || 'Meta Account'}`
                      : status.tokenExpired
                        ? 'Token Expired — Reconnect Required'
                        : status.configured
                          ? 'Ready to Connect Facebook'
                          : 'Not Connected (Server Credentials Required)'}
                  </h3>
                </div>
                {status.connected ? (
                  <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <ShieldAlert className="h-6 w-6 text-amber-600 dark:text-[#C9A24D]" />
                )}
              </div>

              <dl className="grid gap-4 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">META_APP_ID</dt>
                  <dd className="mt-1 font-mono font-medium">
                    {status.appIdPresent ? 'Configured on server' : 'Missing in environment'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">META_APP_SECRET</dt>
                  <dd className="mt-1 font-mono font-medium">
                    {status.appSecretPresent ? 'Configured on server' : 'Missing in environment'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Active Target Page</dt>
                  <dd className="mt-1 font-medium">
                    {status.selectedPageName || 'None selected'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Token Expiry</dt>
                  <dd className="mt-1 font-mono tabular-nums">
                    {status.tokenExpiresAt ? formatExactTime(status.tokenExpiresAt) : '—'}
                  </dd>
                </div>
              </dl>

              {status.lastError && (
                <p className="border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  Last API error: {status.lastError}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => void handleConnect()}
                  disabled={busy || !status.configured}
                  className="bg-[#0B1220] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#162238] disabled:opacity-45 dark:bg-[#C9A24D] dark:text-[#0B1220] dark:hover:bg-[#D9B768]"
                >
                  {status.connected ? 'Reconnect Facebook Account' : 'Connect Facebook Page'}
                </button>
                {status.connected && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleRefresh()}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 border border-[#E2DFD7] px-3.5 py-2.5 text-xs font-medium hover:border-[#9A7424] dark:border-white/15 dark:hover:border-[#C9A24D]"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                      Verify Permissions
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDisconnect()}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-rose-600 hover:underline dark:text-rose-400"
                    >
                      <Link2Off className="h-3.5 w-3.5" />
                      Disconnect
                    </button>
                  </>
                )}
              </div>
            </section>

            {/* Automatic Posting Control for Selected Page */}
            {status.connected && status.selectedPageId && settings && (
              <section className="space-y-4 border border-[#E2DFD7] bg-white p-6 dark:border-white/10 dark:bg-[#111B2E]">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Automated Picture Publishing
                    </p>
                    <h3 className="mt-1 font-serif text-lg font-semibold">
                      {status.selectedPageName?.trim() || 'BM News'} —{' '}
                      <span
                        className={
                          settings.autoPublishEnabled && !settings.globalPaused
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }
                      >
                        {settings.globalPaused
                          ? 'Paused Globally'
                          : settings.autoPublishEnabled
                            ? 'Auto-Post Active'
                            : 'Manual Only'}
                      </span>
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      Checks every <strong>{settings.discoveryIntervalMinutes} min</strong> on the
                      server and posts up to 1 verified trending story (score ≥{' '}
                      <span className="font-mono">{settings.minTrendScoreToPublish}</span>, ≥{' '}
                      <span className="font-mono">{settings.minSourcesToPublish}</span> sources) as
                      a native Facebook picture post with no website link attached.
                    </p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 border border-[#E2DFD7] px-3 py-2 text-xs font-semibold dark:border-white/15">
                    <input
                      type="checkbox"
                      checked={settings.autoPublishEnabled}
                      disabled={busy}
                      onChange={(e) => void handleToggleAutoPublish(e.target.checked)}
                      className="h-4 w-4 accent-[#C9A24D]"
                    />
                    Auto-Post
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-3 border-t border-[#E2DFD7] pt-3 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => void handleRunAutoPublishNow()}
                    disabled={runningAuto || busy || settings.globalPaused}
                    className="inline-flex items-center gap-1.5 border border-[#E2DFD7] px-3.5 py-2 text-xs font-semibold hover:border-[#9A7424] disabled:opacity-45 dark:border-white/15 dark:hover:border-[#C9A24D]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {runningAuto ? 'Checking & Posting…' : 'Run Auto-Post Now'}
                  </button>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Adjust thresholds or caption language in Settings. All posts are logged in Publishing History.
                  </span>
                </div>
              </section>
            )}

            {/* Managed Facebook Pages Selector */}
            {status.connected && (
              <section className="space-y-4 border border-[#E2DFD7] bg-white p-6 dark:border-white/10 dark:bg-[#111B2E]">
                <h3 className="font-serif text-lg font-semibold">
                  Select Target Facebook Page ({status.pages.length})
                </h3>
                {status.pages.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No managed Facebook Pages returned. Ensure you granted access to at least one Page during Meta authorization.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#E2DFD7] dark:divide-white/10">
                    {status.pages.map((page) => {
                      const active = status.selectedPageId === page.id;
                      return (
                        <li key={page.id} className="flex items-center justify-between gap-4 py-3 text-xs">
                          <div>
                            <p className="font-semibold text-[#0F172A] dark:text-slate-100">
                              {page.name}
                            </p>
                            <p className="text-slate-500 dark:text-slate-400">
                              {page.category} · ID: <span className="font-mono">{page.id}</span>
                              {page.hasInstagramLink ? ' · IG Business linked' : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleSelectPage(page.id)}
                            disabled={busy || active}
                            className={`px-3.5 py-1.5 font-semibold ${
                              active
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'border border-[#E2DFD7] hover:border-[#9A7424] dark:border-white/15 dark:hover:border-[#C9A24D]'
                            }`}
                          >
                            {active ? 'Selected' : 'Use Page'}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}

            {/* Granted Permissions */}
            {status.permissions.length > 0 && (
              <section className="border border-[#E2DFD7] bg-white p-6 dark:border-white/10 dark:bg-[#111B2E]">
                <h3 className="font-serif text-lg font-semibold">Granted Meta Permissions</h3>
                <ul className="mt-3 divide-y divide-[#E2DFD7] text-xs dark:divide-white/10">
                  {status.permissions.map((p) => (
                    <li key={p.permission} className="flex items-center justify-between py-2">
                      <span className="font-mono">{p.permission}</span>
                      <span
                        className={
                          p.status === 'granted'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }
                      >
                        {p.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* Right: Setup Instructions & Instagram Planned Card */}
          <div className="space-y-6 lg:col-span-5">
            <section className="space-y-4 border border-[#E2DFD7] bg-white p-6 text-xs dark:border-white/10 dark:bg-[#111B2E]">
              <h3 className="font-serif text-lg font-semibold">Official Setup Instructions</h3>
              <ol className="list-decimal space-y-2.5 pl-4 leading-relaxed text-slate-600 dark:text-slate-300">
                <li>
                  Open the{' '}
                  <a
                    href="https://developers.facebook.com/apps/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-medium text-[#9A7424] hover:underline dark:text-[#C9A24D]"
                  >
                    Meta for Developers Dashboard
                    <ExternalLink className="h-3 w-3" />
                  </a>{' '}
                  and create a Business App with Facebook Login for Business.
                </li>
                <li>
                  Add this exact <strong>Valid OAuth Redirect URI</strong> to your Facebook Login settings:
                  <div className="mt-1.5 flex items-center gap-2 border border-[#E2DFD7] bg-[#F8F7F4] p-2 dark:border-white/10 dark:bg-[#0B1220]">
                    <code className="flex-1 truncate font-mono text-[11px]">{callbackUri}</code>
                    <button
                      type="button"
                      onClick={() => void copyCallback()}
                      className="shrink-0 text-[#9A7424] hover:underline dark:text-[#C9A24D]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {copiedUri && <span className="text-[11px] text-emerald-600">Copied!</span>}
                </li>
                <li>
                  Request permissions: <code className="font-mono">pages_show_list</code>,{' '}
                  <code className="font-mono">pages_read_engagement</code>, and{' '}
                  <code className="font-mono">pages_manage_posts</code>.
                </li>
                <li>
                  Set <code className="font-mono">META_APP_ID</code> and{' '}
                  <code className="font-mono">META_APP_SECRET</code> in your server environment variables (Settings → Secrets). Never paste tokens into frontend code.
                </li>
                <li>
                  Sign in as a BM NEWS editor and click <strong>Connect Facebook Page</strong>.
                </li>
              </ol>
              <p className="border-t border-[#E2DFD7] pt-3 text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                Security guarantee: User and Page access tokens are encrypted with AES-256-GCM on the server and are never returned to the browser.
              </p>
            </section>

            <section className="space-y-3 border border-[#E2DFD7] bg-white p-6 text-xs dark:border-white/10 dark:bg-[#111B2E]">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-lg font-semibold">Instagram Publishing</h3>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  Not connected · Planned
                </span>
              </div>
              <p className="leading-relaxed text-slate-600 dark:text-slate-300">
                The backend data model and Page discovery already inspect whether your selected Facebook Page has a linked <code className="font-mono">instagram_business_account</code>. Instagram Graph API container publishing is architected for Phase 2 activation once Facebook Page permissions and <code className="font-mono">instagram_content_publish</code> review are completed.
              </p>
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
