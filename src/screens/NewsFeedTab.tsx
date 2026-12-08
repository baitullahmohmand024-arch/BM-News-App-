import React, { useMemo, useState } from 'react';
import { ArrowRight, ExternalLink, Flame, RefreshCw, Search } from 'lucide-react';
import { formatRelativeTime, safeExternalHref } from '../lib/format';
import { resolveApiUrl } from '../lib/api';
import type { NewsStory } from '../shared/types';

interface NewsFeedTabProps {
  stories: NewsStory[];
  loading: boolean;
  syncing: boolean;
  onSync: () => void;
  onPickStory: (story: NewsStory, autoWriteUrdu: boolean) => void;
}

const URDU_REGEX = /[\u0600-\u06FF]/;

export function hasUrduScript(text: string): boolean {
  return URDU_REGEX.test(text);
}

type FeedFilter = 'urdu' | 'trending' | 'latest' | 'all';

export function NewsFeedTab({
  stories,
  loading,
  syncing,
  onSync,
  onPickStory,
}: NewsFeedTabProps) {
  const [filter, setFilter] = useState<FeedFilter>('urdu');
  const [query, setQuery] = useState('');

  const urduCount = useMemo(
    () => stories.filter((s) => hasUrduScript(s.title)).length,
    [stories],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = stories.filter((s) => {
      if (filter === 'urdu') return hasUrduScript(s.title) || s.country === 'Pakistan';
      if (filter === 'trending') return s.country === 'Pakistan' || s.trendScore >= 60;
      return true;
    });

    // If user picked Urdu tab and Urdu articles exist, keep Urdu script on top
    if (q) {
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.summary.toLowerCase().includes(q) ||
          s.sourceName.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q),
      );
    }

    return [...list].sort((a, b) => {
      if (filter === 'urdu') {
        const aUr = hasUrduScript(a.title) ? 1 : 0;
        const bUr = hasUrduScript(b.title) ? 1 : 0;
        if (aUr !== bUr) return bUr - aUr;
        return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
      }
      if (filter === 'latest') {
        return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
      }
      // trending / all
      const aPk = a.country === 'Pakistan' ? 1 : 0;
      const bPk = b.country === 'Pakistan' ? 1 : 0;
      if (filter === 'trending' && aPk !== bPk) return bPk - aPk;
      return b.trendScore - a.trendScore || Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
    });
  }, [stories, filter, query]);

  const lead = filtered[0] || null;
  const rest = filtered.slice(1, 37);

  const getThumbSrc = (url: string | null) =>
    url ? resolveApiUrl(`/api/image-proxy?url=${encodeURIComponent(url)}`) : null;

  return (
    <div className="space-y-8">
      {/* Top Bar: Headline + Search + Sync */}
      <div className="flex flex-col gap-5 border-b border-[#E2DFD7] pb-6 dark:border-white/10 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-[#9A7424] dark:text-[#F0B93A]">
            Pakistan Live News · BBC Urdu · Express · Jang · DW Urdu · Dawn
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-bold tracking-tight sm:text-4xl">
            Trending Urdu News
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[210px] flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search news / خبر تلاش کریں…"
              className="w-full border border-[#E2DFD7] bg-white py-2.5 pl-9 pr-3 text-xs text-[#0B1220] placeholder:text-slate-400 focus:border-[#9A7424] focus:outline-none dark:border-white/15 dark:bg-[#0A1935] dark:text-white dark:focus:border-[#F0B93A]"
            />
          </div>

          <button
            type="button"
            onClick={onSync}
            disabled={syncing}
            className="inline-flex items-center gap-2 bg-[#041029] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0B224E] disabled:opacity-50 dark:bg-[#F0B93A] dark:text-[#041029] dark:hover:bg-[#F8CB5C]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Searching…' : 'Refresh News'}
          </button>
        </div>
      </div>

      {/* Simple Segmented Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="News filter"
          className="inline-flex bg-[#EBE7DE] p-1 dark:bg-[#0A1935]"
        >
          {(
            [
              { id: 'urdu', label: `Urdu & Pakistan (${urduCount > 0 ? urduCount : filtered.length})` },
              { id: 'trending', label: 'Trending' },
              { id: 'latest', label: 'Latest' },
              { id: 'all', label: 'All' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={filter === t.id}
              onClick={() => setFilter(t.id)}
              className={`px-3.5 py-2 text-xs font-semibold transition-colors ${
                filter === t.id
                  ? 'bg-white text-[#041029] shadow-sm dark:bg-[#F0B93A] dark:text-[#041029]'
                  : 'text-slate-600 hover:text-[#041029] dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Tap any story to build your BM News picture post with AI Urdu hook &amp; caption
        </p>
      </div>

      {/* Loading Skeleton */}
      {loading && stories.length === 0 ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-64 animate-pulse border border-[#E2DFD7] bg-white dark:border-white/10 dark:bg-[#0A1935]"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="border border-[#E2DFD7] bg-white px-6 py-14 text-center dark:border-white/10 dark:bg-[#0A1935]">
          <p className="font-serif text-xl font-semibold">No matching news yet</p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Click <strong>Refresh News</strong> to pull the latest trending Pakistani Urdu stories.
          </p>
          <button
            type="button"
            onClick={onSync}
            disabled={syncing}
            className="mt-5 inline-flex items-center gap-2 bg-[#F0B93A] px-5 py-2.5 text-xs font-semibold text-[#041029]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            Fetch Pakistani Urdu News
          </button>
        </div>
      ) : (
        <>
          {/* Lead Featured Story (Single Dominant Focal Anchor) */}
          {lead && (
            <article className="grid overflow-hidden border border-[#E2DFD7] bg-white dark:border-white/10 dark:bg-[#0A1935] lg:grid-cols-12">
              <div className="relative aspect-[16/10] bg-[#041029] lg:col-span-6 lg:aspect-auto lg:min-h-[340px]">
                {lead.imageUrl ? (
                  <img
                    src={getThumbSrc(lead.imageUrl) || lead.imageUrl}
                    alt={lead.title}
                    className="h-full w-full object-cover"
                    loading="eager"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#02153E] via-[#062866] to-[#02153E] p-8 text-center">
                    <div>
                      <p className="font-serif text-4xl font-bold tracking-tight text-[#F0B93A]">
                        BM NEWS
                      </p>
                      <p className="mt-2 text-xs tracking-widest text-white/70">
                        REAL NEWS · REAL TIME
                      </p>
                    </div>
                  </div>
                )}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#041029]/75 via-transparent to-transparent lg:bg-gradient-to-r lg:from-transparent lg:to-[#0A1935]/40" />
              </div>

              <div className="flex flex-col justify-between gap-6 p-6 sm:p-8 lg:col-span-6">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#DC2626] dark:text-[#F87171]">
                      <Flame className="h-3.5 w-3.5" />
                      Top Story
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#041029] dark:text-slate-200">
                      {lead.sourceName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeTime(lead.publishedAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-[#9A7424] dark:text-[#F0B93A]">
                      Trend {Math.round(lead.trendScore)}
                    </span>
                  </div>

                  {hasUrduScript(lead.title) ? (
                    <h2
                      dir="rtl"
                      className="font-urdu text-2xl font-bold leading-[2.05] text-[#041029] dark:text-white sm:text-3xl"
                    >
                      {lead.title}
                    </h2>
                  ) : (
                    <h2 className="font-serif text-2xl font-bold leading-snug text-[#041029] dark:text-white sm:text-3xl">
                      {lead.title}
                    </h2>
                  )}

                  {lead.summary && (
                    <p
                      dir={hasUrduScript(lead.summary) ? 'rtl' : 'ltr'}
                      className={`line-clamp-3 text-slate-600 dark:text-slate-300 ${
                        hasUrduScript(lead.summary)
                          ? 'font-urdu text-sm leading-[2.1]'
                          : 'text-sm leading-relaxed'
                      }`}
                    >
                      {lead.summary}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 border-t border-[#E2DFD7] pt-5 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => onPickStory(lead, true)}
                    className="inline-flex items-center gap-2 bg-[#041029] px-5 py-3 text-xs font-semibold text-white transition-colors hover:bg-[#0B224E] dark:bg-[#F0B93A] dark:text-[#041029] dark:hover:bg-[#F8CB5C]"
                  >
                    Make Urdu Graphic &amp; Share
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  {safeExternalHref(lead.url) && (
                    <a
                      href={lead.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-500 hover:text-[#9A7424] dark:text-slate-400 dark:hover:text-[#F0B93A]"
                    >
                      Source
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            </article>
          )}

          {/* Clean Editorial Grid */}
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((story) => {
              const isUr = hasUrduScript(story.title);
              return (
                <article
                  key={story.id}
                  className="group flex flex-col justify-between overflow-hidden border border-[#E2DFD7] bg-white transition-colors hover:border-[#9A7424] dark:border-white/10 dark:bg-[#0A1935] dark:hover:border-[#F0B93A]/60"
                >
                  <div>
                    {story.imageUrl && (
                      <div className="aspect-[16/9] overflow-hidden bg-[#041029]">
                        <img
                          src={getThumbSrc(story.imageUrl) || story.imageUrl}
                          alt={story.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          onError={(e) => {
                            const parent = e.currentTarget.parentElement;
                            if (parent) parent.style.display = 'none';
                          }}
                        />
                      </div>
                    )}

                    <div className="space-y-3 p-5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-[#041029] dark:text-slate-200">
                          {story.sourceName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeTime(story.publishedAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-[#9A7424] dark:text-[#F0B93A]">
                          {Math.round(story.trendScore)}
                        </span>
                      </div>

                      <h3
                        dir={isUr ? 'rtl' : 'ltr'}
                        className={
                          isUr
                            ? 'font-urdu text-lg font-bold leading-[2.1] text-[#041029] dark:text-white'
                            : 'font-serif text-lg font-semibold leading-snug text-[#041029] dark:text-white'
                        }
                      >
                        {story.title}
                      </h3>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#E2DFD7] px-5 py-3.5 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => onPickStory(story, true)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A7424] hover:underline dark:text-[#F0B93A]"
                    >
                      Make Post &amp; Share
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>

                    {safeExternalHref(story.url) && (
                      <a
                        href={story.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Read original from ${story.sourceName}`}
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
