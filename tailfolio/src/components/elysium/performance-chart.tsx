"use client";

import { useId, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipProps } from "recharts";
import type { HistoryResponse } from "@/lib/elysium/chains";
import { formatPct, formatUsd } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { SourceBadge } from "./source-badge";

const RANGES = [
  { days: 1, label: "24H" },
  { days: 7, label: "7D" },
  { days: 30, label: "30D" },
] as const;

const fmtTime = (t: number, days: number) =>
  new Date(t).toLocaleString(undefined, days <= 1 ? { hour: "2-digit", minute: "2-digit" } : { month: "short", day: "numeric" });

function Tip({ active, payload, days }: TooltipProps<number, string> & { days: number }) {
  const p = payload?.[0]?.payload as { t: number; v: number } | undefined;
  if (!active || !p) return null;
  return (
    <div className="rounded-xl border border-border bg-surface/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <p className="text-muted">{new Date(p.t).toLocaleString(undefined, { month: "short", day: "numeric", ...(days <= 7 ? { hour: "2-digit", minute: "2-digit" } : {}) })}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums">{formatUsd(p.v)}</p>
    </div>
  );
}

/** Estimated value of today's holdings over time, priced with CoinGecko's historical prices. */
export function PerformanceChart({ address }: { address: `0x${string}` }) {
  const [days, setDays] = useState<1 | 7 | 30>(7);
  const gid = useId().replace(/:/g, "");
  const { data, error, fetching } = useApi<HistoryResponse>(`/api/elysium/history?address=${address}&days=${days}`, { refreshMs: 120_000 });
  const points = data?.points ?? [];
  const first = points[0]?.v;
  const last = points[points.length - 1]?.v;
  const change = first && last ? (last / first - 1) * 100 : null;
  const up = (change ?? 0) >= 0;
  const color = up ? "#34d399" : "#fb7185";

  return (
    <section className="rounded-3xl border border-border bg-surface/80 p-5 backdrop-blur sm:p-6" aria-label="Performance">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Performance</h2>
          <p className="mt-0.5 text-sm tabular-nums text-muted">
            {change != null ? <span className={up ? "text-emerald-400" : "text-rose-400"}>{formatPct(change)}</span> : "Estimated value"}
            {change != null && ` over ${RANGES.find((r) => r.days === days)?.label}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SourceBadge kind="coingecko" />
          <div className="inline-flex rounded-xl border border-border p-1" role="group" aria-label="Range">
            {RANGES.map((r) => (
              <button
                key={r.days}
                onClick={() => setDays(r.days)}
                aria-pressed={days === r.days}
                className={`min-h-9 min-w-12 rounded-lg px-3 text-xs transition active:scale-95 ${days === r.days ? "bg-fg font-medium text-bg" : "text-muted hover:text-fg"}`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 h-52 sm:h-64">
        {points.length > 1 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 6, right: 4, bottom: 0, left: 4 }}>
              <defs>
                <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.08} strokeDasharray="3 5" />
              <XAxis dataKey="t" type="number" domain={["dataMin", "dataMax"]} tickFormatter={(t: number) => fmtTime(t, days)} tick={{ fill: "currentColor", fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={48} className="text-muted" />
              <YAxis hide domain={["dataMin", "dataMax"]} />
              <Tooltip content={<Tip days={days} />} cursor={{ stroke: "currentColor", strokeOpacity: 0.2 }} />
              <Area type="monotone" dataKey="v" stroke={color} strokeWidth={2} fill={`url(#${gid})`} dot={false} activeDot={{ r: 4, fill: color, stroke: "none" }} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="grid h-full place-items-center rounded-2xl border border-dashed border-border text-sm text-muted">
            {fetching && !data ? "Loading price history…" : error ? "Price history is unavailable right now." : "No price history for these holdings yet."}
          </div>
        )}
      </div>
      <p className="mt-3 text-xs text-muted">
        Estimate: today&apos;s balances priced with past CoinGecko prices.
        {data && data.coverage > 0 ? ` Covers ${Math.round(data.coverage * 100)}% of your value.` : ""} Past balances are not known, so trades and transfers are not reflected.
      </p>
    </section>
  );
}
