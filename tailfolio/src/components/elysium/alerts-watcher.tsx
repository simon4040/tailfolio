"use client";

import { useEffect, useRef } from "react";
import type { QuotesResponse, RadarNetwork } from "@/lib/elysium/chains";
import { describeAlert, markElysiumTriggered, useElysiumAlerts } from "@/lib/elysium/alerts";
import { formatCompactUsd, formatTokenPrice } from "@/lib/format";
import { showNotification } from "@/lib/notify";
import { toast } from "@/lib/toast";

const CHECK_MS = 60_000;

/** Checks active Elysium alerts every minute while the page is open, and again when the tab comes back. */
export function ElysiumAlertsWatcher() {
  const { alerts } = useElysiumAlerts();
  const ref = useRef(alerts);
  ref.current = alerts;
  const checkNow = useRef<() => Promise<void>>(async () => {});
  // Re-check soon after the set of waiting alerts changes (including when they load from storage after hydration).
  const waitingKey = alerts.filter((a) => !a.triggeredAt).map((a) => a.id).join(",");
  useEffect(() => {
    if (!waitingKey) return;
    const id = setTimeout(() => void checkNow.current(), 400);
    return () => clearTimeout(id);
  }, [waitingKey]);

  useEffect(() => {
    let busy = false;
    const check = async () => {
      if (busy || document.visibilityState !== "visible") return;
      const active = ref.current.filter((a) => !a.triggeredAt);
      if (active.length === 0) return;
      busy = true;
      try {
        for (const network of [...new Set(active.map((a) => a.network))] as RadarNetwork[]) {
          const mine = active.filter((a) => a.network === network);
          const addresses = [...new Set(mine.map((a) => a.address))].join(",");
          const res = await fetch(`/api/elysium/quotes?network=${network}&addresses=${addresses}`);
          if (!res.ok) continue;
          const { quotes } = (await res.json()) as QuotesResponse;
          const byAddress = new Map(quotes.map((q) => [q.address.toLowerCase(), q]));
          for (const a of mine) {
            const q = byAddress.get(a.address);
            if (!q) continue;
            const value = a.condition === "liquidity_below" ? q.liquidityUsd : q.priceUsd;
            if (value == null) continue;
            const hit = a.condition === "above" ? value >= a.target : value <= a.target;
            if (!hit) continue;
            markElysiumTriggered(a.id, value);
            const fmt = a.condition === "liquidity_below" ? formatCompactUsd : formatTokenPrice;
            const title = describeAlert(a, fmt);
            toast(`${title}. Now ${fmt(value)}.`, { action: { label: "View", href: "/elysium#radar" } });
            void showNotification(`Tailfolio: ${a.symbol}`, `${title}. Now ${fmt(value)}.`, "/elysium#radar");
          }
        }
      } catch {
        /* try again next minute */
      } finally {
        busy = false;
      }
    };
    checkNow.current = check;
    void check();
    const id = setInterval(check, CHECK_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  return null;
}
