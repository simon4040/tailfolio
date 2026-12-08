"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Info, Layers, Search, SearchX, X } from "lucide-react";
import { RefreshBar } from "@/components/radar/refresh-bar";
import { ChangePill, TOKEN_GRID, TokenLogo } from "@/components/tokens/token-card";
import { formatCompactOrDash, formatPct, formatTokenPrice } from "@/lib/format";
import type { PreIpoAsset } from "@/lib/types";
import { useCardNav } from "@/lib/use-card-nav";

type SortKey = "mcap" | "change" | "volume";
const SORTS: { key: SortKey; label: string }[] = [
  { key: "mcap", label: "Market cap" },
  { key: "change", label: "24h %" },
  { key: "volume", label: "Volume" },
];

export function PreIpoClient({ assets, updatedAt }: { assets: PreIpoAsset[]; updatedAt: number }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("mcap");

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q ? assets.filter((a) => a.name.toLowerCase().includes(q) || a.symbol.toLowerCase().includes(q) || a.issuers.some((i) => i.toLowerCase().includes(q))) : assets;
    const value = (a: PreIpoAsset) => (sort === "mcap" ? a.marketCapUsd : sort === "change" ? a.change24h : a.volume24hUsd);
    return [...filtered].sort((a, b) => (value(b) ?? -Infinity) - (value(a) ?? -Infinity));
  }, [assets, query, sort]);

  const tokenTotal = assets.reduce((s, a) => s + a.solanaTokenCount, 0);

  return (
    <div className="space-y-5">
      <RefreshBar updatedAt={updatedAt} />

      <div className="flex gap-3 rounded-2xl border border-border bg-surface/70 p-3.5 text-xs leading-relaxed text-muted backdrop-blur">
        <Info className="mt-0.5 size-4 shrink-0 text-accent" />
        <p className="text-pretty">
          Pre-IPO tokens give price exposure to private companies that are not publicly traded. They are not shares of the company, prices can be thin and volatile, and availability depends on your region. Each company is shown once, with every issuer’s token inside.
        </p>
      </div>

      <div className="space-y-3 rounded-3xl border border-border bg-surface/70 p-3 backdrop-blur sm:p-4">
        <label className="flex h-11 items-center gap-2 rounded-xl border border-border px-3 text-sm">
          <Search className="size-4 text-muted" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a company or issuer" className="w-full bg-transparent outline-none placeholder:text-muted" />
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
            {list.length} {list.length === 1 ? "company" : "companies"} · {tokenTotal} tokens on Solana
          </p>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border py-16 text-center">
          <SearchX className="mx-auto size-8 text-muted" />
          <p className="mt-4 font-medium">{assets.length === 0 ? "No pre-IPO tokens available right now" : "No companies match your search"}</p>
          <p className="mt-1 px-6 text-sm text-muted">{assets.length === 0 ? "CoinGecko didn’t return Solana pre-IPO tokens. Try again in a moment." : "Try a different company or issuer name."}</p>
        </div>
      ) : (
        <div className={TOKEN_GRID}>
          {list.map((a, i) => (
            <AssetCard key={a.id} asset={a} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}

function AssetCard({ asset, index }: { asset: PreIpoAsset; index: number }) {
  const href = `/asset/${asset.id}`;
  const nav = useCardNav(href);
  return (
    <motion.article
      {...nav}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.35, delay: Math.min(index, 12) * 0.035, ease: [0.22, 1, 0.36, 1] }}
      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-3xl border border-border bg-surface/80 p-4 backdrop-blur transition-colors hover:border-fg/20"
    >
      <header className="flex items-center gap-3">
        <TokenLogo src={asset.logo} symbol={asset.name} />
        <div className="min-w-0 flex-1">
          <Link href={href} className="block truncate font-medium leading-tight hover:underline">
            {asset.name}
          </Link>
          <p className="truncate text-xs text-muted">{asset.symbol} · Pre-IPO</p>
        </div>
      </header>

      <div className="mt-5 flex items-end justify-between gap-2">
        <p className="text-2xl font-semibold tracking-tight tabular-nums">{asset.priceUsd == null ? "N/A" : formatTokenPrice(asset.priceUsd)}</p>
        <ChangePill value={asset.change24h} />
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-x-3">
        <Stat label="7d" value={asset.change7d == null ? "N/A" : formatPct(asset.change7d)} tone={asset.change7d == null ? undefined : asset.change7d >= 0 ? "up" : "down"} />
        <Stat label="Mkt cap" value={formatCompactOrDash(asset.marketCapUsd)} />
        <Stat label="Volume" value={formatCompactOrDash(asset.volume24hUsd)} />
      </dl>

      <Link
        href={href}
        className="mt-4 flex min-h-11 items-center justify-between gap-2 rounded-xl border border-border px-3 text-sm transition hover:bg-border active:scale-[0.99]"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Layers className="size-4 shrink-0 text-accent" />
          <span className="truncate">
            {asset.solanaTokenCount} {asset.solanaTokenCount === 1 ? "token" : "tokens"} on Solana
            {asset.issuers.length > 0 && <span className="text-muted"> · {asset.issuers.length} {asset.issuers.length === 1 ? "issuer" : "issuers"}</span>}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-muted group-hover:text-fg">
          Compare <ArrowRight className="size-3.5" />
        </span>
      </Link>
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
