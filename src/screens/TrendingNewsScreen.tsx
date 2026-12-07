import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, FilePenLine, ShieldCheck } from 'lucide-react';
import {
  formatRelativeTime,
  safeExternalHref,
  verificationLabel,
} from '../lib/format';
import type { NewsStory } from '../shared/types';

interface TrendingNewsScreenProps {
  stories: NewsStory[];
  loading: boolean;
  onOpenInStudio: (story: NewsStory) => void;
  onInspectVerify: (story: NewsStory) => void;
}

export function TrendingNewsScreen({
  stories,
  loading,
  onOpenInStudio,
  onInspectVerify,
}: TrendingNewsScreenProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [onlyMultiSource, setOnlyMultiSource] = useState(false);

  const ranked = useMemo(() => {
    const base = [...stories].sort((a, b) => b.trendScore - a.trendScore);
    return onlyMultiSource ? base.filter((s) => s.sourceCount > 1) : base;
  }, [stories, onlyMultiSource]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E2DFD7] pb-5 dark:border-white/10 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-medium text-[#9A7424] dark:text-[#C9A24D]">
            Transparent Ranking · Measured Signals vs Estimated Potential
          </p>
          <h2 className="mt-1 font-serif text-3xl font-semibold">Trending News Intelligence</h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyMultiSource(false)}
            className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              !onlyMultiSource
                ? 'bg-[#0B1220] text-white dark:bg-[#C9A24D] dark:text-[#0B1220]'
                : 'bg-[#F1EFEA] text-slate-700 dark:bg-[#111B2E] dark:text-slate-300'
            }`}
          >
            All Ranked ({stories.length})
          </button>
          <button
            type="button"
            onClick={() => setOnlyMultiSource(true)}
            className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              onlyMultiSource
                ? 'bg-[#0B1220] text-white dark:bg-[#C9A24D] dark:text-[#0B1220]'
                : 'bg-[#F1EFEA] text-slate-700 dark:bg-[#111B2E] dark:text-slate-300'
            }`}
          >
            Multi-Source Clusters ({stories.filter((s) => s.sourceCount > 1).length})
          </button>
        </div>
      </div>

      {/* Methodology note (honest, no fake traffic) */}
      <div className="grid gap-4 border border-[#E2DFD7] bg-white p-5 text-xs dark:border-white/10 dark:bg-[#111B2E] md:grid-cols-2">
        <div>
          <p className="font-semibold text-[#0B1220] dark:text-slate-100">
            Measured Signals (0–70 pts)
          </p>
          <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
            Derived strictly from observable metadata: freshness decay from original publication timestamp (0–25), independent corroborating source count after near-duplicate clustering (0–25), and your configured regional priority weight (0–20).
          </p>
        </div>
        <div>
          <p className="font-semibold text-[#0B1220] dark:text-slate-100">
            Estimated Editorial Potential (0–30 pts)
          </p>
          <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
            Category editorial importance (0–15) plus estimated engagement potential from RSS prominence &amp; pickup cues (0–15). BM NEWS never invents fake traffic counts or pageviews.
          </p>
        </div>
      </div>

      {loading && stories.length === 0 ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-32 animate-pulse border border-[#E2DFD7] bg-white dark:border-white/10 dark:bg-[#111B2E]"
            />
          ))}
        </div>
      ) : ranked.length === 0 ? (
        <div className="border border-[#E2DFD7] bg-white p-10 text-center dark:border-white/10 dark:bg-[#111B2E]">
          <p className="font-serif text-lg font-semibold">No stories match this filter yet</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {onlyMultiSource
              ? 'No multi-source duplicate clusters detected in the current batch yet. Switch to All Ranked or sync again shortly.'
              : 'Trigger a news discovery sync to rank real trending stories.'}
          </p>
        </div>
      ) : (
        <ol className="divide-y divide-[#E2DFD7] border border-[#E2DFD7] bg-white dark:divide-white/10 dark:border-white/10 dark:bg-[#111B2E]">
          {ranked.slice(0, 35).map((story, idx) => {
            const expanded = expandedId === story.id;
            const b = story.trendBreakdown;
            const v = verificationLabel(story.verificationStatus);
            const href = safeExternalHref(story.url);

            return (
              <li key={story.id} className="p-5 sm:p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex gap-4 min-w-0">
                    <span className="w-8 shrink-0 font-mono text-lg font-semibold tabular-nums text-[#9A7424] dark:text-[#C9A24D]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-[#0F172A] dark:text-slate-200">
                          {story.country}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{story.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{story.sourceName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatRelativeTime(story.publishedAt)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={v.toneClass}>{v.text}</span>
                      </div>

                      <h3 className="font-serif text-xl font-semibold leading-snug text-[#0B1220] dark:text-[#F1F5F9]">
                        {story.title}
                      </h3>

                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Why trending: {b.explanation}
                      </p>

                      <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                        <button
                          type="button"
                          onClick={() => setExpandedId(expanded ? null : story.id)}
                          className="inline-flex items-center gap-1 font-medium text-[#0B1220] hover:text-[#9A7424] dark:text-slate-200 dark:hover:text-[#C9A24D]"
                        >
                          {expanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                          Score breakdown
                          {story.relatedArticles && story.relatedArticles.length > 0
                            ? ` & ${story.relatedArticles.length} related`
                            : ''}
                        </button>
                        <button
                          type="button"
                          onClick={() => onInspectVerify(story)}
                          className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-[#0B1220] dark:text-slate-300 dark:hover:text-white"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Verify
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenInStudio(story)}
                          className="inline-flex items-center gap-1 font-semibold text-[#9A7424] hover:underline dark:text-[#C9A24D]"
                        >
                          <FilePenLine className="h-3.5 w-3.5" />
                          Draft Post
                        </button>
                        {href && (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-slate-500 hover:text-[#0B1220] dark:text-slate-400 dark:hover:text-white"
                          >
                            Read source
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right score summary */}
                  <div className="flex shrink-0 items-baseline justify-between gap-6 pl-12 lg:flex-col lg:items-end lg:pl-0">
                    <div className="lg:text-right">
                      <p className="font-mono text-3xl font-semibold tabular-nums text-[#0B1220] dark:text-[#C9A24D]">
                        {story.trendScore.toFixed(1)}
                      </p>
                      <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {b.measuredSubtotal.toFixed(1)} measured · {b.estimatedSubtotal.toFixed(1)} est.
                      </p>
                    </div>
                    <div className="h-1.5 w-32 bg-[#E2DFD7] dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#9A7424] dark:bg-[#C9A24D]"
                        style={{ width: `${Math.min(100, Math.max(4, story.trendScore))}%` }}
                      />
                    </div>
                  </div>
                </div>

                {expanded && (
                  <div className="mt-5 border-t border-[#E2DFD7] pt-5 pl-0 dark:border-white/10 sm:pl-12 space-y-5">
                    <div className="grid gap-4 sm:grid-cols-5 text-xs">
                      {[
                        { label: 'Freshness', type: 'Measured', val: b.freshnessScore, max: 25 },
                        { label: 'Source Count', type: 'Measured', val: b.coverageScore, max: 25 },
                        { label: 'Region Weight', type: 'Measured', val: b.regionScore, max: 20 },
                        { label: 'Importance', type: 'Estimated', val: b.importanceScore, max: 15 },
                        { label: 'Engagement Pot.', type: 'Estimated', val: b.engagementPotential, max: 15 },
                      ].map((metric) => (
                        <div key={metric.label} className="space-y-1.5">
                          <div className="flex items-baseline justify-between">
                            <span className="font-medium text-[#0F172A] dark:text-slate-200">
                              {metric.label}
                            </span>
                            <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                              {metric.val.toFixed(1)}/{metric.max}
                            </span>
                          </div>
                          <div className="h-1 w-full bg-[#E2DFD7] dark:bg-white/10">
                            <div
                              className={`h-full ${
                                metric.type === 'Measured'
                                  ? 'bg-[#0B1220] dark:bg-[#C9A24D]'
                                  : 'bg-slate-500 dark:bg-slate-400'
                              }`}
                              style={{ width: `${Math.min(100, (metric.val / metric.max) * 100)}%` }}
                            />
                          </div>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">
                            {metric.type}
                          </p>
                        </div>
                      ))}
                    </div>

                    {story.relatedArticles && story.relatedArticles.length > 0 && (
                      <div className="space-y-2 border-t border-[#E2DFD7] pt-4 dark:border-white/10">
                        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                          Clustered Near-Duplicate / Corroborating Articles ({story.relatedArticles.length})
                        </p>
                        <ul className="space-y-1.5 text-xs">
                          {story.relatedArticles.map((rel) => {
                            const rHref = safeExternalHref(rel.url);
                            return (
                              <li key={rel.id} className="flex items-center justify-between gap-3">
                                <span className="truncate text-slate-700 dark:text-slate-300">
                                  <strong className="font-medium">{rel.sourceName}:</strong> {rel.title}
                                </span>
                                {rHref && (
                                  <a
                                    href={rHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="shrink-0 text-[#9A7424] hover:underline dark:text-[#C9A24D]"
                                  >
                                    Link
                                  </a>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
