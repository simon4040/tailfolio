"use client";

import { useMemo } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, YAxis } from "recharts";
import { ExternalLink, RefreshCw, Users } from "lucide-react";
import { formatCompactOrDash, formatCompactNumber, shortAddress } from "@/lib/format";
import type { HoldersReport } from "@/lib/types";
import { useApi } from "@/lib/use-api";

/** Top holders and the holder-count trend for a token. Shows how concentrated ownership is. */
export function HoldersPanel({ mint }: { mint: string }) {
  const api = useApi<{ report: HoldersReport }>(`/api/terminal/holders?mint=${mint}`);
  const report = api.data?.report;

  const stats = useMemo(() => {
    if (!report) return null;
    const topPct = report.holders.reduce((s, h) => s + (h.pct ?? 0), 0);
    const first = report.trend[0]?.count;
    const last = report.trend.at(-1)?.count;
    const change = first && last ? ((last - first) / first) * 100 : null;
    return { topPct, count: last ?? null, change };
  }, [report]);

  if (!report && api.error) {
    return (
      <div className="rounded-2xl border border-border bg-surface/60 px-4 py-8 text-center text-sm text-muted">
        <p>{api.error}</p>
        <button onClick={() => void api.refresh()} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm text-fg transition hover:bg-border active:scale-95">
          <RefreshCw className="size-4" /> Try again
        </button>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="space-y-3" aria-busy aria-label="Loading holders">
        <div className="h-24 animate-pulse rounded-2xl bg-border/50" />
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="h-12 animate-pulse rounded-xl bg-border/40" />
        ))}
      </div>
    );
  }

  const maxPct = Math.max(1, ...report.holders.map((h) => h.pct ?? 0));
  const concentration = stats ? (stats.topPct >= 70 ? { label: "Very concentrated", cls: "text-rose-300" } : stats.topPct >= 50 ? { label: "Concentrated", cls: "text-amber-300" } : { label: "Well spread", cls: "text-emerald-300" }) : null;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-bg/40 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted">Top {report.holders.length} wallets hold</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">{stats ? `${stats.topPct.toFixed(1)}%` : "N/A"}</p>
          {concentration && <p className={`mt-1 text-sm ${concentration.cls}`}>{concentration.label}</p>}
          <p className="mt-2 text-xs leading-relaxed text-muted">This can include exchanges and liquidity pools, so a high number is not always a red flag.</p>
        </div>
        <div className="rounded-2xl border border-border bg-bg/40 p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">
            <Users className="size-3.5" /> Holders, last 30 days
          </p>
          <div className="mt-1 flex items-baseline gap-2">
            <p className="text-3xl font-semibold tabular-nums">{stats?.count != null ? formatCompactNumber(stats.count) : "N/A"}</p>
            {stats?.change != null && (
              <span className={`text-sm font-medium tabular-nums ${stats.change >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                {stats.change >= 0 ? "+" : ""}
                {stats.change.toFixed(1)}%
              </span>
            )}
          </div>
          {report.trend.length > 2 ? (
            <div className="mt-2 h-12" aria-hidden>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={report.trend} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id="holders-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#38bdf8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <YAxis hide domain={["dataMin", "dataMax"]} />
                  <Tooltip
                    cursor={{ stroke: "currentColor", strokeOpacity: 0.2 }}
                    content={({ active, payload }) =>
                      active && payload?.[0] ? (
                        <div className="rounded-lg border border-border bg-bg/95 px-2.5 py-1.5 text-xs tabular-nums shadow-lg">
                          {new Date((payload[0].payload as { t: number }).t * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" })}: {Number(payload[0].value).toLocaleString()} holders
                        </div>
                      ) : null
                    }
                  />
                  <Area type="monotone" dataKey="count" stroke="#38bdf8" strokeWidth={2} fill="url(#holders-fill)" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="mt-2 text-xs text-muted">Holder history is not available for this token.</p>
          )}
        </div>
      </div>

      {report.holders.length === 0 ? (
        <p className="rounded-2xl border border-border px-4 py-8 text-center text-sm text-muted">No holder list is available for this token.</p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border">
          {report.holders.map((h) => (
            <li key={h.address} className="flex min-h-14 items-center gap-3 px-3 py-2.5 text-sm sm:px-4">
              <span className="w-5 shrink-0 text-center text-xs text-muted tabular-nums">{h.rank}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-3">
                  <a
                    href={h.explorerUrl ?? `https://solscan.io/account/${h.address}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-w-0 items-center gap-1.5 font-medium hover:underline"
                    aria-label={`Open holder ${h.label ?? shortAddress(h.address)} on Solscan`}
                  >
                    <span className="truncate">{h.label ?? shortAddress(h.address)}</span>
                    <ExternalLink className="size-3 shrink-0 text-muted" />
                  </a>
                  <span className="shrink-0 font-medium tabular-nums">{h.pct == null ? "N/A" : `${h.pct.toFixed(2)}%`}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-border/70">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#9945ff] to-[#14f195]" style={{ width: `${Math.max(2, ((h.pct ?? 0) / maxPct) * 100)}%` }} />
                  </div>
                  <span className="w-16 shrink-0 text-right text-xs text-muted tabular-nums">{formatCompactOrDash(h.valueUsd)}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
