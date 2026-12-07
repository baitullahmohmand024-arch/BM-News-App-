import React, { useEffect, useState } from 'react';
import { ExternalLink, RefreshCw, RotateCcw } from 'lucide-react';
import { api } from '../lib/api';
import { formatExactTime, safeExternalHref } from '../lib/format';
import type { AuthState, PublishingRecord } from '../shared/types';

interface PublishingHistoryScreenProps {
  authState: AuthState;
  onRequireAuth: () => void;
}

export function PublishingHistoryScreen({
  authState,
  onRequireAuth,
}: PublishingHistoryScreenProps) {
  const [records, setRecords] = useState<PublishingRecord[]>([]);
  const [filter, setFilter] = useState<'all' | 'published' | 'failed' | 'blocked_by_rule'>('all');
  const [loading, setLoading] = useState(true);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    if (!authState.authenticated) {
      setRecords([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.getHistory(filter);
      setRecords(res.records);
    } catch {
      setRecords([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [authState.authenticated, filter]);

  const handleRetry = async (id: string) => {
    setRetryingId(id);
    setNotice(null);
    try {
      const { record, ok } = await api.retryPublish(id);
      setNotice(
        ok && record.status === 'published'
          ? `Retry published to ${record.pageName}.`
          : `Retry outcome (${record.status}): ${record.errorMessage || 'Check Meta connection.'}`,
      );
      await load();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Retry failed.');
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E2DFD7] pb-5 dark:border-white/10 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#9A7424] dark:text-[#C9A24D]">
            Immutable Audit Log · Actual API Outcomes Only
          </p>
          <h2 className="mt-1 font-serif text-3xl font-semibold">Publishing History</h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'published', label: 'Published' },
              { id: 'failed', label: 'Failed' },
              { id: 'blocked_by_rule', label: 'Blocked by Rule' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                filter === f.id
                  ? 'bg-[#0B1220] text-white dark:bg-[#C9A24D] dark:text-[#0B1220]'
                  : 'bg-[#F1EFEA] text-slate-700 dark:bg-[#111B2E] dark:text-slate-300'
              }`}
            >
              {f.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void load()}
            className="ml-1 inline-flex h-8 w-8 items-center justify-center border border-[#E2DFD7] bg-white text-slate-600 dark:border-white/15 dark:bg-[#111B2E] dark:text-slate-300"
            aria-label="Refresh publishing history"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {notice && (
        <div className="border border-[#E2DFD7] bg-white px-4 py-3 text-xs dark:border-white/15 dark:bg-[#111B2E]">
          {notice}
        </div>
      )}

      {!authState.authenticated ? (
        <div className="border border-[#E2DFD7] bg-white p-10 text-center dark:border-white/10 dark:bg-[#111B2E]">
          <p className="font-serif text-lg font-semibold">Editor sign-in required</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Publishing history is isolated per authenticated account for newsroom security.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-4 bg-[#0B1220] px-5 py-2.5 text-xs font-semibold text-white dark:bg-[#C9A24D] dark:text-[#0B1220]"
          >
            Sign In
          </button>
        </div>
      ) : loading ? (
        <div className="h-44 animate-pulse border border-[#E2DFD7] bg-white dark:border-white/10 dark:bg-[#111B2E]" />
      ) : records.length === 0 ? (
        <div className="border border-[#E2DFD7] bg-white p-10 text-center dark:border-white/10 dark:bg-[#111B2E]">
          <p className="font-serif text-lg font-semibold">No publishing attempts recorded yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
            BM NEWS never generates fake publishing records. Once you attempt to publish a post from AI Post Studio, its exact status, rule checks, timestamp, and any API errors will appear here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E2DFD7] border border-[#E2DFD7] bg-white dark:divide-white/10 dark:border-white/10 dark:bg-[#111B2E]">
          {records.map((r) => {
            const extHref = safeExternalHref(r.externalPostUrl);
            return (
              <div key={r.id} className="p-5 space-y-2.5">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span
                        className={`font-semibold ${
                          r.status === 'published'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : r.status === 'blocked_by_rule'
                              ? 'text-amber-700 dark:text-[#D9B768]'
                              : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {r.status === 'published'
                          ? 'Published'
                          : r.status === 'blocked_by_rule'
                            ? 'Blocked by Rule'
                            : 'Failed'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{r.platform === 'facebook' ? 'Facebook Page' : 'Instagram'}</span>
                      {r.pageName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{r.pageName}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{r.language.toUpperCase()}</span>
                      <span aria-hidden="true">·</span>
                      <span>{r.mode}</span>
                    </div>
                    <h3 className="mt-1 font-serif text-base font-semibold text-[#0B1220] dark:text-slate-100">
                      {r.storyTitle}
                    </h3>
                  </div>

                  <div className="flex shrink-0 items-center gap-3 text-xs">
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatExactTime(r.createdAt)}
                    </span>
                    {extHref && (
                      <a
                        href={extHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#9A7424] hover:underline dark:text-[#C9A24D]"
                      >
                        View Post
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {r.status !== 'published' && r.draftId && (
                      <button
                        type="button"
                        onClick={() => void handleRetry(r.id)}
                        disabled={retryingId === r.id}
                        className="inline-flex items-center gap-1 border border-[#E2DFD7] px-2.5 py-1 font-medium hover:border-[#9A7424] disabled:opacity-50 dark:border-white/15 dark:hover:border-[#C9A24D]"
                      >
                        <RotateCcw className="h-3 w-3" />
                        {retryingId === r.id ? 'Retrying…' : 'Retry'}
                      </button>
                    )}
                  </div>
                </div>

                {r.errorMessage && (
                  <p className="text-xs text-rose-700 dark:text-rose-300">
                    Reason: {r.errorMessage}
                  </p>
                )}

                {r.ruleChecks.length > 0 && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {r.ruleChecks.map((c, idx) => (
                      <span
                        key={idx}
                        className={c.passed ? '' : 'font-medium text-rose-600 dark:text-rose-400'}
                      >
                        {c.passed ? '✓' : '✕'} {c.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
