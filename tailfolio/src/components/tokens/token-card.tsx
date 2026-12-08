"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Bell, ExternalLink, Star, X } from "lucide-react";
import { formatAge, formatCompactOrDash, formatTokenPrice } from "@/lib/format";
import { quickFlags } from "@/lib/risk";
import { AlertBellButton } from "@/components/alerts/alert-bell-button";
import { useCardNav } from "@/lib/use-card-nav";
import { prefetchTokenTerminal } from "@/lib/terminal-prefetch";
import type { RadarToken } from "@/lib/types";

export const TOKEN_GRID = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";

const SOL_LOGO = "/brand/solana.svg";

export function TokenLogo({ src: given, symbol, size = 44 }: { src: string | null; symbol: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  // SOL often has no logo in market data, so fall back to the bundled Solana mark instead of a letter.
  const src = given ?? (symbol.toUpperCase() === "SOL" ? SOL_LOGO : null);
  if (!src || failed) {
    return (
      <span
        style={{ width: size, height: size }}
        className="grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#9945ff] to-[#14f195] text-sm font-semibold text-black"
      >
        {symbol.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    <Image
      src={src}
      alt=""
      width={size}
      height={size}
      unoptimized
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className="shrink-0 rounded-full bg-border object-cover ring-1 ring-border"
    />
  );
}

interface TokenCardProps {
  token: RadarToken;
  /** Radar: toggles watch state. Watchlist: removes the token. */
  onAction: (token: RadarToken) => void;
  watched?: boolean;
  variant?: "radar" | "watchlist";
  /** Position in the list, used to stagger the entrance animation */
  index?: number;
  /** Softly highlights the card (e.g. a token that was just added) */
  highlight?: boolean;
}

export function TokenCard({ token, onAction, watched = false, variant = "radar", index = 0, highlight = false }: TokenCardProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (highlight) ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlight]);
  const warm = () => prefetchTokenTerminal(token);
  const nav = useCardNav(`/token/${token.mint}`, warm);
  const flags = quickFlags(token);
  const change = token.change24h;
  const up = (change ?? 0) >= 0;
  const heat = token.liquidityUsd > 0 ? token.volume24h / token.liquidityUsd : null;
  const href = token.poolAddress
    ? `https://www.geckoterminal.com/solana/pools/${token.poolAddress}`
    : `https://www.geckoterminal.com/solana/tokens/${token.mint}`;

  return (
    <motion.article
      ref={ref}
      {...nav}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.35, delay: Math.min(index, 12) * 0.035, ease: [0.22, 1, 0.36, 1] }}
      className={`group relative cursor-pointer overflow-hidden rounded-3xl border bg-surface/80 p-4 backdrop-blur transition-[colors,box-shadow] duration-500 hover:border-fg/20 ${
        highlight ? "border-amber-300/50 shadow-[0_0_0_4px_rgba(252,211,77,0.12)]" : "border-border"
      }`}
    >
      {/* Sentiment glow */}
      <div
        aria-hidden
        className={`pointer-events-none absolute -right-10 -top-16 size-44 rounded-full blur-3xl transition-opacity group-hover:opacity-100 ${
          change == null ? "bg-transparent" : up ? "bg-emerald-500/15 opacity-70" : "bg-rose-500/15 opacity-70"
        }`}
      />

      <header className="relative flex items-center gap-3">
        <TokenLogo src={token.logo} symbol={token.symbol} />
        <div className="min-w-0 flex-1">
          <a href={href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 font-medium leading-tight hover:underline">
            <span className="truncate">{token.symbol}</span>
            <ExternalLink className="size-3 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100 [@media(hover:none)]:opacity-100" />
          </a>
          <Link
            href={`/token/${token.mint}`}
            onPointerEnter={warm}
            onTouchStart={warm}
            onFocus={warm}
            className="-my-1 block truncate py-1 text-xs text-muted hover:text-fg hover:underline" title={`View ${token.symbol} details`}>
            {token.name}
          </Link>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <AlertBellButton token={token} />
          <WatchButton variant={variant} watched={watched} onClick={() => onAction(token)} symbol={token.symbol} />
        </div>
      </header>

      <div className="relative mt-5 flex items-end justify-between gap-2">
        <p className="text-2xl font-semibold tracking-tight tabular-nums">{formatTokenPrice(token.priceUsd)}</p>
        <ChangePill value={change} />
      </div>

      <dl className="relative mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
        <Stat label="Volume 24h" value={formatCompactOrDash(token.volume24h)} />
        <Stat label="Liquidity" value={formatCompactOrDash(token.liquidityUsd)} />
        <Stat label="Market cap" value={formatCompactOrDash(token.marketCapUsd)} />
        <Stat label="Age" value={formatAge(token.createdAt)} />
      </dl>

      {flags.length > 0 && (
        <ul className="relative mt-3.5 flex flex-wrap gap-1.5" aria-label="Warnings">
          {flags.map((f) => (
            <li key={f} className="inline-flex items-center gap-1 rounded-full bg-amber-300/10 px-2 py-0.5 text-[11px] font-medium text-amber-300">
              <AlertTriangle className="size-3" /> {f}
            </li>
          ))}
        </ul>
      )}

      {/* Volume / liquidity "heat": a quick read on unusual activity */}
      {heat != null && (
        <div className="relative mt-4">
          <div className="mb-1 flex justify-between text-[10px] uppercase tracking-wide text-muted">
            <span>Activity</span>
            <span className="tabular-nums">{heat.toFixed(1)}× vol / liq</span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-border">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${Math.min(heat / 5, 1) * 100}%` }}
              transition={{ duration: 0.8, delay: 0.2, ease: "easeOut" }}
              className="h-full rounded-full bg-gradient-to-r from-[#9945ff] to-[#14f195]"
            />
          </div>
        </div>
      )}
    </motion.article>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wider text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium tabular-nums">{value}</dd>
    </div>
  );
}

export function ChangePill({ value }: { value: number | null }) {
  if (value == null) return <span className="rounded-full bg-border px-2.5 py-1 text-xs text-muted">N/A</span>;
  const up = value >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-2.5 py-1 text-xs font-medium tabular-nums ${
        up ? "bg-emerald-500/12 text-emerald-400" : "bg-rose-500/12 text-rose-400"
      }`}
    >
      <Icon className="size-3.5" />
      {Math.abs(value) >= 1000 ? `${up ? "+" : "−"}${Math.round(Math.abs(value)).toLocaleString("en-US")}%` : `${up ? "+" : ""}${value.toFixed(2)}%`}
    </span>
  );
}

export function WatchButton({ variant, watched, onClick, symbol }: { variant: "radar" | "watchlist"; watched: boolean; onClick: () => void; symbol: string }) {
  const isRemove = variant === "watchlist";
  const label = isRemove ? "Remove" : watched ? "Watching" : "Watch";
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.92 }}
      aria-pressed={isRemove ? undefined : watched}
      aria-label={`${label} ${symbol}`}
      className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
        isRemove
          ? "border-border text-muted hover:border-rose-400/40 hover:text-rose-400"
          : watched
            ? "border-amber-300/30 bg-amber-300/10 text-amber-300"
            : "border-border text-fg hover:bg-border"
      }`}
    >
      <motion.span key={String(watched)} initial={{ scale: 0.4, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 500, damping: 18 }} className="flex">
        {isRemove ? <X className="size-3.5" /> : <Star className={`size-3.5 ${watched ? "fill-current" : ""}`} />}
      </motion.span>
      {label}
    </motion.button>
  );
}

export function TokenCardSkeleton({ delay = 0 }: { delay?: number }) {
  return (
    <div className="animate-pulse rounded-3xl border border-border bg-surface/80 p-4" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center gap-3">
        <div className="size-11 rounded-full bg-border" />
        <div className="flex-1 space-y-2">
          <div className="h-3 w-16 rounded bg-border" />
          <div className="h-2.5 w-24 rounded bg-border" />
        </div>
        <div className="h-8 w-20 rounded-full bg-border" />
      </div>
      <div className="mt-6 flex items-end justify-between">
        <div className="h-7 w-28 rounded bg-border" />
        <div className="h-6 w-16 rounded-full bg-border" />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-8 rounded bg-border" />
        ))}
      </div>
    </div>
  );
}
