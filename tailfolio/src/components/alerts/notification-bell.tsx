"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, BellOff, BellRing, Check } from "lucide-react";
import { alertMessage, timeAgo } from "@/lib/alert-text";
import { notificationsSupported, requestNotifications } from "@/lib/notify";
import { markAlertRead, markAllAlertsRead, useAlerts } from "@/lib/use-alerts";
import { TokenLogo } from "@/components/tokens/token-card";

/** Header bell: unread count plus a list of alerts that have fired, so nothing is missed when a toast disappears. */
export function NotificationBell() {
  const { alerts, unreadCount } = useAlerts();
  const [open, setOpen] = useState(false);
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("unsupported");
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (notificationsSupported()) setPerm(Notification.permission);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => rootRef.current && !rootRef.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const fired = alerts.filter((a) => a.triggeredAt).sort((a, b) => (b.triggeredAt ?? 0) - (a.triggeredAt ?? 0)).slice(0, 20);
  const active = alerts.filter((a) => !a.triggeredAt).length;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-expanded={open}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface/60 text-muted transition hover:text-fg active:scale-95"
      >
        {unreadCount > 0 ? <BellRing className="size-4 text-amber-300" /> : <Bell className="size-4" />}
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 grid min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold leading-[18px] text-white">{unreadCount > 9 ? "9+" : unreadCount}</span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Notifications"
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-x-3 top-[4.25rem] z-[60] overflow-hidden rounded-3xl border border-border bg-surface/95 shadow-2xl backdrop-blur-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[24rem]"
          >
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <h2 className="text-sm font-semibold">Notifications</h2>
              {unreadCount > 0 && (
                <button onClick={markAllAlertsRead} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs text-muted transition hover:text-fg">
                  <Check className="size-3.5" /> Mark all read
                </button>
              )}
            </div>

            {fired.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <span className="mx-auto grid size-12 place-items-center rounded-full border border-border bg-bg/40">
                  <Bell className="size-5 text-muted" />
                </span>
                <p className="mt-4 text-sm font-medium">No notifications yet</p>
                <p className="mt-1 text-pretty text-xs text-muted">Tap the bell on any token card to set a price or liquidity alert. When it fires, it shows up here.</p>
              </div>
            ) : (
              <ul className="max-h-[55vh] divide-y divide-border overflow-y-auto overscroll-contain">
                {fired.map((a) => {
                  const { title, body } = alertMessage(a, a.triggeredPrice ?? a.target);
                  return (
                    <li key={a.id}>
                      <Link
                        href={`/token/${a.mint}`}
                        onClick={() => {
                          markAlertRead(a.id);
                          setOpen(false);
                        }}
                        className="flex min-h-16 items-start gap-3 px-4 py-3 transition hover:bg-border/40"
                      >
                        <TokenLogo src={a.logo} symbol={a.symbol} size={36} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium leading-snug">{title}</span>
                          <span className="mt-0.5 block text-xs text-muted">
                            {body} · {timeAgo(a.triggeredAt ?? Date.now())}
                          </span>
                        </span>
                        {!a.readAt && <span aria-label="Unread" className="mt-1.5 size-2 shrink-0 rounded-full bg-amber-300" />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="space-y-2 border-t border-border px-4 py-3 text-xs text-muted">
              {perm === "default" && (
                <button onClick={() => void requestNotifications().then(setPerm)} className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-fg text-sm font-medium text-bg transition active:scale-[0.98]">
                  <BellRing className="size-4" /> Turn on device notifications
                </button>
              )}
              {perm === "denied" && (
                <p className="flex items-start gap-1.5">
                  <BellOff className="mt-0.5 size-3.5 shrink-0" /> Device notifications are blocked in your browser settings. Alerts still appear here.
                </p>
              )}
              <p className="flex items-center justify-between gap-3">
                <span>
                  {active} active {active === 1 ? "alert" : "alerts"} · checked every minute while Tailfolio is open
                </span>
                <Link href="/watchlist" onClick={() => setOpen(false)} className="shrink-0 font-medium text-fg hover:underline">
                  Manage
                </Link>
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
