import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  FilePenLine,
  Flame,
  Image as ImageIcon,
  Pause,
  Play,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import {
  formatCountdown,
  formatExactTime,
  formatRelativeTime,
  safeExternalHref,
  verificationLabel,
} from '../lib/format';
import type { DiscoveryRun, NewsStory, ScreenId, SystemStatus } from '../shared/types';

const FALLBACK_HERO_IMG = '/src/assets/images/editorial_newsroom_backdrop_1796608523798.jpg';

interface DashboardScreenProps {
  status: SystemStatus | null;
  trendingStories: NewsStory[];
  recentRuns: DiscoveryRun[];
  loading: boolean;
  onNavigate: (screen: ScreenId) => void;
  onOpenStoryInStudio: (story: NewsStory) => void;
  onInspectVerify: (story: NewsStory) => void;
  onToggleGlobalPause: (paused: boolean) => void;
  onRunDiscovery: () => void;
  discoveryRunning: boolean;
}

export function DashboardScreen({
  status,
  trendingStories,
  recentRuns,
  loading,
  onNavigate,
  onOpenStoryInStudio,
  onInspectVerify,
  onToggleGlobalPause,
  onRunDiscovery,
  discoveryRunning,
}: DashboardScreenProps) {
  const [countdown, setCountdown] = useState('—');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  useEffect(() => {
    const tick = () => setCountdown(formatCountdown(status?.nextScheduledRunAt));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [status?.nextScheduledRunAt]);

  const lead = trendingStories[0] ?? null;
  const secondary = trendingStories.slice(1, 4);
  const briefList = trendingStories.slice(4, 9);

  useEffect(() => {
    setHeroImgFailed(false);
  }, [lead?.id]);

  const leadImageSrc = !heroImgFailed && lead?.imageUrl ? lead.imageUrl : FALLBACK_HERO_IMG;

  return (
    <div className="space-y-10">
      {/* Masthead Editorial Row */}
      <section className="flex flex-col justify-between gap-4 border-b border-[#E2DFD7] pb-6 dark:border-white/10 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-medium text-[#9A7424] dark:text-[#C9A24D]">
            {new Date().toLocaleDateString(undefined, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
            {' · '}Global Editorial Desk
          </p>
          <h2 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-[#0B1220] dark:text-[#F1F5F9] sm:text-4xl">
            Newsroom Command Center
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onToggleGlobalPause(!status?.globalPaused)}
            className={`inline-flex items-center gap-2 border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              status?.globalPaused
                ? 'border-amber-600/40 bg-amber-500/10 text-amber-800 dark:border-[#C9A24D]/50 dark:text-[#D9B768]'
                : 'border-[#E2DFD7] bg-white text-[#0F172A] hover:border-[#9A7424] dark:border-white/15 dark:bg-[#111B2E] dark:text-slate-200 dark:hover:border-[#C9A24D]'
            }`}
          >
            {status?.globalPaused ? (
              <>
                <Play className="h-3.5 w-3.5" />
                Resume Automation
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pause Automation
              </>
            )}
          </button>
        </div>
      </section>

      {/* Tier 1: Lead Ranked Story (Hero Split with items-stretch) */}
      {loading && !lead ? (
        <div className="grid gap-6 border border-[#E2DFD7] bg-white p-6 dark:border-white/10 dark:bg-[#111B2E] lg:grid-cols-12">
          <div className="h-64 animate-pulse bg-slate-200 dark:bg-white/5 lg:col-span-7" />
          <div className="space-y-4 lg:col-span-5">
            <div className="h-4 w-40 animate-pulse bg-slate-200 dark:bg-white/5" />
            <div className="h-8 w-full animate-pulse bg-slate-200 dark:bg-white/5" />
            <div className="h-20 w-full animate-pulse bg-slate-200 dark:bg-white/5" />
          </div>
        </div>
      ) : lead ? (
        <section className="grid items-stretch border border-[#E2DFD7] bg-white dark:border-white/10 dark:bg-[#111B2E] lg:grid-cols-12">
          <div className="relative min-h-[260px] overflow-hidden bg-[#0D1628] lg:col-span-7">
            <img
              src={leadImageSrc}
              alt={lead.title}
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1220]/70 via-transparent to-transparent" />
            <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between text-xs text-slate-200">
              <span>Lead Trending Story · Rank #1</span>
              <span className="font-mono font-semibold tabular-nums text-[#D9B768]">
                Trend {lead.trendScore.toFixed(1)} / 100
              </span>
            </div>
          </div>

          <div className="flex flex-col justify-between p-6 lg:col-span-5 lg:p-8">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-[#9A7424] dark:text-[#C9A24D]">
                  {lead.country}
                </span>
                <span aria-hidden="true">·</span>
                <span>{lead.category}</span>
                <span aria-hidden="true">·</span>
                <span>{lead.sourceName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatRelativeTime(lead.publishedAt)}
                </span>
              </div>

              <h3 className="font-serif text-2xl font-semibold leading-snug text-[#0B1220] dark:text-[#F1F5F9] lg:text-[28px]">
                {lead.title}
              </h3>

              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {lead.summary}
              </p>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                <span className={`font-medium ${verificationLabel(lead.verificationStatus).toneClass}`}>
                  {verificationLabel(lead.verificationStatus).text}
                </span>
                <span className="mx-2" aria-hidden="true">·</span>
                <span>{lead.trendBreakdown.explanation}</span>
              </p>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-[#E2DFD7] pt-5 dark:border-white/10">
              <button
                type="button"
                onClick={() => onOpenStoryInStudio(lead)}
                className="inline-flex items-center gap-2 bg-[#0B1220] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#162238] dark:bg-[#C9A24D] dark:text-[#0B1220] dark:hover:bg-[#D9B768]"
              >
                <FilePenLine className="h-3.5 w-3.5" />
                Draft Post
              </button>
              <button
                type="button"
                onClick={() => onInspectVerify(lead)}
                className="inline-flex items-center gap-1.5 border border-[#E2DFD7] px-3.5 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#9A7424] dark:border-white/15 dark:text-slate-200 dark:hover:border-[#C9A24D]"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Verify
              </button>
              {safeExternalHref(lead.url) && (
                <a
                  href={safeExternalHref(lead.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-[#9A7424] dark:text-slate-300 dark:hover:text-[#C9A24D]"
                >
                  Source
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        </section>
      ) : (
        <section className="border border-[#E2DFD7] bg-white p-10 text-center dark:border-white/10 dark:bg-[#111B2E]">
          <h3 className="font-serif text-xl font-semibold">
            {discoveryRunning ? 'Fetching live worldwide RSS feeds…' : 'No discovered stories yet'}
          </h3>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600 dark:text-slate-400">
            BM NEWS only displays real stories from legitimate RSS and news API providers. Trigger a live discovery sync to populate your newsroom.
          </p>
          <button
            type="button"
            onClick={onRunDiscovery}
            disabled={discoveryRunning}
            className="mt-5 bg-[#0B1220] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50 dark:bg-[#C9A24D] dark:text-[#0B1220]"
          >
            {discoveryRunning ? 'Syncing live feeds…' : 'Run Live Discovery Now'}
          </button>
        </section>
      )}

      {/* Full-Width 4-Column Genuine System Status Strip */}
      <section
        aria-label="System status"
        className="grid grid-cols-2 divide-x divide-y divide-[#E2DFD7] border border-[#E2DFD7] bg-white dark:divide-white/10 dark:border-white/10 dark:bg-[#111B2E] lg:grid-cols-4 lg:divide-y-0"
      >
        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Discovered Stories</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0B1220] dark:text-white">
            {status ? status.totalClusters : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {status ? `${status.totalStories} articles · ${status.activeProviders} active feeds` : 'Loading…'}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Cloud Discovery Schedule</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0B1220] dark:text-white">
            {status?.globalPaused ? 'Paused' : countdown}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Every {status?.discoveryIntervalMinutes ?? 15}m · Last{' '}
            {formatRelativeTime(status?.lastDiscoveryRun?.finishedAt || status?.lastDiscoveryRun?.startedAt)}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Editorial AI & Meta API</p>
          <p className="mt-1.5 text-base font-semibold text-[#0B1220] dark:text-white">
            {status?.integrations.geminiConfigured ? 'Gemini Ready' : 'Gemini Unset'}
            {' · '}
            <span
              className={
                status?.integrations.metaConnected
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
              }
            >
              {status?.integrations.metaConnected ? 'FB Connected' : 'FB Not Connected'}
            </span>
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Auto-publish: {status?.autoPublishEnabled && !status?.globalPaused ? 'Enabled' : 'Manual only'}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Actual Published Posts</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#0B1220] dark:text-white">
            {status ? status.totalPublished : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {status ? `${status.totalFailed} failed attempts logged` : 'Loading…'}
          </p>
        </div>
      </section>

      {/* Tier 2: Secondary Trending Features */}
      {secondary.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-baseline justify-between border-b border-[#E2DFD7] pb-3 dark:border-white/10">
            <h3 className="font-serif text-xl font-semibold">Secondary Trending Desk</h3>
            <button
              type="button"
              onClick={() => onNavigate('trending')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#9A7424] hover:underline dark:text-[#C9A24D]"
            >
              View all ranked stories
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {secondary.map((story, i) => (
              <article
                key={story.id}
                className="flex flex-col justify-between border border-[#E2DFD7] bg-white p-5 dark:border-white/10 dark:bg-[#111B2E]"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      #{i + 2} · {story.country} · {story.category}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-[#9A7424] dark:text-[#C9A24D]">
                      {story.trendScore.toFixed(0)}
                    </span>
                  </div>
                  <h4 className="font-serif text-lg font-semibold leading-snug text-[#0B1220] dark:text-[#F1F5F9]">
                    {story.title}
                  </h4>
                  <p className="line-clamp-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {story.summary}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[#E2DFD7] pt-3 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                  <span className="truncate">
                    {story.sourceName} · {formatRelativeTime(story.publishedAt)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenStoryInStudio(story)}
                    className="shrink-0 font-semibold text-[#9A7424] hover:underline dark:text-[#C9A24D]"
                  >
                    Draft
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Tier 3: Quick Editorial Shortcuts + Live Backend Activity */}
      <section className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="flex items-baseline justify-between border-b border-[#E2DFD7] pb-3 dark:border-white/10">
            <h3 className="font-serif text-xl font-semibold">Latest Briefings</h3>
            <button
              type="button"
              onClick={() => onNavigate('global-news')}
              className="text-xs font-medium text-[#9A7424] hover:underline dark:text-[#C9A24D]"
            >
              Open Global News
            </button>
          </div>
          {briefList.length > 0 ? (
            <ul className="divide-y divide-[#E2DFD7] dark:divide-white/10">
              {briefList.map((story) => (
                <li key={story.id} className="flex items-start justify-between gap-4 py-3.5">
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {story.country} · {story.category} · {story.sourceName} ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatRelativeTime(story.publishedAt)}
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => onInspectVerify(story)}
                      className="text-left font-serif text-base font-medium leading-snug text-[#0B1220] hover:text-[#9A7424] dark:text-slate-100 dark:hover:text-[#C9A24D]"
                    >
                      {story.title}
                    </button>
                  </div>
                  <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                    {story.trendScore.toFixed(1)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-sm text-slate-500 dark:text-slate-400">
              Additional briefings appear automatically after discovery runs complete.
            </p>
          )}
        </div>

        <div className="space-y-8 lg:col-span-5">
          {/* Shortcuts */}
          <div className="space-y-3">
            <h3 className="border-b border-[#E2DFD7] pb-3 font-serif text-xl font-semibold dark:border-white/10">
              Editorial Shortcuts
            </h3>
            <div className="divide-y divide-[#E2DFD7] border border-[#E2DFD7] bg-white dark:divide-white/10 dark:border-white/10 dark:bg-[#111B2E]">
              {[
                {
                  id: 'post-studio' as ScreenId,
                  label: 'AI Post Studio',
                  desc: 'Generate & edit English and Urdu captions',
                  icon: FilePenLine,
                },
                {
                  id: 'graphics' as ScreenId,
                  label: 'Graphic References',
                  desc: 'Upload brand logos & export social PNGs',
                  icon: ImageIcon,
                },
                {
                  id: 'trending' as ScreenId,
                  label: 'Trend Intelligence',
                  desc: 'Inspect transparent scores & source clusters',
                  icon: Flame,
                },
                {
                  id: 'facebook' as ScreenId,
                  label: 'Facebook Connection',
                  desc: status?.integrations.metaConnected
                    ? 'Connected via official Meta Graph API'
                    : 'Configure Meta Graph API credentials',
                  icon: Share2,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#F8F7F4] dark:hover:bg-white/5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon className="h-4 w-4 shrink-0 text-[#9A7424] dark:text-[#C9A24D]" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0B1220] dark:text-slate-100">
                          {item.label}
                        </p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Genuine Backend Discovery Log */}
          <div className="space-y-3">
            <h3 className="border-b border-[#E2DFD7] pb-3 font-serif text-xl font-semibold dark:border-white/10">
              Recent Backend Activity
            </h3>
            {recentRuns.length > 0 ? (
              <ul className="divide-y divide-[#E2DFD7] text-xs dark:divide-white/10">
                {recentRuns.slice(0, 5).map((run) => (
                  <li key={run.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-[#0F172A] dark:text-slate-200">
                        Discovery ({run.trigger}) ·{' '}
                        <span
                          className={
                            run.status === 'completed'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : run.status === 'failed'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-amber-600 dark:text-[#D9B768]'
                          }
                        >
                          {run.status}
                        </span>
                      </p>
                      <p className="mt-0.5 text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        +{run.newStoriesAdded} new · {run.duplicatesMerged} clustered ·{' '}
                        {run.providersSucceeded}/{run.providersChecked} feeds
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {formatExactTime(run.startedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No discovery runs logged yet.
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
