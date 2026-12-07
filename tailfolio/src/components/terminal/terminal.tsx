"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BarChart3, CandlestickChart, ChevronDown, LineChart, Maximize2, Minimize2, RefreshCw } from "lucide-react";
import { DataCredit } from "@/components/brand/data-credit";
import { CandleChart } from "@/components/terminal/candle-chart";
import { PoolStats } from "@/components/terminal/pool-stats";
import { HoldersPanel } from "@/components/terminal/holders-panel";
import { PoolsList } from "@/components/terminal/pools-list";
import { TradesTable } from "@/components/terminal/trades-table";
import { formatClock, formatCompactOrDash } from "@/lib/format";
import { TIMEFRAME_KEYS, type Candle, type PoolSummary, type Trade } from "@/lib/types";
import { prefetchApi, useApi } from "@/lib/use-api";
import { setTerminalPrefs, useTerminalPrefs } from "@/lib/use-terminal-prefs";

const btn =
  "inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition active:scale-95 sm:h-9";
const idle = "border-border text-muted hover:bg-border hover:text-fg";
const on = "border-transparent bg-fg text-bg";

/** Placeholder candles shown while the first chart load is in flight. */
function ChartSkeleton() {
  const bars = [38, 52, 44, 60, 48, 66, 58, 72, 54, 62, 78, 68, 84, 70, 76, 90, 80, 64, 70, 86, 74, 92, 82, 96];
  return (
    <div className="absolute inset-0 flex items-end gap-1.5 px-4 pb-8 pt-10" aria-busy aria-label="Loading chart">
      {bars.map((h, i) => (
        <div key={i} className="flex-1 animate-pulse rounded-sm bg-border/60" style={{ height: `${h}%`, animationDelay: `${(i % 8) * 90}ms` }} />
      ))}
    </div>
  );
}

function mergeCandles(a: Candle[], b: Candle[]): Candle[] {
  const byTime = new Map<number, Candle>();
  for (const c of a) byTime.set(c.t, c);
  for (const c of b) byTime.set(c.t, c); // newer response wins
  return [...byTime.values()].sort((x, y) => x.t - y.t);
}

interface Props {
  mint: string;
  /** Pool the server picked as the token's main pool (used until the pool list loads) */
  initialPool: string | null;
  /** Shown when the token has no tradable pool */
  fallback: ReactNode;
  /** Reports the latest candle close so the page header can show a live price */
  onPrice?: (price: number) => void;
}

export function TokenTerminal({ mint, initialPool, fallback, onPrice }: Props) {
  const prefs = useTerminalPrefs();
  const [full, setFull] = useState(false);
  const every = (ms: number) => (prefs.live ? ms : 0);

  // Pools (also feeds the activity panel and the selector)
  const poolsApi = useApi<{ pools: PoolSummary[] }>(`/api/terminal/pools?mint=${mint}`, { refreshMs: every(60_000) });
  const pools = poolsApi.data?.pools;
  const saved = prefs.pools[mint];
  const pool = (saved && (!pools || pools.some((p) => p.address === saved)) ? saved : null) ?? initialPool ?? pools?.[0]?.address ?? null;
  const summary = pools?.find((p) => p.address === pool);
  const warm = (p: string, tf: string) => prefetchApi(`/api/terminal/ohlcv?pool=${p}&mint=${mint}&tf=${tf}`);
  const selectPool = (address: string) => setTerminalPrefs({ pools: { ...prefs.pools, [mint]: address } });

  // Candles: latest page polled, older pages loaded on scroll
  const candlesUrl = pool ? `/api/terminal/ohlcv?pool=${pool}&mint=${mint}&tf=${prefs.tf}` : null;
  const candlesApi = useApi<{ candles: Candle[] }>(candlesUrl, { refreshMs: every(10_000) });
  const key = `${pool}:${prefs.tf}`;
  const [older, setOlder] = useState<{ key: string; candles: Candle[]; done: boolean }>({ key: "", candles: [], done: false });
  const latest = candlesApi.data?.candles;
  const merged = useMemo(() => (latest ? (older.key === key ? mergeCandles(older.candles, latest) : latest) : []), [latest, older, key]);

  // Keep showing the previous chart (dimmed) while a new timeframe or pool loads.
  const lastShown = useRef<{ key: string; candles: Candle[] } | null>(null);
  if (merged.length > 0) lastShown.current = { key, candles: merged };
  const chartCandles = lastShown.current?.candles ?? [];
  const chartKey = lastShown.current?.key ?? key;
  const switching = merged.length === 0 && chartCandles.length > 0 && !candlesApi.error;

  const oldestRef = useRef<number | null>(null);
  const olderRef = useRef(older);
  const busy = useRef(false);
  useEffect(() => {
    oldestRef.current = merged[0]?.t ?? null;
    olderRef.current = older;
  }, [merged, older]);

  const loadOlder = useCallback(async () => {
    const oldest = oldestRef.current;
    if (!candlesUrl || oldest == null || busy.current) return;
    if (olderRef.current.key === key && olderRef.current.done) return;
    busy.current = true;
    try {
      const res = await fetch(`${candlesUrl}&before=${oldest - 1}`);
      if (!res.ok) return;
      const { candles: more } = (await res.json()) as { candles: Candle[] };
      setOlder((prev) => ({
        key,
        candles: mergeCandles(prev.key === key ? prev.candles : [], more),
        done: more.length === 0 || more[0]!.t >= oldest,
      }));
    } catch {
      /* try again on the next scroll */
    } finally {
      busy.current = false;
    }
  }, [candlesUrl, key]);

  // Live price for the page header
  const lastClose = latest?.[latest.length - 1]?.c;
  useEffect(() => {
    if (lastClose != null) onPrice?.(lastClose);
  }, [lastClose, onPrice]);

  // Trades (only polled while that tab is open)
  const tradesApi = useApi<{ trades: Trade[] }>(prefs.tab === "trades" && pool ? `/api/terminal/trades?pool=${pool}&mint=${mint}` : null, {
    refreshMs: every(6000),
  });

  // Fullscreen: Esc exits, page scroll locked
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [full]);

  const refreshAll = () => {
    void candlesApi.refresh();
    void poolsApi.refresh();
    if (prefs.tab === "trades") void tradesApi.refresh();
  };
  const fetching = candlesApi.fetching || tradesApi.fetching || poolsApi.fetching;

  if (pools && pools.length === 0 && !pool) return <>{fallback}</>;

  return (
    <section
      className={
        full
          ? "fixed inset-0 z-50 flex flex-col gap-3 overflow-y-auto bg-bg p-3 sm:p-5"
          : "flex flex-col gap-3 rounded-3xl border border-border bg-surface/80 p-3 backdrop-blur sm:p-4"
      }
    >
      {/* Toolbar */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <select
              aria-label="Pool"
              value={pool ?? ""}
              onChange={(e) => selectPool(e.target.value)}
              className="h-11 w-full appearance-none truncate rounded-xl border border-border bg-bg/40 pl-3 pr-9 text-sm font-medium outline-none transition focus:border-fg/40 sm:h-10"
            >
              {!pools && pool && <option value={pool}>Loading pools…</option>}
              {pools?.map((p) => (
                <option key={p.address} value={p.address}>
                  {p.name}
                  {p.dex ? ` · ${p.dex}` : ""} · {formatCompactOrDash(p.liquidityUsd)} liq
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          </div>
          <button
            type="button"
            onClick={() => setFull((f) => !f)}
            aria-label={full ? "Exit fullscreen" : "Fullscreen"}
            className={`${btn} ${idle} h-11 w-11 sm:h-10 sm:w-10`}
          >
            {full ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto no-scrollbar" role="tablist" aria-label="Timeframe">
            {TIMEFRAME_KEYS.map((tf) => (
              <button
                key={tf}
                type="button"
                role="tab"
                aria-selected={prefs.tf === tf}
                onClick={() => setTerminalPrefs({ tf })}
                onPointerEnter={() => pool && warm(pool, tf)}
                onPointerDown={() => pool && warm(pool, tf)}
                className={`${btn} ${prefs.tf === tf ? on : idle}`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className={`relative overflow-hidden rounded-2xl border border-border bg-bg/30 ${full ? "h-[58dvh] min-h-72" : "h-80 sm:h-[26rem]"}`}>
        <div className={`h-full transition-opacity duration-200 ${switching ? "opacity-40" : "opacity-100"}`}>
          <CandleChart candles={chartCandles} type={prefs.chart} volume={prefs.volume} resetKey={chartKey} onNeedOlder={loadOlder} />
        </div>
        {chartCandles.length === 0 && (
          <div className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-muted">
            {candlesApi.error ? (
              <div className="flex flex-col items-center gap-3">
                <p>Couldn’t load the chart. {candlesApi.error}</p>
                <button type="button" onClick={() => void candlesApi.refresh()} className="inline-flex h-11 items-center gap-2 rounded-xl bg-fg px-4 font-medium text-bg active:scale-95">
                  <RefreshCw className="size-4" /> Retry
                </button>
              </div>
            ) : candlesApi.fetching || !candlesUrl ? (
              <ChartSkeleton />
            ) : (
              <p>No trading data for this timeframe yet. Try a larger one.</p>
            )}
          </div>
        )}
        {switching && <div className="absolute right-3 top-2 size-2 animate-ping rounded-full bg-emerald-400" aria-hidden />}
      </div>

      <DataCredit size="compact" className="-mt-1 px-1" />

      {/* Live controls */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          aria-pressed={prefs.live}
          onClick={() => setTerminalPrefs({ live: !prefs.live })}
          className={`${btn} px-3 ${prefs.live ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" : idle}`}
        >
          <span className={`size-2 rounded-full ${prefs.live ? "animate-pulse bg-emerald-400" : "bg-muted"}`} />
          {prefs.live ? "Live" : "Paused"}
        </button>
          <div className="flex shrink-0 items-center gap-1.5">
            <div className="flex rounded-lg border border-border p-0.5">
              <button
                type="button"
                aria-label="Candles"
                aria-pressed={prefs.chart === "candles"}
                onClick={() => setTerminalPrefs({ chart: "candles" })}
                className={`grid h-9 w-9 place-items-center rounded-md transition active:scale-90 sm:h-8 sm:w-8 ${prefs.chart === "candles" ? "bg-border text-fg" : "text-muted hover:text-fg"}`}
              >
                <CandlestickChart className="size-4" />
              </button>
              <button
                type="button"
                aria-label="Line"
                aria-pressed={prefs.chart === "line"}
                onClick={() => setTerminalPrefs({ chart: "line" })}
                className={`grid h-9 w-9 place-items-center rounded-md transition active:scale-90 sm:h-8 sm:w-8 ${prefs.chart === "line" ? "bg-border text-fg" : "text-muted hover:text-fg"}`}
              >
                <LineChart className="size-4" />
              </button>
            </div>
            <button
              type="button"
              aria-label="Toggle volume"
              aria-pressed={prefs.volume}
              onClick={() => setTerminalPrefs({ volume: !prefs.volume })}
              className={`${btn} w-10 ${prefs.volume ? "border-border bg-border text-fg" : idle}`}
            >
              <BarChart3 className="size-4" />
            </button>
          </div>
        <div className="flex items-center gap-3 text-xs text-muted">
          {candlesApi.updatedAt && <span className="hidden tabular-nums sm:inline">Updated {formatClock(candlesApi.updatedAt)}</span>}
          <button type="button" onClick={refreshAll} aria-label="Refresh now" className={`${btn} ${idle} w-10`}>
            <RefreshCw className={`size-4 ${fetching ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <PoolStats pool={summary} window={prefs.window} onWindow={(w) => setTerminalPrefs({ window: w })} />

      {/* Trades / Pools */}
      <div>
        <div className="grid grid-cols-3 rounded-xl border border-border p-1" role="tablist" aria-label="Market data">
          {(["trades", "pools", "holders"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={prefs.tab === tab}
              onClick={() => setTerminalPrefs({ tab })}
              className={`h-10 rounded-lg text-sm font-medium transition active:scale-[0.98] ${prefs.tab === tab ? "bg-fg text-bg" : "text-muted hover:text-fg"}`}
            >
              {tab === "trades" ? "Trades" : tab === "holders" ? "Holders" : `Pools${pools ? ` (${pools.length})` : ""}`}
            </button>
          ))}
        </div>
        <div className="mt-3">
          {prefs.tab === "trades" ? (
            <TradesTable
              trades={tradesApi.data?.trades}
              error={tradesApi.error}
              side={prefs.side}
              minUsd={prefs.minUsd}
              onSide={(side) => setTerminalPrefs({ side })}
              onMinUsd={(minUsd) => setTerminalPrefs({ minUsd })}
              onRetry={() => void tradesApi.refresh()}
            />
          ) : prefs.tab === "holders" ? (
            <HoldersPanel mint={mint} />
          ) : (
            <PoolsList pools={pools} selected={pool} onSelect={selectPool} onWarm={(address) => warm(address, prefs.tf)} />
          )}
        </div>
      </div>
    </section>
  );
}
