"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Trash2 } from "lucide-react";
import { describeAlert, markAllElysiumRead, markElysiumRead, removeElysiumAlert, useElysiumAlerts } from "@/lib/elysium/alerts";
import { formatCompactUsd, formatTokenPrice } from "@/lib/format";

const ago = (ms: number) => {
  const m = Math.max(1, Math.round((Date.now() - ms) / 60_000));
  return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
};

/** Bell with an unread count. Lists fired alerts and the alerts still waiting. */
export function NotificationCenter() {
  const { alerts, unreadCount } = useElysiumAlerts();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const fired = alerts.filter((a) => a.triggeredAt).sort((a, b) => (b.triggeredAt ?? 0) - (a.triggeredAt ?? 0)).slice(0, 15);
  const waiting = alerts.filter((a) => !a.triggeredAt);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const fmt = (a: { condition: string }) => (a.condition === "liquidity_below" ? formatCompactUsd : formatTokenPrice);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-expanded={open}
        className="relative grid size-10 place-items-center rounded-xl border border-border bg-surface/60 text-muted transition hover:text-fg active:scale-95"
      >
        <Bell className="size-5" />
        {unreadCount > 0 && <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[11px] font-semibold text-white">{unreadCount}</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-3 shadow-2xl">
          <div className="flex items-center justify-between px-1">
            <p className="text-sm font-medium">Notifications</p>
            {unreadCount > 0 && <button onClick={markAllElysiumRead} className="min-h-9 rounded-lg px-2 text-xs text-muted hover:bg-border hover:text-fg">Mark all read</button>}
          </div>
          {fired.length === 0 ? (
            <p className="px-1 py-6 text-center text-sm text-muted">No alerts have fired yet. Tap the bell on a token to set one.</p>
          ) : (
            <ul className="mt-1 max-h-72 divide-y divide-border overflow-y-auto">
              {fired.map((a) => (
                <li key={a.id}>
                  <Link href="/elysium#radar" onClick={() => { markElysiumRead(a.id); setOpen(false); }} className="flex items-start gap-2 px-1 py-3 hover:bg-border/40">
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
            <div className="mt-2 border-t border-border pt-2">
              <p className="px-1 text-xs text-muted">Waiting ({waiting.length})</p>
              <ul className="mt-1 max-h-32 overflow-y-auto">
                {waiting.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 px-1 py-1.5 text-sm">
                    <span className="min-w-0 truncate">{describeAlert(a, fmt(a))}</span>
                    <button onClick={() => removeElysiumAlert(a.id)} aria-label="Remove alert" className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-border hover:text-fg"><Trash2 className="size-4" /></button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="mt-2 px-1 text-[11px] text-muted">Checked every minute while this page is open.</p>
        </div>
      )}
    </div>
  );
}
