import React from 'react';
import { ExternalLink, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { formatExactTime, safeExternalHref, verificationLabel } from '../lib/format';
import type { NewsStory } from '../shared/types';

interface VerificationModalProps {
  story: NewsStory | null;
  verifying: boolean;
  error: string | null;
  onClose: () => void;
  onRunVerify: (story: NewsStory) => void;
  onOpenInStudio: (story: NewsStory) => void;
}

export function VerificationModal({
  story,
  verifying,
  error,
  onClose,
  onRunVerify,
  onOpenInStudio,
}: VerificationModalProps) {
  if (!story) return null;
  const v = verificationLabel(story.verificationStatus);
  const report = story.verificationReport;
  const origHref = safeExternalHref(story.url);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="verify-modal-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col border border-[#E2DFD7] bg-white text-[#0F172A] dark:border-white/10 dark:bg-[#111B2E] dark:text-[#F1F5F9]">
        <div className="flex items-start justify-between gap-4 border-b border-[#E2DFD7] px-6 py-4 dark:border-white/10">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{story.country}</span>
              <span aria-hidden="true">·</span>
              <span>{story.category}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${v.toneClass}`}>{v.text}</span>
            </div>
            <h2
              id="verify-modal-title"
              className="mt-1 font-serif text-xl font-semibold leading-snug"
            >
              {story.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            aria-label="Close verification panel"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DFD7] pb-4 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
            <div>
              Primary source: <span className="font-medium text-[#0F172A] dark:text-slate-200">{story.sourceName}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatExactTime(story.publishedAt)}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{story.sourceCount} clustered {story.sourceCount === 1 ? 'source' : 'sources'}</span>
            </div>
            {origHref && (
              <a
                href={origHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#9A7424] hover:underline dark:text-[#C9A24D]"
              >
                Original article
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>

          {error && (
            <div className="border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {verifying ? (
            <div className="py-10 text-center space-y-3">
              <RefreshCw className="mx-auto h-6 w-6 animate-spin text-[#9A7424] dark:text-[#C9A24D]" />
              <p className="text-sm font-medium">Cross-checking across independent web sources…</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Separating confirmed facts, developing reports, and unverified claims via server-side Gemini search grounding.
              </p>
            </div>
          ) : report ? (
            <div className="space-y-5">
              <div>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Editorial Assessment · Checked {formatExactTime(report.checkedAt)}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#0F172A] dark:text-slate-200">
                  {report.summary}
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-3 border-t border-[#E2DFD7] pt-5 dark:border-white/10">
                <div>
                  <h4 className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Confirmed Facts ({report.confirmedFacts.length})
                  </h4>
                  {report.confirmedFacts.length > 0 ? (
                    <ul className="mt-2 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {report.confirmedFacts.map((fact, idx) => (
                        <li key={idx}>• {fact}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      No independently corroborated facts yet.
                    </p>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-amber-700 dark:text-[#D9B768]">
                    Developing Reports ({report.developingReports.length})
                  </h4>
                  {report.developingReports.length > 0 ? (
                    <ul className="mt-2 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {report.developingReports.map((item, idx) => (
                        <li key={idx}>• {item}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">None flagged.</p>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                    Unverified Claims ({report.unverifiedClaims.length})
                  </h4>
                  {report.unverifiedClaims.length > 0 ? (
                    <ul className="mt-2 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {report.unverifiedClaims.map((claim, idx) => (
                        <li key={idx}>• {claim}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">None identified.</p>
                  )}
                </div>
              </div>

              {report.crossCheckedSources.length > 0 && (
                <div className="border-t border-[#E2DFD7] pt-4 dark:border-white/10">
                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Cross-Checked Source Links ({report.crossCheckedSources.length})
                  </h4>
                  <ul className="mt-2.5 divide-y divide-[#E2DFD7] dark:divide-white/10">
                    {report.crossCheckedSources.map((src, idx) => {
                      const href = safeExternalHref(src.url);
                      return (
                        <li key={idx} className="flex items-center justify-between gap-3 py-2 text-xs">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#0F172A] dark:text-slate-200">
                              {src.title}
                            </p>
                            {src.publisher && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {src.publisher}
                              </p>
                            )}
                          </div>
                          {href && (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="shrink-0 text-[#9A7424] hover:underline dark:text-[#C9A24D]"
                            >
                              Open
                            </a>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="py-6 space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                This story has not been cross-checked with Gemini search grounding yet. Run verification to compare against independent reliable publishers before drafting or publishing.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                BM NEWS never presents single-source or unverified claims as confirmed facts.
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2DFD7] px-6 py-4 dark:border-white/10">
          <button
            type="button"
            onClick={() => onRunVerify(story)}
            disabled={verifying}
            className="inline-flex items-center gap-2 border border-[#E2DFD7] px-4 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#9A7424] hover:text-[#9A7424] disabled:opacity-50 dark:border-white/15 dark:text-slate-200 dark:hover:border-[#C9A24D] dark:hover:text-[#C9A24D]"
          >
            <ShieldCheck className="h-4 w-4" />
            {report ? 'Re-verify Sources' : 'Run Cross-Source Verification'}
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenInStudio(story);
            }}
            className="bg-[#0B1220] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#162238] dark:bg-[#C9A24D] dark:text-[#0B1220] dark:hover:bg-[#D9B768]"
          >
            Draft in AI Post Studio
          </button>
        </div>
      </div>
    </div>
  );
}
