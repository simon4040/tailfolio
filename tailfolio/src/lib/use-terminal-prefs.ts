"use client";

import { useSyncExternalStore } from "react";
import { TIMEFRAME_KEYS, POOL_WINDOWS, type PoolWindow, type Timeframe } from "./types";

/** Terminal settings that survive reloads (stored in this browser only). */
export interface TerminalPrefs {
  tf: Timeframe;
  chart: "candles" | "line";
  volume: boolean;
  /** Poll for new candles and trades. Off = paused. */
  live: boolean;
  tab: "trades" | "pools" | "holders";
  side: "all" | "buy" | "sell";
  /** Minimum trade size in USD shown in the trades table */
  minUsd: number;
  window: PoolWindow;
  /** Last selected pool per token mint */
  pools: Record<string, string>;
}

const KEY = "tailfolio:terminal:v1";
export const DEFAULT_PREFS: TerminalPrefs = {
  tf: "15m",
  chart: "candles",
  volume: true,
  live: true,
  tab: "trades",
  side: "all",
  minUsd: 0,
  window: "h24",
  pools: {},
};

let cachedRaw: string | null | undefined;
let cachedValue: TerminalPrefs = DEFAULT_PREFS;
const listeners = new Set<() => void>();

function sanitize(input: Partial<TerminalPrefs>): TerminalPrefs {
  const d = DEFAULT_PREFS;
  return {
    tf: TIMEFRAME_KEYS.includes(input.tf as Timeframe) ? (input.tf as Timeframe) : d.tf,
    chart: input.chart === "line" ? "line" : "candles",
    volume: typeof input.volume === "boolean" ? input.volume : d.volume,
    live: typeof input.live === "boolean" ? input.live : d.live,
    tab: input.tab === "pools" || input.tab === "holders" ? input.tab : "trades",
    side: input.side === "buy" || input.side === "sell" ? input.side : "all",
    minUsd: typeof input.minUsd === "number" && input.minUsd >= 0 ? input.minUsd : 0,
    window: POOL_WINDOWS.includes(input.window as PoolWindow) ? (input.window as PoolWindow) : d.window,
    pools: input.pools && typeof input.pools === "object" ? input.pools : {},
  };
}

function read(): TerminalPrefs {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw === cachedRaw) return cachedValue;
    cachedRaw = raw;
    cachedValue = raw ? sanitize(JSON.parse(raw) as Partial<TerminalPrefs>) : DEFAULT_PREFS;
  } catch {
    cachedValue = DEFAULT_PREFS;
  }
  return cachedValue;
}

export const getTerminalPrefs = (): TerminalPrefs => (typeof window === "undefined" ? DEFAULT_PREFS : read());

/** Updates instantly in memory (every subscriber re-renders at once), then persists. */
export function setTerminalPrefs(patch: Partial<TerminalPrefs>) {
  const next = sanitize({ ...read(), ...patch });
  cachedValue = next;
  try {
    cachedRaw = JSON.stringify(next);
    window.localStorage.setItem(KEY, cachedRaw);
  } catch {
    /* storage unavailable: keep the in-memory value for this session */
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useTerminalPrefs(): TerminalPrefs {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_PREFS);
}
