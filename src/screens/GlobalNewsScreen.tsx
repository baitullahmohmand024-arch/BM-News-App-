import React, { useMemo, useState } from 'react';
import { ExternalLink, FilePenLine, Search, ShieldCheck, X } from 'lucide-react';
import {
  ALL_REGIONS,
  NEWS_CATEGORIES,
  type NewsStory,
  type VerificationStatus,
} from '../shared/types';
import {
  formatExactTime,
  formatRelativeTime,
  safeExternalHref,
  verificationLabel,
} from '../lib/format';

interface GlobalNewsScreenProps {
  stories: NewsStory[];
  loading: boolean;
  onOpenInStudio: (story: NewsStory) => void;
  onInspectVerify: (story: NewsStory) => void;
  onRunDiscovery: () => void;
  discoveryRunning: boolean;
}

export function GlobalNewsScreen({
  stories,
  loading,
  onOpenInStudio,
  onInspectVerify,
  onRunDiscovery,
  discoveryRunning,
}: GlobalNewsScreenProps) {
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<string>('All');
  const [category, setCategory] = useState<string>('All');
  const [verification, setVerification] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'latest' | 'trending'>('latest');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = stories.filter((s) => {
      if (region !== 'All' && s.country !== region) return false;
      if (category !== 'All' && s.category !== category) return false;
      if (verification !== 'All' && s.verificationStatus !== (verification as VerificationStatus)) {
        return false;
      }
      if (q) {
        const hay = `${s.title} ${s.summary} ${s.sourceName} ${s.country} ${s.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) =>
      sortBy === 'trending'
        ? b.trendScore - a.trendScore
        : Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
    );
  }, [stories, query, region, category, verification, sortBy]);

  const hasFilters = query || region !== 'All' || category !== 'All' || verification !== 'All';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b border-[#E2DFD7] pb-5 dark:border-white/10">
        <p className="text-xs font-medium text-[#9A7424] dark:text-[#C9A24D]">
          Verified RSS & Legitimate News APIs · 8 Priority Regions
        </p>
        <div className="mt-1 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <h2 className="font-serif text-3xl font-semibold">Global News Wire</h2>
          <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            Showing {filtered.length} of {stories.length} unique stories
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="space-y-4 border-b border-[#E2DFD7] pb-5 dark:border-white/10">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search headlines, summaries, publishers…"
              className="w-full border border-[#E2DFD7] bg-white py-2.5 pl-9 pr-3 text-sm text-[#0F172A] outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#111B2E] dark:text-white dark:focus:border-[#C9A24D]"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="border border-[#E2DFD7] bg-white px-3 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#111B2E] dark:text-white dark:focus:border-[#C9A24D] md:col-span-3"
          >
            <option value="All">All Categories (12)</option>
            {NEWS_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by verification status"
            value={verification}
            onChange={(e) => setVerification(e.target.value)}
            className="border border-[#E2DFD7] bg-white px-3 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#111B2E] dark:text-white dark:focus:border-[#C9A24D] md:col-span-2"
          >
            <option value="All">Any Verification</option>
            <option value="confirmed">Confirmed</option>
            <option value="developing">Developing</option>
            <option value="unverified">Unverified</option>
            <option value="disputed">Disputed</option>
          </select>

          <select
            aria-label="Sort stories"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'latest' | 'trending')}
            className="border border-[#E2DFD7] bg-white px-3 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#9A7424] dark:border-white/15 dark:bg-[#111B2E] dark:text-white dark:focus:border-[#C9A24D] md:col-span-2"
          >
            <option value="latest">Newest First</option>
            <option value="trending">Highest Trend</option>
          </select>
        </div>

        {/* Priority Region Interactive Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', ...ALL_REGIONS] as const).map((r) => {
            const active = region === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => setRegion(r)}
                className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0B1220] text-white dark:bg-[#C9A24D] dark:text-[#0B1220]'
                    : 'bg-[#F1EFEA] text-slate-700 hover:bg-[#E2DFD7] dark:bg-[#111B2E] dark:text-slate-300 dark:hover:bg-[#162238]'
                }`}
              >
                {r}
              </button>
            );
          })}
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setRegion('All');
                setCategory('All');
                setVerification('All');
              }}
              className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-[#0B1220] dark:text-slate-400 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Stories List */}
      {loading && stories.length === 0 ? (
        <div className="space-y-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse border border-[#E2DFD7] bg-white dark:border-white/10 dark:bg-[#111B2E]"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="border border-[#E2DFD7] bg-white p-10 text-center dark:border-white/10 dark:bg-[#111B2E]">
          <p className="font-serif text-lg font-semibold">No matching stories found</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {stories.length === 0
              ? 'Run a live RSS discovery sync to pull stories from global publishers.'
              : 'Try broadening your region, category, or search term.'}
          </p>
          {stories.length === 0 && (
            <button
              type="button"
              onClick={onRunDiscovery}
              disabled={discoveryRunning}
              className="mt-4 bg-[#0B1220] px-4 py-2 text-xs font-semibold text-white dark:bg-[#C9A24D] dark:text-[#0B1220]"
            >
              {discoveryRunning ? 'Syncing…' : 'Sync Live Feeds'}
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-[#E2DFD7] border-t border-b border-[#E2DFD7] dark:divide-white/10 dark:border-white/10">
          {filtered.map((story) => {
            const v = verificationLabel(story.verificationStatus);
            const href = safeExternalHref(story.url);
            return (
              <article
                key={story.id}
                className="grid gap-5 py-6 md:grid-cols-12 md:items-start"
              >
                <div className="space-y-2 md:col-span-9">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-[#9A7424] dark:text-[#C9A24D]">
                      {story.country}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{story.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#0F172A] dark:text-slate-200">
                      {story.sourceName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <time
                      dateTime={story.publishedAt}
                      title={formatExactTime(story.publishedAt)}
                      className="font-mono tabular-nums"
                    >
                      {formatRelativeTime(story.publishedAt)}
                    </time>
                    {story.sourceCount > 1 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-[#0F172A] dark:text-slate-200">
                          {story.sourceCount} independent sources
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className={v.toneClass}>{v.text}</span>
                  </div>

                  <h3 className="font-serif text-xl font-semibold leading-snug text-[#0B1220] dark:text-[#F1F5F9]">
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-[#9A7424] dark:hover:text-[#C9A24D] transition-colors"
                      >
                        {story.title}
                      </a>
                    ) : (
                      story.title
                    )}
                  </h3>

                  <p className="max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {story.summary}
                  </p>

                  <div className="flex flex-wrap items-center gap-4 pt-2 text-xs">
                    <button
                      type="button"
                      onClick={() => onOpenInStudio(story)}
                      className="inline-flex items-center gap-1.5 font-semibold text-[#9A7424] hover:underline dark:text-[#C9A24D]"
                    >
                      <FilePenLine className="h-3.5 w-3.5" />
                      Open in AI Post Studio
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectVerify(story)}
                      className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-[#0B1220] dark:text-slate-300 dark:hover:text-white"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {story.verificationReport ? 'View Verification Report' : 'Verify Cross-Source'}
                    </button>
                    {href && (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-slate-500 hover:text-[#0B1220] dark:text-slate-400 dark:hover:text-white"
                      >
                        Original Article
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[#E2DFD7] pt-3 dark:border-white/10 md:col-span-3 md:flex-col md:items-end md:border-t-0 md:pt-0">
                  <div className="md:text-right">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Trend Score</p>
                    <p className="font-mono text-2xl font-semibold tabular-nums text-[#0B1220] dark:text-[#D9B768]">
                      {story.trendScore.toFixed(1)}
                    </p>
                  </div>
                  <p className="text-right font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 md:mt-2">
                    {formatExactTime(story.publishedAt)}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
