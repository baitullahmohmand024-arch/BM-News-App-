import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api } from '../lib/api';
import {
  ALL_REGIONS,
  type AuthState,
  type NewsProviderRecord,
  type PlatformSettings,
  type SystemStatus,
  type ThemeMode,
  type UiLanguage,
} from '../shared/types';

interface SettingsScreenProps {
  theme: ThemeMode;
  onChangeTheme: (t: ThemeMode) => void;
  uiLang: UiLanguage;
  onChangeUiLang: (l: UiLanguage) => void;
  status: SystemStatus | null;
  authState: AuthState;
  onRequireAuth: () => void;
  onSettingsSaved: () => void;
}

export function SettingsScreen({
  theme,
  onChangeTheme,
  uiLang,
  onChangeUiLang,
  status,
  authState,
  onRequireAuth,
  onSettingsSaved,
}: SettingsScreenProps) {
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [providers, setProviders] = useState<NewsProviderRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [sRes, pRes] = await Promise.all([api.getSettings(), api.getProviders()]);
        setSettings(sRes.settings);
        setProviders(pRes.providers);
      } catch {
        // ignore
      }
    })();
  }, []);

  const handleSave = async () => {
    if (!settings) return;
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const res = await api.updateSettings(settings);
      setSettings(res.settings);
      onSettingsSaved();
      setNotice({
        type: 'ok',
        text: 'Settings saved. Trend scores and cloud discovery schedule updated.',
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save settings.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleProvider = async (p: NewsProviderRecord) => {
    if (!authState.authenticated) {
      onRequireAuth();
      return;
    }
    try {
      const res = await api.toggleProvider(p.id, !p.enabled);
      setProviders(res.providers);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Could not update provider.' });
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E2DFD7] pb-5 dark:border-white/10 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#9A7424] dark:text-[#C9A24D]">
            Appearance · Region Weights · Schedule · Publishing Rules
          </p>
          <h2 className="mt-1 font-serif text-3xl font-semibold">Platform Settings</h2>
        </div>
        {settings && (
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-2 bg-[#0B1220] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#162238] disabled:opacity-50 dark:bg-[#C9A24D] dark:text-[#0B1220] dark:hover:bg-[#D9B768]"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving…' : 'Save Configuration'}
          </button>
        )}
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

      {/* Appearance & Interface Language */}
      <section className="grid gap-6 border border-[#E2DFD7] bg-white p-6 dark:border-white/10 dark:bg-[#111B2E] md:grid-cols-2">
        <div className="space-y-2">
          <h3 className="font-serif text-lg font-semibold">Theme</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Switch between the flagship Dark Navy &amp; Gold newsroom and the Light Archival Broadsheet theme.
          </p>
          <div className="flex gap-2 pt-2">
            {(['dark', 'light'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onChangeTheme(t)}
                className={`px-4 py-2 text-xs font-semibold capitalize ${
                  theme === t
                    ? 'bg-[#0B1220] text-white dark:bg-[#C9A24D] dark:text-[#0B1220]'
                    : 'border border-[#E2DFD7] text-slate-600 dark:border-white/15 dark:text-slate-300'
                }`}
              >
                {t === 'dark' ? 'Dark Navy' : 'Light Broadsheet'}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="font-serif text-lg font-semibold">Navigation Language</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Choose English or Urdu labels for sidebar navigation. AI Post Studio always supports both English and Urdu.
          </p>
          <div className="flex gap-2 pt-2">
            {(
              [
                { id: 'en', label: 'English' },
                { id: 'ur', label: 'اردو (Urdu)' },
              ] as const
            ).map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => onChangeUiLang(l.id)}
                className={`px-4 py-2 text-xs font-semibold ${
                  uiLang === l.id
                    ? 'bg-[#0B1220] text-white dark:bg-[#C9A24D] dark:text-[#0B1220]'
                    : 'border border-[#E2DFD7] text-slate-600 dark:border-white/15 dark:text-slate-300'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {settings && (
        <>
          {/* Discovery Schedule & Automated Publishing Rules */}
          <section className="space-y-5 border border-[#E2DFD7] bg-white p-6 dark:border-white/10 dark:bg-[#111B2E]">
            <div>
              <h3 className="font-serif text-lg font-semibold">
                Discovery Schedule &amp; Automated Publishing Rules
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Runs continuously on the cloud backend independently of whether the Android app is open. No fixed daily quota; only qualifying stories pass.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex items-start justify-between gap-4 border border-[#E2DFD7] p-4 text-xs dark:border-white/10">
                <div>
                  <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                    Global Pause Switch
                  </span>
                  <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                    Immediately halts scheduled discovery runs and blocks all publishing attempts.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.globalPaused}
                  onChange={(e) => setSettings({ ...settings, globalPaused: e.target.checked })}
                  className="mt-1 h-4 w-4 accent-[#C9A24D]"
                />
              </label>

              <label className="flex items-start justify-between gap-4 border border-[#E2DFD7] p-4 text-xs dark:border-white/10">
                <div>
                  <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                    Enable Automatic Publishing
                  </span>
                  <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                    When disabled, stories must be approved and published manually from AI Post Studio.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoPublishEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, autoPublishEnabled: e.target.checked })
                  }
                  className="mt-1 h-4 w-4 accent-[#C9A24D]"
                />
              </label>

              <label className="flex items-start justify-between gap-4 border border-[#E2DFD7] p-4 text-xs dark:border-white/10">
                <div>
                  <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                    Require Verification for Auto-Publish
                  </span>
                  <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                    Never auto-publish unverified single-source or disputed stories.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.requireVerificationForAutoPublish}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      requireVerificationForAutoPublish: e.target.checked,
                    })
                  }
                  className="mt-1 h-4 w-4 accent-[#C9A24D]"
                />
              </label>

              <label className="flex items-start justify-between gap-4 border border-[#E2DFD7] p-4 text-xs dark:border-white/10">
                <div>
                  <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                    Prevent Repeated Graphics
                  </span>
                  <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                    Hashes every PNG graphic with SHA-256 and blocks identical reposts.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.preventRepeatedGraphics}
                  onChange={(e) =>
                    setSettings({ ...settings, preventRepeatedGraphics: e.target.checked })
                  }
                  className="mt-1 h-4 w-4 accent-[#C9A24D]"
                />
              </label>
            </div>

            <div className="grid gap-4 pt-2 sm:grid-cols-4 text-xs">
              <label className="block">
                <span className="text-slate-600 dark:text-slate-300">Schedule Interval (min)</span>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={settings.discoveryIntervalMinutes}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      discoveryIntervalMinutes: Number(e.target.value) || 15,
                    })
                  }
                  className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 font-mono tabular-nums dark:border-white/15 dark:bg-[#0B1220]"
                />
              </label>

              <label className="block">
                <span className="text-slate-600 dark:text-slate-300">Min Trend Score</span>
                <input
                  type="number"
                  min={30}
                  max={100}
                  value={settings.minTrendScoreToPublish}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      minTrendScoreToPublish: Number(e.target.value) || 72,
                    })
                  }
                  className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 font-mono tabular-nums dark:border-white/15 dark:bg-[#0B1220]"
                />
              </label>

              <label className="block">
                <span className="text-slate-600 dark:text-slate-300">Min Independent Sources</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={settings.minSourcesToPublish}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      minSourcesToPublish: Number(e.target.value) || 2,
                    })
                  }
                  className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 font-mono tabular-nums dark:border-white/15 dark:bg-[#0B1220]"
                />
              </label>

              <label className="block">
                <span className="text-slate-600 dark:text-slate-300">Duplicate Cooldown (hrs)</span>
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={settings.duplicateCooldownHours}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      duplicateCooldownHours: Number(e.target.value) || 24,
                    })
                  }
                  className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 font-mono tabular-nums dark:border-white/15 dark:bg-[#0B1220]"
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="text-slate-600 dark:text-slate-300">Auto-Post Caption Language</span>
                <select
                  value={settings.defaultPostLanguage}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      defaultPostLanguage: e.target.value as 'en' | 'ur' | 'both',
                    })
                  }
                  className="mt-1 w-full border border-[#E2DFD7] bg-[#F8F7F4] px-3 py-2 dark:border-white/15 dark:bg-[#0B1220]"
                >
                  <option value="both">Bilingual (English + اردو)</option>
                  <option value="ur">Urdu Only (اردو)</option>
                  <option value="en">English Only</option>
                </select>
              </label>
            </div>
          </section>

          {/* Priority Region Weights */}
          <section className="space-y-4 border border-[#E2DFD7] bg-white p-6 dark:border-white/10 dark:bg-[#111B2E]">
            <div>
              <h3 className="font-serif text-lg font-semibold">Priority Region Weights</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Adjust regional priority (0–100). Contributes up to 20 measured points in the transparent trend score.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              {ALL_REGIONS.map((region) => {
                const val = settings.regionPriorities[region] ?? 60;
                return (
                  <div key={region} className="space-y-1">
                    <div className="flex justify-between">
                      <span className="font-medium text-[#0F172A] dark:text-slate-200">
                        {region}
                      </span>
                      <span className="font-mono tabular-nums text-[#9A7424] dark:text-[#C9A24D]">
                        {val}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={val}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          regionPriorities: {
                            ...settings.regionPriorities,
                            [region]: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-[#C9A24D]"
                    />
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {/* Active News Providers */}
      <section className="border border-[#E2DFD7] bg-white p-6 dark:border-white/10 dark:bg-[#111B2E] space-y-4">
        <h3 className="font-serif text-lg font-semibold">
          News Discovery Providers ({providers.length})
        </h3>
        <div className="divide-y divide-[#E2DFD7] text-xs dark:divide-white/10">
          {providers.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-4 py-2.5">
              <div className="min-w-0">
                <p className="font-medium text-[#0F172A] dark:text-slate-100">
                  {p.name}{' '}
                  <span className="font-normal text-slate-500 dark:text-slate-400">
                    · {p.country} · {p.type.toUpperCase()}
                  </span>
                </p>
                <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {p.requiresKey && p.lastStatus === 'unconfigured'
                    ? `Optional API — set ${p.requiresKey} on server to activate`
                    : p.url}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleToggleProvider(p)}
                className={`shrink-0 border px-3 py-1 font-medium ${
                  p.enabled
                    ? 'border-emerald-600/30 text-emerald-700 dark:text-emerald-400'
                    : 'border-[#E2DFD7] text-slate-500 dark:border-white/15 dark:text-slate-400'
                }`}
              >
                {p.enabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Read-Only Server Integration Status & App Info */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="border border-[#E2DFD7] bg-white p-6 text-xs dark:border-white/10 dark:bg-[#111B2E] space-y-3">
          <h3 className="font-serif text-lg font-semibold">Server Integration Status</h3>
          <p className="text-slate-500 dark:text-slate-400">
            All credentials are managed strictly via server environment variables — never stored or entered in the browser.
          </p>
          <dl className="divide-y divide-[#E2DFD7] dark:divide-white/10">
            {[
              {
                name: 'Gemini Editorial AI',
                ok: status?.integrations.geminiConfigured,
                note: status?.integrations.geminiConfigured ? 'Ready (server-side)' : 'Not configured',
              },
              {
                name: 'Meta Graph API (Facebook Pages)',
                ok: status?.integrations.metaConnected,
                note: status?.integrations.metaConnected
                  ? 'Connected'
                  : status?.integrations.metaConfigured
                    ? 'Credentials set · Awaiting OAuth'
                    : 'META_APP_ID / SECRET not set',
              },
              {
                name: 'NewsAPI.org (optional)',
                ok: status?.integrations.newsApiConfigured,
                note: status?.integrations.newsApiConfigured ? 'Active' : 'Optional · Not set',
              },
              {
                name: 'GNews API (optional)',
                ok: status?.integrations.gNewsConfigured,
                note: status?.integrations.gNewsConfigured ? 'Active' : 'Optional · Not set',
              },
              {
                name: 'Instagram Graph API',
                ok: false,
                note: 'Architected for Phase 2',
              },
            ].map((row) => (
              <div key={row.name} className="flex items-center justify-between py-2.5">
                <dt className="font-medium text-[#0F172A] dark:text-slate-200">{row.name}</dt>
                <dd
                  className={
                    row.ok
                      ? 'font-medium text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }
                >
                  {row.note}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="border border-[#E2DFD7] bg-white p-6 text-xs dark:border-white/10 dark:bg-[#111B2E] space-y-3">
          <h3 className="font-serif text-lg font-semibold">Privacy, Android &amp; App Info</h3>
          <dl className="divide-y divide-[#E2DFD7] dark:divide-white/10">
            <div className="flex justify-between py-2">
              <dt className="text-slate-500 dark:text-slate-400">Application</dt>
              <dd className="font-medium">BM NEWS Editorial Platform</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-slate-500 dark:text-slate-400">Android Package ID</dt>
              <dd className="font-mono">com.bmnews.app</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-slate-500 dark:text-slate-400">Packaging</dt>
              <dd>Capacitor · GitHub Actions APK workflow</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-slate-500 dark:text-slate-400">Database &amp; Storage</dt>
              <dd>Server-side SQLite (WAL) + confined uploads</dd>
            </div>
          </dl>
          <p className="pt-2 leading-relaxed text-slate-500 dark:text-slate-400">
            Privacy notice: BM NEWS respects publisher copyright by generating original summaries with direct attribution links. Editor sessions remain strictly in memory, passwords use salted scrypt hashing, and Meta OAuth tokens are encrypted at rest on the backend server.
          </p>
        </section>
      </div>
    </div>
  );
}
