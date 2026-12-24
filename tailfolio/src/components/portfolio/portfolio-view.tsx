"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { AnimatePresence, motion } from "framer-motion";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { ArrowDownRight, ArrowUpRight, ArrowRight, Coins, Eye, Landmark, Radar, RefreshCw, Search, ShieldCheck, Sparkles, Star, Zap } from "lucide-react";
import { WalletButton } from "@/components/wallet-button";
import Link from "next/link";
import { formatAmount, formatClock, formatPct, formatPrice, formatUsd, shortAddress } from "@/lib/format";
import type { Holding, PortfolioResponse, PreIpoAsset, RadarToken, StockToken, WalletPnl, WalletPnlToken } from "@/lib/types"; // RadarToken: watchlist snapshots
import { useApi } from "@/lib/use-api";
import { handleCardClick } from "@/lib/use-card-nav";
import { useWatchlist } from "@/lib/use-watchlist";
import { ShareDialog } from "@/components/share/share-dialog";
import { ShareCardButton } from "@/components/share/share-card-button";
import { MarketCarousel } from "@/components/home/market-carousel";
import { HealthCard } from "./health-card";
import { PnlCard } from "./pnl-card";
import { PerformanceChart } from "./performance-chart";
import { usePortfolio } from "./use-portfolio";

const COLORS = ["#9945ff", "#14f195", "#38bdf8", "#f472b6", "#fbbf24", "#a3e635"];
const OTHER = "#52525b";

const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function PortfolioView() {
  const { publicKey } = useWallet();
  const [preview, setPreview] = useState<string | null>(null);
  const address = publicKey?.toBase58() ?? preview;
  const { data, error, loading, retry } = usePortfolio(address);
  // Tokenized stocks are identified by mint. This loads in the background and only adds labels,
  // so the portfolio never waits for it.
  const stocksApi = useApi<{ stocks: StockToken[] }>(address ? "/api/stocks" : null);
  // Profit and loss is optional: if CoinGecko has none for this wallet (or the plan lacks it), the card simply stays hidden.
  const pnlApi = useApi<{ pnl: WalletPnl }>(address && data ? `/api/portfolio/pnl?address=${address}` : null);
  const pnl = pnlApi.data?.pnl ?? null;
  const pnlByMint = useMemo(() => new Map((pnl?.tokens ?? []).map((t) => [t.mint, t])), [pnl]);
  const preIpoApi = useApi<{ assets: PreIpoAsset[] }>(address ? "/api/preipo" : null);
  const preIpoMints = useMemo(() => new Set((preIpoApi.data?.assets ?? []).flatMap((a) => a.mints)), [preIpoApi.data]);
  // "Real-world assets" = tokenized stocks, ETFs and pre-IPO tokens.
  const stockMints = useMemo(() => new Set([...(stocksApi.data?.stocks ?? []).map((s) => s.mint), ...preIpoMints]), [stocksApi.data, preIpoMints]);

  if (!address) return <ConnectHero onPreview={setPreview} />;

  let body: ReactNode;
  if (error && !data) body = <ErrorState message={error} onRetry={retry} />;
  else if (loading || !data) body = <PortfolioSkeleton />;
  else if (data.holdings.length === 0) body = <EmptyWallet />;
  else
    body = (
      <>
        <Summary data={data} stockMints={stockMints} />
        {pnl && <PnlCard pnl={pnl} />}
        <HealthCard holdings={data.holdings} totalUsd={data.totalUsd} change24hPct={data.change24hPct} change24hUsd={data.change24hUsd} stockMints={stockMints} />
        <HoldingsList holdings={data.holdings} total={data.totalUsd} stockMints={stockMints} preIpoMints={preIpoMints} pnlByMint={pnlByMint} />
      </>
    );

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="space-y-6">
      {!publicKey && preview && <PreviewBanner address={preview} onExit={() => setPreview(null)} />}
      {body}
    </motion.div>
  );
}

function PreviewBanner({ address, onExit }: { address: string; onExit: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface/70 px-4 py-3 text-sm backdrop-blur">
      <span className="flex min-w-0 items-center gap-2">
        <Eye className="size-4 shrink-0 text-accent" />
        <span className="truncate">
          Previewing <span className="font-medium tabular-nums">{shortAddress(address)}</span> (read-only)
        </span>
      </span>
      <button onClick={onExit} className="inline-flex min-h-10 items-center rounded-lg border border-border px-3 text-xs font-medium transition hover:bg-border active:scale-95">
        Exit preview
      </button>
    </div>
  );
}

function Change({ pct, className = "" }: { pct: number | null; className?: string }) {
  if (pct == null) return <span className={`text-muted ${className}`}>N/A</span>;
  const up = pct >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-0.5 tabular-nums ${up ? "text-emerald-400" : "text-rose-400"} ${className}`}>
      <Icon className="size-3.5" />
      {formatPct(pct)}
    </span>
  );
}

function Summary({ data, stockMints }: { data: PortfolioResponse; stockMints: Set<string> }) {
  const [shareOpen, setShareOpen] = useState(false);
  const stockUsd = useMemo(() => data.holdings.filter((h) => stockMints.has(h.mint)).reduce((sum, h) => sum + h.valueUsd, 0), [data.holdings, stockMints]);
  const stockPct = data.totalUsd > 0 ? (stockUsd / data.totalUsd) * 100 : 0;
  const slices = useMemo(() => {
    const top = data.holdings.slice(0, 5).map((h, i) => ({ name: h.symbol, value: h.valueUsd, color: COLORS[i] ?? OTHER }));
    const rest = data.holdings.slice(5).reduce((s, h) => s + h.valueUsd, 0);
    return rest > 0 ? [...top, { name: "Other", value: rest, color: OTHER }] : top;
  }, [data.holdings]);

  return (
    <section className="grid gap-4 md:grid-cols-[1fr_320px]">
      <div className="flex flex-col justify-between rounded-3xl border border-border bg-surface/80 p-5 backdrop-blur sm:p-6">
        <div>
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted">Total balance</p>
            <ShareCardButton onClick={() => setShareOpen(true)} />
          </div>
          <p className="mt-2 text-5xl font-semibold tracking-tight tabular-nums">{formatUsd(data.totalUsd)}</p>
          <div className="mt-3 flex items-center gap-2 text-sm">
            <Change pct={data.change24hPct} />
            <span className="text-muted tabular-nums">
              {data.change24hUsd >= 0 ? "+" : "−"}
              {formatUsd(Math.abs(data.change24hUsd))} today
            </span>
          </div>
          {stockUsd > 0 && (
            <p className="mt-3 inline-flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted tabular-nums">
              <span className="inline-flex items-center gap-1.5"><Coins className="size-3.5" /> Crypto {formatUsd(data.totalUsd - stockUsd)} ({(100 - stockPct).toFixed(0)}%)</span>
              <span className="inline-flex items-center gap-1.5 text-sky-300"><Landmark className="size-3.5" /> Real-world {formatUsd(stockUsd)} ({stockPct.toFixed(0)}%)</span>
            </p>
          )}
        </div>
        <div className="mt-6">
          <PerformanceChart address={data.address} />
        </div>
        <p className="mt-4 text-xs text-muted tabular-nums">Updated {formatClock(data.updatedAt)} · refreshes every 30s while this tab is open</p>
      </div>

      <div className="relative flex flex-col justify-center rounded-3xl border border-border bg-surface/80 p-4 backdrop-blur">
        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={slices} dataKey="value" innerRadius="68%" outerRadius="100%" paddingAngle={2} stroke="none" cornerRadius={6}>
                {slices.map((s, i) => (
                  <Cell key={`${s.name}-${i}`} fill={s.color} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        </div>
        <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
          {slices.map((s, i) => (
            <li key={`${s.name}-${i}`} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 truncate">
                <span className="size-2 rounded-full" style={{ background: s.color }} />
                {s.name}
              </span>
              <span className="text-muted tabular-nums">{((s.value / data.totalUsd) * 100).toFixed(1)}%</span>
            </li>
          ))}
        </ul>
      </div>

      <ShareDialog open={shareOpen} onClose={() => setShareOpen(false)} data={data} />
    </section>
  );
}

type SortKey = "value" | "change";

type Segment = "all" | "crypto" | "stocks";

function HoldingsList({ holdings, total, stockMints, preIpoMints, pnlByMint }: { holdings: Holding[]; total: number; stockMints: Set<string>; preIpoMints: Set<string>; pnlByMint: Map<string, WalletPnlToken> }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [segment, setSegment] = useState<Segment>("all");
  const [sort, setSort] = useState<SortKey>("value");
  const { has, toggle } = useWatchlist();

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const inSegment = holdings.filter((h) => segment === "all" || (segment === "stocks") === stockMints.has(h.mint));
    const filtered = q ? inSegment.filter((h) => h.symbol.toLowerCase().includes(q) || h.name.toLowerCase().includes(q)) : inSegment;
    return [...filtered].sort((a, b) => (sort === "value" ? b.valueUsd - a.valueUsd : (b.change24h ?? -Infinity) - (a.change24h ?? -Infinity)));
  }, [holdings, query, sort, segment, stockMints]);

  const stockCount = holdings.filter((h) => stockMints.has(h.mint)).length;
  // The filter only appears when the wallet actually holds tokenized stocks.
  const segments: { id: Segment; label: string; count: number }[] = [
    { id: "all", label: "All", count: holdings.length },
    { id: "crypto", label: "Crypto", count: holdings.length - stockCount },
    { id: "stocks", label: "Real-world", count: stockCount },
  ];

  return (
    <section className="rounded-3xl border border-border bg-surface/80 backdrop-blur">
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        {stockCount > 0 ? (
          <div role="tablist" aria-label="Asset type" className="inline-flex self-start rounded-xl border border-border p-0.5 text-sm">
            {segments.map((sg) => (
              <button
                key={sg.id}
                role="tab"
                aria-selected={segment === sg.id}
                onClick={() => setSegment(sg.id)}
                className={`min-h-9 rounded-[10px] px-3 font-medium transition active:scale-95 ${segment === sg.id ? "bg-fg text-bg" : "text-muted hover:text-fg"}`}
              >
                {sg.label} <span className={segment === sg.id ? "opacity-70" : "opacity-60"}>{sg.count}</span>
              </button>
            ))}
          </div>
        ) : (
          <h2 className="font-medium">Assets <span className="ml-1 text-muted">{holdings.length}</span></h2>
        )}
        <div className="flex gap-2">
          <label className="flex h-9 flex-1 items-center gap-2 rounded-xl border border-border px-3 text-sm sm:w-56">
            <Search className="size-4 text-muted" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search tokens" className="w-full bg-transparent outline-none placeholder:text-muted" />
          </label>
          <div className="flex rounded-xl border border-border p-0.5 text-xs">
            {(["value", "change"] as const).map((k) => (
              <button key={k} onClick={() => setSort(k)} className={`rounded-[10px] px-3 capitalize transition-colors ${sort === k ? "bg-border text-fg" : "text-muted"}`}>
                {k === "value" ? "Value" : "24h"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <ul className="divide-y divide-border">
        <AnimatePresence initial={false}>
          {rows.map((h) => (
            <motion.li key={h.mint} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={(e) => handleCardClick(e, router, `/token/${h.mint}`)} onPointerEnter={() => router.prefetch(`/token/${h.mint}`)} className="flex cursor-pointer items-center gap-3 px-4 py-3.5 transition-colors hover:bg-border/30">
              <TokenIcon holding={h} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 font-medium">
                  <span className="truncate">{h.symbol}</span>
                  {stockMints.has(h.mint) && <span className="shrink-0 rounded-md bg-sky-400/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-300">{preIpoMints.has(h.mint) ? "Pre-IPO" : "Stock"}</span>}
                </p>
                <p className="truncate text-xs text-muted tabular-nums">
                  {formatAmount(h.amount)} · {formatPrice(h.priceUsd)}
                </p>
                <AvgBuy holding={h} stat={pnlByMint.get(h.mint)} />
              </div>
              <div className="text-right">
                <p className="font-medium tabular-nums">{formatUsd(h.valueUsd)}</p>
                <Change pct={h.change24h} className="text-xs" />
              </div>
              <span className="hidden w-12 text-right text-xs text-muted tabular-nums sm:block">{((h.valueUsd / total) * 100).toFixed(1)}%</span>
              <button
                onClick={() => toggle(toWatchToken(h))}
                aria-label={has(h.mint) ? `Remove ${h.symbol} from watchlist` : `Add ${h.symbol} to watchlist`}
                aria-pressed={has(h.mint)}
                className={`grid size-8 shrink-0 place-items-center rounded-full transition-colors ${has(h.mint) ? "text-amber-300" : "text-muted hover:bg-border hover:text-fg"}`}
              >
                <Star className={`size-4 ${has(h.mint) ? "fill-current" : ""}`} />
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
        {rows.length === 0 && (
          <li className="px-4 py-10 text-center text-sm text-muted">
            {query ? `No tokens match “${query}”` : segment === "stocks" ? "No tokenized stocks or pre-IPO tokens in this wallet." : "Nothing to show here."}
          </li>
        )}
      </ul>
      {stockCount === 0 && (
        <Link href="/radar?feed=stocks" className="flex min-h-12 items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm text-muted transition hover:text-fg">
          <span className="inline-flex items-center gap-2"><Landmark className="size-4" /> Tokenized stocks and pre-IPO tokens held here show up automatically. Browse stocks.</span>
          <ArrowRight className="size-4 shrink-0" />
        </Link>
      )}
    </section>
  );
}

function TokenIcon({ holding }: { holding: Holding }) {
  if (holding.logo) {
    return <Image src={holding.logo} alt="" width={36} height={36} className="size-9 rounded-full bg-border" unoptimized />;
  }
  return (
    <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-[#9945ff] to-[#14f195] text-xs font-semibold text-black">
      {holding.symbol.slice(0, 1)}
    </span>
  );
}

const EVM_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

function ConnectHero({ onPreview }: { onPreview: (address: string) => void }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [invalid, setInvalid] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = value.trim();
    if (ADDRESS_RE.test(v)) onPreview(v);
    // A 0x address is an EVM wallet, so it opens in the Elysium portfolio instead.
    else if (EVM_ADDRESS_RE.test(v)) router.push(`/elysium?preview=${v}#portfolio`);
    else setInvalid(true);
  };

  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto flex max-w-4xl flex-col items-center py-12 text-center md:py-20">
      <span className="mb-6 grid size-14 place-items-center rounded-2xl border border-border bg-surface">
        <Sparkles className="size-6 text-accent" />
      </span>
      <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight md:text-6xl">
        Every token you hold.
        <br />
        <span className="bg-gradient-to-r from-[#a45cff] via-[#5f8bff] to-[#14f195] bg-clip-text text-transparent">Every token worth finding.</span>
      </h1>
      <p className="mt-5 w-full max-w-none text-pretty text-muted sm:max-w-md">
        Connect a wallet to track your Solana portfolio, from SOL to tokenized stocks, and discover what’s moving beyond the top 100. Priced live by CoinGecko.
      </p>

      <div className="mt-8 flex w-full max-w-sm flex-col items-stretch gap-3 sm:max-w-none sm:flex-row sm:items-center sm:justify-center">
        <div className="hero-wallet flex justify-center">
          <WalletButton />
        </div>
        <Link href="/radar" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-border px-5 text-[15px] font-medium transition hover:bg-border active:scale-95">
          <Radar className="size-4" /> Explore the Radar
        </Link>
      </div>
      <p className="mt-4 text-sm text-muted">
        Using an EVM wallet on Hyperliquid or Elysium?{" "}
        <Link href="/elysium" className="inline-flex items-center gap-1 font-medium text-fg underline underline-offset-4 transition hover:text-accent">
          Open Tailfolio on Elysium <ArrowRight className="size-3.5" />
        </Link>
      </p>

      <div className="mt-10 w-full max-w-md">
        <p className="mb-3 text-xs font-medium uppercase tracking-[0.18em] text-muted">Explore the markets</p>
        <MarketCarousel />
      </div>

      <form onSubmit={submit} className="mt-6 w-full max-w-md">
        <p className="mb-2 text-xs text-muted">No wallet handy? Preview any Solana or Elysium address.</p>
        <div className={`flex h-12 items-center gap-2 rounded-xl border bg-surface/60 pl-4 pr-1.5 transition-colors focus-within:border-fg/30 ${invalid ? "border-rose-400/50" : "border-border"}`}>
          <input
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setInvalid(false);
            }}
            placeholder="Paste a Solana or 0x address"
            aria-label="Wallet address to preview"
            aria-invalid={invalid}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
          />
          <button type="submit" disabled={!value.trim()} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-fg px-3.5 text-sm font-medium text-bg transition active:scale-95 disabled:opacity-30">
            Preview <ArrowRight className="size-3.5" />
          </button>
        </div>
        {invalid && <p className="mt-2 text-left text-xs text-rose-300">That doesn’t look like a Solana or EVM (0x) address. Check it and try again.</p>}
      </form>

      <ul className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted">
        <li className="inline-flex items-center gap-1.5"><ShieldCheck className="size-3.5" /> Read-only, no signatures</li>
        <li className="inline-flex items-center gap-1.5"><Zap className="size-3.5" /> Live CoinGecko prices</li>
        <li className="inline-flex items-center gap-1.5"><Star className="size-3.5" /> Tokenized stocks included</li>
      </ul>
    </motion.section>
  );
}

function PortfolioSkeleton() {
  return (
    <div className="space-y-6" aria-busy>
      <div className="grid gap-4 md:grid-cols-[1fr_320px]">
        <div className="h-52 animate-pulse rounded-3xl bg-surface" />
        <div className="h-52 animate-pulse rounded-3xl bg-surface" />
      </div>
      <div className="space-y-px overflow-hidden rounded-3xl bg-surface">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="h-[68px] animate-pulse border-b border-border bg-surface" style={{ animationDelay: `${i * 80}ms` }} />
        ))}
      </div>
    </div>
  );
}

function EmptyWallet() {
  return (
    <div className="mx-auto max-w-md rounded-3xl border border-dashed border-border py-16 text-center">
      <p className="text-lg font-medium">Nothing here yet</p>
      <p className="mt-2 px-6 text-sm text-muted">This wallet doesn’t hold any priced tokens. Explore the Radar to find your first long-tail pick.</p>
      <Link href="/radar" className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-fg px-5 text-sm font-medium text-bg transition active:scale-95">
        <Radar className="size-4" /> Open Radar
      </Link>
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="mx-auto max-w-md rounded-3xl border border-border bg-surface py-14 text-center">
      <p className="font-medium">Couldn’t load your portfolio</p>
      <p className="mt-2 text-sm text-muted">{message}</p>
      <button onClick={onRetry} className="mx-auto mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-fg px-4 text-sm font-medium text-bg">
        <RefreshCw className="size-4" /> Try again
      </button>
    </div>
  );
}

/** Minimal snapshot for the watchlist; live data (volume, liquidity, age…) fills in on refresh. */
function toWatchToken(h: Holding): RadarToken {
  return {
    mint: h.mint,
    symbol: h.symbol,
    name: h.name,
    logo: h.logo,
    priceUsd: h.priceUsd,
    change24h: h.change24h,
    volume24h: 0,
    liquidityUsd: 0,
    marketCapUsd: null,
    createdAt: null,
    poolAddress: null,
  };
}

/** Average buy price and the gain or loss on it, when CoinGecko has trade history for this token. */
function AvgBuy({ holding, stat }: { holding: Holding; stat?: WalletPnlToken }) {
  if (!stat?.avgBuyUsd || stat.avgBuyUsd <= 0 || !(holding.priceUsd > 0)) return null;
  const pct = (holding.priceUsd / stat.avgBuyUsd - 1) * 100;
  return (
    <p className="truncate text-[11px] tabular-nums text-muted">
      Avg buy {formatPrice(stat.avgBuyUsd)} <span className={pct >= 0 ? "text-emerald-400" : "text-rose-400"}>{formatPct(pct)}</span>
    </p>
  );
}
