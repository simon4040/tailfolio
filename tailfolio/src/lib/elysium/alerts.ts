"use client";

import { useCallback, useSyncExternalStore } from "react";
import { createLocalStore } from "@/lib/local-store";
import type { RadarNetwork } from "./chains";

/** Alerts for the Elysium side. Stored separately from the Solana alerts and checked while the Elysium page is open. */
export interface ElysiumAlert {
  id: string;
  network: RadarNetwork;
  address: string;
  symbol: string;
  name: string;
  logo: string | null;
  condition: "above" | "below" | "liquidity_below";
  target: number;
  createdAt: number;
  triggeredAt?: number;
  triggeredValue?: number;
  readAt?: number;
}

export interface AlertTarget {
  network: RadarNetwork;
  address: string;
  symbol: string;
  name: string;
  logo: string | null;
  priceUsd: number | null;
  liquidityUsd: number | null;
}

const MAX = 30;
const store = createLocalStore<ElysiumAlert>("tailfolio:elysium:alerts:v1");
let seq = 0;

export function addElysiumAlert(t: AlertTarget, condition: ElysiumAlert["condition"], target: number) {
  const alert: ElysiumAlert = {
    id: `e${Date.now()}-${seq++}`,
    network: t.network,
    address: t.address.toLowerCase(),
    symbol: t.symbol,
    name: t.name,
    logo: t.logo,
    condition,
    target,
    createdAt: Date.now(),
  };
  store.write([alert, ...store.read()].slice(0, MAX));
}

export const removeElysiumAlert = (id: string) => store.write(store.read().filter((a) => a.id !== id));

export const markElysiumTriggered = (id: string, value: number) =>
  store.write(store.read().map((a) => (a.id === id ? { ...a, triggeredAt: Date.now(), triggeredValue: value } : a)));

export const markElysiumRead = (id: string) =>
  store.write(store.read().map((a) => (a.id === id && a.triggeredAt && !a.readAt ? { ...a, readAt: Date.now() } : a)));

export const markAllElysiumRead = () => {
  const now = Date.now();
  store.write(store.read().map((a) => (a.triggeredAt && !a.readAt ? { ...a, readAt: now } : a)));
};

export function useElysiumAlerts() {
  const alerts = useSyncExternalStore(store.subscribe, store.read, store.getServerSnapshot);
  const activeCount = useCallback((address: string) => alerts.filter((a) => a.address === address.toLowerCase() && !a.triggeredAt).length, [alerts]);
  const unreadCount = alerts.filter((a) => a.triggeredAt && !a.readAt).length;
  return { alerts, activeCount, unreadCount };
}

export function describeAlert(a: Pick<ElysiumAlert, "symbol" | "condition" | "target">, fmt: (n: number) => string): string {
  if (a.condition === "liquidity_below") return `${a.symbol} liquidity falls below ${fmt(a.target)}`;
  return `${a.symbol} ${a.condition === "above" ? "rises above" : "falls below"} ${fmt(a.target)}`;
}
