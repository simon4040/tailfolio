"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Info, Search, SearchX, X } from "lucide-react";
import { AlertBellButton } from "@/components/alerts/alert-bell-button";
import { RefreshBar } from "@/components/radar/refresh-bar";
import { ChangePill, TOKEN_GRID, TokenLogo, WatchButton } from "@/components/tokens/token-card";
import { formatCompactOrDash, formatPct, formatTokenPrice } from "@/lib/format";
import { useCardNav } from "@/lib/use-card-nav";
import { prefetchTokenTerminal } from "@/lib/terminal-prefetch";
import type { RadarToken, StockToken } from "@/lib/types";
import { useWatchlist } from "@/lib/use-watchlist";

type SortKey = "mcap" | "change" | "volume";
const SORTS: { key: SortKey; label: string }[] = [
  { key: "mcap", label: "Market cap" },
  { key: "change", label: "24h %" },
  { key: "volume", label: "Volume" },
];

const toWatchToken = (s: StockToken): RadarToken => ({
  mint: s.mint,
  symbol: s.symbol,
  name: s.name,
  logo: s.logo,
  priceUsd: s.priceUsd,
  change24h: s.change24h,
  volume24h: s.volume24hUsd ?? 0,
  liquidityUsd: 0,
  marketCapUsd: s.marketCapUsd,
  createdAt: null,
  poolAddress: null,
});

export function StocksClient({ stocks, updatedAt }: { stocks: StockToken[]; updatedAt: number }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("mcap");
  const { has, toggle } = useWatchlist();

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q ? stocks.filter((s) => s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)) : stocks;
    const value = (s: StockToken) => (sort === "mcap" ? s.marketCapUsd : sort === "change" ? s.change24h : s.volume24hUsd);
    return [...filtered].sort((a, b) => (value(b) ?? -Infinity) - (value(a) ?? -Infinity));
  }, [stocks, query, sort]);

  const gainers = stocks.filter((s) => (s.change24h ?? 0) > 0).length;

  return (
    <div className="space-y-5">
      <RefreshBar updatedAt={updatedAt} />

      <div className="flex gap-3 rounded-2xl border border-border bg-surface/70 p-3.5 text-xs leading-relaxed text-muted backdrop-blur">
        <Info className="mt-0.5 size-4 shrink-0 text-accent" />
        <p className="text-pretty">
          Tokenized stocks track the price of a real share but are not the share itself, and availability depends on your region. Onchain prices can differ from market hours.
        </p>
      </div>

      <div className="space-y-3 rounded-3xl border border-border bg-surface/70 p-3 backdrop-blur sm:p-4">
        <label className="flex h-11 items-center gap-2 rounded-xl border border-border px-3 text-sm">
          <Search className="size-4 text-muted" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a ticker or company" className="w-full bg-transparent outline-none placeholder:text-muted" />
          {query && (
            <button onClick={() => setQuery("")} aria-label="Clear search" className="text-muted hover:text-fg">
              <X className="size-4" />
            </button>
          )}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <div className="-mx-1 flex gap-1 overflow-x-auto px-1 [scrollbar-width:none]">
            {SORTS.map((s) => (
              <button
                key={s.key}
                onClick={() => setSort(s.key)}
                aria-pressed={sort === s.key}
                className={`min-h-9 shrink-0 rounded-lg px-3 text-xs transition active:scale-95 ${sort === s.key ? "bg-border text-fg" : "text-muted hover:text-fg"}`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <p className="shrink-0 px-1 text-xs text-muted tabular-nums sm:px-0">
            {list.length} stocks · {gainers} up today
          </p>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border py-16 text-center">
          <SearchX className="mx-auto size-8 text-muted" />
          <p className="mt-4 font-medium">{stocks.length === 0 ? "No tokenized stocks available right now" : "No stocks match your search"}</p>
          <p className="mt-1 px-6 text-sm text-muted">{stocks.length === 0 ? "CoinGecko didn’t return Solana tokenized stocks. Try again in a moment." : "Try a different ticker or company name."}</p>
        </div>
      ) : (
        <div className={TOKEN_GRID}>
          {list.map((s, i) => (
            <StockCard key={s.mint} stock={s} index={i} watched={has(s.mint)} onWatch={() => toggle(toWatchToken(s))} />
          ))}
        </div>
      )}
    </div>
  );
}

function StockCard({ stock, index, watched, onWatch }: { stock: StockToken; index: number; watched: boolean; onWatch: () => void }) {
  const warm = () => prefetchTokenTerminal({ mint: stock.mint, poolAddress: null });
  const nav = useCardNav(`/token/${stock.id}`, warm);
  return (
    <motion.article
      {...nav}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.35, delay: Math.min(index, 12) * 0.035, ease: [0.22, 1, 0.36, 1] }}
      className="group relative cursor-pointer overflow-hidden rounded-3xl border border-border bg-surface/80 p-4 backdrop-blur transition-colors hover:border-fg/20"
    >
      <header className="flex items-center gap-3">
        <TokenLogo src={stock.logo} symbol={stock.symbol} />
        <div className="min-w-0 flex-1">
          <Link
            href={`/token/${stock.id}`}
            onPointerEnter={warm}
            onTouchStart={warm}
            onFocus={warm}
            className="block truncate font-medium leading-tight hover:underline"
          >
            {stock.symbol}
          </Link>
          <p className="truncate text-xs text-muted">{stock.name}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <AlertBellButton token={toWatchToken(stock)} />
          <WatchButton variant="radar" watched={watched} onClick={onWatch} symbol={stock.symbol} />
        </div>
      </header>

      <div className="mt-5 flex items-end justify-between gap-2">
        <p className="text-2xl font-semibold tracking-tight tabular-nums">{formatTokenPrice(stock.priceUsd)}</p>
        <ChangePill value={stock.change24h} />
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-x-3">
        <Stat label="7d" value={stock.change7d == null ? "N/A" : formatPct(stock.change7d)} tone={stock.change7d == null ? undefined : stock.change7d >= 0 ? "up" : "down"} />
        <Stat label="Mkt cap" value={formatCompactOrDash(stock.marketCapUsd)} />
        <Stat label="Volume" value={formatCompactOrDash(stock.volume24hUsd)} />
      </dl>
    </motion.article>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "up" | "down" }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] uppercase tracking-wider text-muted">{label}</dt>
      <dd className={`mt-0.5 truncate text-sm font-medium tabular-nums ${tone === "up" ? "text-emerald-400" : tone === "down" ? "text-rose-400" : ""}`}>{value}</dd>
    </div>
  );
}
