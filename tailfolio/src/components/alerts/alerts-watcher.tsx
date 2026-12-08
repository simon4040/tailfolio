"use client";

import { useEffect, useMemo, useRef } from "react";
import { alertMessage } from "@/lib/alert-text";
import { registerServiceWorker, showNotification } from "@/lib/notify";
import { toast } from "@/lib/toast";
import type { PriceAlert, RadarToken } from "@/lib/types";
import { markAlertTriggered, useAlerts } from "@/lib/use-alerts";

const POLL_MS = 60_000;

/**
 * Mounted once in the layout. While Tailfolio is open it checks active alerts every minute (and right when you come back
 * to the tab), then shows an in-app toast, a device notification if allowed, and adds it to the bell.
 */
export function AlertsWatcher() {
  const { alerts } = useAlerts();
  const alertsRef = useRef<PriceAlert[]>(alerts);

  useEffect(() => {
    alertsRef.current = alerts;
  }, [alerts]);

  // Register once so notifications work on phones and installed apps.
  useEffect(() => {
    void registerServiceWorker();
  }, []);

  const activeKey = useMemo(() => [...new Set(alerts.filter((a) => !a.triggeredAt).map((a) => a.mint))].join(","), [alerts]);

  useEffect(() => {
    if (!activeKey) return;
    let cancelled = false;
    let running = false;

    const check = async () => {
      if (running || document.visibilityState === "hidden") return;
      running = true;
      try {
        const res = await fetch(`/api/tokens?mints=${activeKey}`);
        if (!res.ok || cancelled) return;
        const { tokens } = (await res.json()) as { tokens: RadarToken[] };
        const byMint = new Map(tokens.map((t) => [t.mint, t]));
        for (const a of alertsRef.current) {
          if (a.triggeredAt) continue;
          const t = byMint.get(a.mint);
          if (!t) continue;
          const value = a.condition === "liquidity_below" ? t.liquidityUsd : t.priceUsd;
          if (!(value > 0)) continue;
          const hit = a.condition === "above" ? value >= a.target : value <= a.target;
          if (!hit) continue;
          markAlertTriggered(a.id, value);
          const { title, body } = alertMessage(a, value);
          toast(title, { action: { label: "View", href: `/token/${a.mint}` }, durationMs: 9000 });
          void showNotification(title, body, `/token/${a.mint}`);
        }
      } catch {
        /* transient network error: try again next tick */
      } finally {
        running = false;
      }
    };

    void check();
    const id = setInterval(() => void check(), POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [activeKey]);

  return null;
}
