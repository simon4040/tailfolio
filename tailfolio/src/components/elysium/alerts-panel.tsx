"use client";

import Link from "next/link";
import { Bell, Trash2 } from "lucide-react";
import { describeAlert, markAllElysiumRead, markElysiumRead, removeElysiumAlert, useElysiumAlerts } from "@/lib/elysium/alerts";
import { formatCompactUsd, formatTokenPrice } from "@/lib/format";

const ago = (ms: number) => {
  const m = Math.max(1, Math.round((Date.now() - ms) / 60_000));
  return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
};

/** Full-page alerts list for the Alerts tab: what fired, and what is still waiting. */
export function AlertsPanel({ onOpenRadar }: { onOpenRadar: () => void }) {
  const { alerts, unreadCount } = useElysiumAlerts();
  const fired = alerts.filter((a) => a.triggeredAt).sort((a, b) => (b.triggeredAt ?? 0) - (a.triggeredAt ?? 0));
  const waiting = alerts.filter((a) => !a.triggeredAt);
  const fmt = (a: { condition: string }) => (a.condition === "liquidity_below" ? formatCompactUsd : formatTokenPrice);

  return (
    <section className="space-y-4" aria-label="Alerts">
      <div className="rounded-3xl border border-border bg-surface/80 p-5 backdrop-blur sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Alerts</h2>
            <p className="mt-1 text-sm text-muted">Price and liquidity alerts for Elysium and HyperEVM tokens. Checked every minute while this page is open.</p>
          </div>
          {unreadCount > 0 && (
            <button type="button" onClick={markAllElysiumRead} className="min-h-10 shrink-0 rounded-xl border border-border px-3 text-sm text-muted transition hover:text-fg active:scale-95">
              Mark all read
            </button>
          )}
        </div>

        {fired.length === 0 && waiting.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-border px-4 py-8 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl border border-border bg-surface"><Bell className="size-5 text-muted" /></span>
            <p className="mt-3 font-medium">No alerts yet</p>
            <p className="mx-auto mt-1 max-w-xs text-sm text-muted">Tap the bell on a token in the Radar or your portfolio to get notified about a price move or a liquidity drop.</p>
            <button type="button" onClick={onOpenRadar} className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-fg px-4 text-sm font-medium text-bg transition active:scale-95">Open the Radar</button>
          </div>
        ) : (
          <>
            {fired.length > 0 && (
              <ul className="mt-5 divide-y divide-border overflow-hidden rounded-2xl border border-border">
                {fired.slice(0, 30).map((a) => (
                  <li key={a.id}>
                    <Link href="/elysium#radar" onClick={() => markElysiumRead(a.id)} className="flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-white/[0.03]">
                      <span className={`mt-1.5 size-2 shrink-0 rounded-full ${a.readAt ? "bg-transparent" : "bg-rose-500"}`} aria-hidden />
                      <span className="min-w-0 text-sm">
                        <span className="block">{describeAlert(a, fmt(a))}</span>
                        <span className="text-xs text-muted">Now {a.triggeredValue != null ? fmt(a)(a.triggeredValue) : "N/A"} · {ago(a.triggeredAt ?? Date.now())}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {waiting.length > 0 && (
              <div className="mt-5">
                <h3 className="text-sm font-medium">Waiting ({waiting.length})</h3>
                <ul className="mt-2 divide-y divide-border overflow-hidden rounded-2xl border border-border">
                  {waiting.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      <span className="min-w-0 truncate">{describeAlert(a, fmt(a))}</span>
                      <button type="button" onClick={() => removeElysiumAlert(a.id)} aria-label="Remove alert" className="grid size-10 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-border hover:text-fg active:scale-95">
                        <Trash2 className="size-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
