import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RefreshCw } from 'lucide-react';
import { api } from '../lib/api';
import { formatRelativeTime } from '../lib/format';
import type { AnalyticsSummary, ThemeMode } from '../shared/types';

interface NewsAnalysisScreenProps {
  theme: ThemeMode;
}

export function NewsAnalysisScreen({ theme }: NewsAnalysisScreenProps) {
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAnalytics();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const isDark = theme === 'dark';
  const gridStroke = isDark ? 'rgba(255,255,255,0.08)' : '#E2DFD7';
  const axisTick = isDark ? '#94A3B8' : '#475569';
  const accentFill = isDark ? '#C9A24D' : '#0B1220';
  const secondaryFill = isDark ? '#64748B' : '#9A7424';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0D1628' : '#FFFFFF',
    borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#E2DFD7',
    color: isDark ? '#F1F5F9' : '#0F172A',
    fontSize: '12px',
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E2DFD7] pb-5 dark:border-white/10 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-[#9A7424] dark:text-[#C9A24D]">
            Measured From Stored Backend Records · No Simulated Traffic
          </p>
          <h2 className="mt-1 font-serif text-3xl font-semibold">News Analysis &amp; Source Comparison</h2>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-2 border border-[#E2DFD7] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:border-[#9A7424] dark:border-white/15 dark:bg-[#111B2E] dark:text-slate-200 dark:hover:border-[#C9A24D]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Charts
        </button>
      </div>

      {error && (
        <div className="border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="h-72 animate-pulse border border-[#E2DFD7] bg-white dark:border-white/10 dark:bg-[#111B2E]" />
          <div className="h-72 animate-pulse border border-[#E2DFD7] bg-white dark:border-white/10 dark:bg-[#111B2E]" />
        </div>
      ) : data ? (
        <>
          {/* 24-Hour Publication & Average Trend Timeline */}
          <section className="border border-[#E2DFD7] bg-white p-6 dark:border-white/10 dark:bg-[#111B2E]">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="font-serif text-lg font-semibold">24-Hour Story Discovery Volume (UTC)</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Unique clustered stories published per 2-hour window across active feeds.
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                {data.verificationCounts.map((vc) => (
                  <span key={vc.status} className="font-mono tabular-nums">
                    {vc.status}: {vc.count}
                  </span>
                ))}
              </div>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.hourlyTimeline} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="hour" tick={{ fill: axisTick, fontSize: 11 }} stroke={gridStroke} />
                  <YAxis tick={{ fill: axisTick, fontSize: 11 }} stroke={gridStroke} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Area
                    type="monotone"
                    dataKey="stories"
                    name="Stories"
                    stroke={accentFill}
                    fill={accentFill}
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Two-Column Breakdown: Priority Regions + Categories */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="border border-[#E2DFD7] bg-white p-6 dark:border-white/10 dark:bg-[#111B2E]">
              <h3 className="font-serif text-lg font-semibold">Coverage by Priority Region</h3>
              <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                Unique stories detected per region across all RSS and API providers.
              </p>
              <div className="h-72 w-full">
                {data.regionCounts.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.regionCounts}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 28, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                      <XAxis type="number" tick={{ fill: axisTick, fontSize: 11 }} stroke={gridStroke} allowDecimals={false} />
                      <YAxis
                        type="category"
                        dataKey="region"
                        width={96}
                        tick={{ fill: axisTick, fontSize: 11 }}
                        stroke={gridStroke}
                      />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar dataKey="stories" name="Stories" fill={accentFill} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="py-12 text-center text-xs text-slate-500">No regional data stored yet.</p>
                )}
              </div>
            </section>

            <section className="border border-[#E2DFD7] bg-white p-6 dark:border-white/10 dark:bg-[#111B2E]">
              <h3 className="font-serif text-lg font-semibold">Category Distribution</h3>
              <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                Stories classified across the 12 supported BM NEWS desks.
              </p>
              <div className="h-72 w-full">
                {data.categoryCounts.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.categoryCounts}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 28, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                      <XAxis type="number" tick={{ fill: axisTick, fontSize: 11 }} stroke={gridStroke} allowDecimals={false} />
                      <YAxis
                        type="category"
                        dataKey="category"
                        width={118}
                        tick={{ fill: axisTick, fontSize: 11 }}
                        stroke={gridStroke}
                      />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar dataKey="stories" name="Stories" fill={secondaryFill} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="py-12 text-center text-xs text-slate-500">No category data stored yet.</p>
                )}
              </div>
            </section>
          </div>

          {/* Source Comparison & Health Table */}
          <section className="border border-[#E2DFD7] bg-white dark:border-white/10 dark:bg-[#111B2E]">
            <div className="border-b border-[#E2DFD7] px-6 py-4 dark:border-white/10">
              <h3 className="font-serif text-lg font-semibold">Source Comparison &amp; Provider Health</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live fetch status, stored volume, and unique cluster contribution for each configured feed.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2DFD7] bg-[#F8F7F4] text-slate-600 dark:border-white/10 dark:bg-[#0D1628] dark:text-slate-300">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Publisher / Provider</th>
                    <th className="px-4 py-3 font-semibold">Region</th>
                    <th className="px-4 py-3 font-semibold">Type</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 text-right font-semibold">Last Batch</th>
                    <th className="px-4 py-3 text-right font-semibold">Stored</th>
                    <th className="px-4 py-3 text-right font-semibold">Last Sync</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DFD7] dark:divide-white/10">
                  {data.providerHealth.map((p) => (
                    <tr key={p.id} className="hover:bg-[#F8F7F4] dark:hover:bg-white/[0.02]">
                      <td className="px-5 py-3">
                        <p className="font-medium text-[#0F172A] dark:text-slate-100">{p.name}</p>
                        {p.lastError && (
                          <p className="mt-0.5 max-w-xs truncate text-[11px] text-rose-600 dark:text-rose-400" title={p.lastError}>
                            {p.lastError}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{p.country}</td>
                      <td className="px-4 py-3 font-mono uppercase text-[11px] text-slate-500 dark:text-slate-400">
                        {p.type}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={
                            p.lastStatus === 'ok'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : p.lastStatus === 'error'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {p.lastStatus === 'ok'
                            ? 'Healthy'
                            : p.lastStatus === 'unconfigured'
                              ? 'Key not set'
                              : p.lastStatus === 'error'
                                ? 'Fetch error'
                                : 'Idle'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {p.itemsFetchedLast}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {p.totalItemsStored}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {formatRelativeTime(p.lastFetchedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
