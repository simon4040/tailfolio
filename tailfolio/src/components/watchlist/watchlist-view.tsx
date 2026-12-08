"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, GitCompareArrows, Radar, RefreshCw, Star, Wallet } from "lucide-react";
import { consumeWatchHighlight, useWatchlist } from "@/lib/use-watchlist";
import type { RadarToken } from "@/lib/types";
import { AlertsPanel } from "@/components/alerts/alerts-panel";
import { TOKEN_GRID, TokenCard, TokenCardSkeleton } from "@/components/tokens/token-card";

const REFRESH_MS = 30_000;

export function WatchlistView() {
  const { items, ready, remove } = useWatchlist();
  const [live, setLive] = useState<Map<string, RadarToken>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);

  // Softly highlight the token that was just added (set by the Watch button, shown once).
  useEffect(() => {
    const mint = consumeWatchHighlight();
    if (mint) setHighlight(mint);
  }, []);
  useEffect(() => {
    if (!highlight) return;
    const id = setTimeout(() => setHighlight(null), 3500);
    return () => clearTimeout(id);
  }, [highlight]);
  const mintsKey = useMemo(() => items.map((i) => i.mint).join(","), [items]);

  const refresh = useCallback(
    async (signal?: AbortSignal) => {
      if (!mintsKey) return;
      try {
        const res = await fetch(`/api/tokens?mints=${mintsKey}`, { signal });
        const json = (await res.json()) as { tokens: RadarToken[] } | { error: string };
        if (!res.ok || "error" in json) throw new Error("error" in json ? json.error : "Request failed");
        setLive(new Map(json.tokens.map((t) => [t.mint, t])));
        setError(null);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError((e as Error).message);
      }
    },
    [mintsKey],
  );

  useEffect(() => {
    if (!mintsKey) return;
    const ctrl = new AbortController();
    void refresh(ctrl.signal);
    const id = setInterval(() => void refresh(ctrl.signal), REFRESH_MS);
    return () => {
      ctrl.abort();
      clearInterval(id);
    };
  }, [mintsKey, refresh]);

  // Saved snapshot renders instantly; live data overrides it once loaded.
  const tokens = useMemo(
    () =>
      items.map((item) => {
        const fresh = live.get(item.mint);
        return fresh ? { ...item, ...fresh, logo: fresh.logo ?? item.logo, change24h: fresh.change24h ?? item.change24h } : item;
      }),
    [items, live],
  );

  return (
    <div className="space-y-5">
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Watchlist</h1>
          <p className="mt-1 text-sm text-muted">{ready ? (items.length === 0 ? "Track tokens with live price, volume and liquidity." : `${items.length} saved ${items.length === 1 ? "token" : "tokens"} · live prices`) : "\u00A0"}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          {items.length >= 2 && (
            <Link
              href={`/compare?tokens=${items.slice(0, 4).map((i) => i.mint).join(",")}`}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm transition hover:bg-border active:scale-95"
            >
              <GitCompareArrows className="size-4" /> Compare
            </Link>
          )}
          <Link href="/radar" className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-3 text-sm transition hover:bg-border active:scale-95">
            <Radar className="size-4" /> Find more
          </Link>
        </div>
      </header>

      {error && items.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-300/20 bg-amber-300/5 px-4 py-3 text-sm">
          <span className="text-amber-200/90">Couldn’t refresh prices. Showing last saved data.</span>
          <button onClick={() => void refresh()} className="inline-flex items-center gap-1.5 text-xs font-medium hover:underline">
            <RefreshCw className="size-3.5" /> Retry
          </button>
        </div>
      )}

      {!ready ? (
        <div className={TOKEN_GRID} aria-busy>
          {Array.from({ length: 3 }, (_, i) => (
            <TokenCardSkeleton key={i} delay={i * 70} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyWatchlist />
      ) : (
        <div className={TOKEN_GRID}>
          {tokens.map((t, i) => (
            <TokenCard key={t.mint} token={t} index={i} variant="watchlist" highlight={highlight === t.mint} onAction={(tok) => remove(tok.mint)} />
          ))}
        </div>
      )}

      {ready && <AlertsPanel />}
    </div>
  );
}

function EmptyWatchlist() {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-md rounded-3xl border border-dashed border-border bg-surface/40 px-6 py-14 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl border border-border bg-surface">
        <Star className="size-6 text-amber-300" />
      </span>
      <p className="mt-5 text-lg font-medium">Your watchlist is empty</p>
      <p className="mt-2 text-pretty text-sm text-muted">Add tokens from Radar or Portfolio to follow their live price, volume and liquidity. You can also set price alerts on anything you watch.</p>
      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
        <Link href="/radar" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-fg px-5 text-sm font-medium text-bg transition active:scale-95">
          <Radar className="size-4" /> Browse the Radar <ArrowRight className="size-4" />
        </Link>
        <Link href="/" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-5 text-sm transition hover:bg-border active:scale-95">
          <Wallet className="size-4" /> From my portfolio
        </Link>
      </div>
      <p className="mt-5 text-xs text-muted">Tip: tap the star on any token card to save it.</p>
    </motion.div>
  );
}
