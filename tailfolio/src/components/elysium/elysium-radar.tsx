"use client";

import { useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, ExternalLink, RefreshCw, Search } from "lucide-react";
import type { EvmToken, RadarFeed, RadarNetwork, RadarResponse } from "@/lib/elysium/chains";
import { ageInHours, formatAge, formatCompactUsd, formatPct, formatTokenPrice } from "@/lib/format";
import { quickFlags } from "@/lib/risk";
import { useApi } from "@/lib/use-api";
import { AlertBell } from "./alert-bell";
import { SourceBadge } from "./source-badge";

interface Range {
  label: string;
  min?: number;
  max?: number;
}

const MCAP: Range[] = [
  { label: "Any" },
  { label: "Under $1M", max: 1e6 },
  { label: "$1M to $10M", min: 1e6, max: 1e7 },
  { label: "$10M to $100M", min: 1e7, max: 1e8 },
  { label: "Over $100M", min: 1e8 },
];
const LIQ: Range[] = [{ label: "Any" }, { label: "Over $10K", min: 1e4 }, { label: "Over $50K", min: 5e4 }, { label: "Over $250K", min: 2.5e5 }, { label: "Over $1M", min: 1e6 }];
const VOL: Range[] = [{ label: "Any" }, { label: "Over $10K", min: 1e4 }, { label: "Over $100K", min: 1e5 }, { label: "Over $1M", min: 1e6 }];
const AGE: Range[] = [{ label: "Any age" }, { label: "Under 24 hours", max: 24 }, { label: "Under 7 days", max: 168 }, { label: "Over 30 days", min: 720 }];

const FEEDS: { id: RadarFeed; label: string }[] = [
  { id: "trending", label: "Trending" },
  { id: "new", label: "New pools" },
  { id: "volume", label: "Top volume" },
];
const NETWORKS: { id: RadarNetwork; label: string }[] = [
  { id: "elysium", label: "Elysium" },
  { id: "hyperevm", label: "HyperEVM" },
];

type SortKey = "rank" | "volume" | "liquidity" | "change" | "newest";

const within = (v: number | null, r: Range) => v != null && (r.min == null || v >= r.min) && (r.max == null || v < r.max);

const selectCls = "h-11 w-full rounded-xl border border-border bg-bg/60 px-3 text-sm outline-none transition focus:border-fg/40";

function Filter({ label, value, onChange, options }: { label: string; value: number; onChange: (i: number) => void; options: Range[] }) {
  return (
    <label className="block min-w-0 text-xs text-muted">
      {label}
      <select value={value} onChange={(e) => onChange(Number(e.target.value))} className={`${selectCls} mt-1`}>
        {options.map((o, i) => (
          <option key={o.label} value={i}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

function TokenRow({ t, network }: { t: EvmToken; network: RadarNetwork }) {
  const flags = quickFlags({ liquidityUsd: t.liquidityUsd, volume24h: t.volume24h, createdAt: t.createdAt });
  const up = (t.change24h ?? 0) >= 0;
  const cap = t.marketCapUsd ?? t.fdvUsd;
  return (
    <li className="rounded-2xl border border-border bg-surface/70 p-3.5 backdrop-blur sm:p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {t.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={t.logo} alt="" width={40} height={40} loading="lazy" className="size-10 shrink-0 rounded-full bg-border object-cover" />
          ) : (
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-emerald-400 to-sky-400 text-sm font-semibold text-black">{t.symbol.slice(0, 1).toUpperCase()}</span>
          )}
          <div className="min-w-0">
            <p className="truncate font-semibold">{t.symbol}</p>
            <p className="truncate text-xs text-muted">{t.name}{t.dex ? ` · ${t.dex}` : ""}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="font-semibold tabular-nums">{formatTokenPrice(t.priceUsd)}</p>
          {t.change24h != null && (
            <p className={`inline-flex items-center gap-0.5 text-xs tabular-nums ${up ? "text-emerald-400" : "text-rose-400"}`}>
              {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
              {formatPct(t.change24h)}
            </p>
          )}
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-4 gap-2 text-xs">
        {[
          ["Mkt cap", cap != null ? formatCompactUsd(cap) : "N/A"],
          ["Volume", formatCompactUsd(t.volume24h)],
          ["Liquidity", formatCompactUsd(t.liquidityUsd)],
          ["Age", formatAge(t.createdAt)],
        ].map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-[10px] uppercase tracking-wide text-muted">{k}</dt>
            <dd className="truncate font-medium tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <SourceBadge kind="coingecko" />
          {flags.map((f) => (
            <span key={f} className="rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-0.5 text-[10px] font-medium text-amber-200">{f}</span>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <a
            href={`https://www.geckoterminal.com/${network}/pools/${t.poolAddress}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-xs text-muted transition hover:bg-border hover:text-fg"
          >
            Pool <ExternalLink className="size-3" />
          </a>
          <AlertBell token={{ network, address: t.address, symbol: t.symbol, name: t.name, logo: t.logo, priceUsd: t.priceUsd, liquidityUsd: t.liquidityUsd }} />
        </div>
      </div>
    </li>
  );
}

/** Long Tail Radar for Elysium and HyperEVM, powered by CoinGecko on-chain pool data. */
export function ElysiumRadar() {
  const [network, setNetwork] = useState<RadarNetwork>("elysium");
  const [feed, setFeed] = useState<RadarFeed>("trending");
  const [query, setQuery] = useState("");
  const [mcap, setMcap] = useState(0);
  const [liq, setLiq] = useState(0);
  const [vol, setVol] = useState(0);
  const [age, setAge] = useState(0);
  const [sort, setSort] = useState<SortKey>("rank");
  const [longTail, setLongTail] = useState(true);

  const radar = useApi<RadarResponse>(`/api/elysium/radar?network=${network}&feed=${feed}`, { refreshMs: 60_000 });
  const tokens = radar.data?.tokens;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = (tokens ?? []).filter((t) => {
      if (q && !t.symbol.toLowerCase().includes(q) && !t.name.toLowerCase().includes(q) && t.address.toLowerCase() !== q) return false;
      const cap = t.marketCapUsd ?? t.fdvUsd;
      if (longTail && cap != null && cap > 5e7) return false;
      if (MCAP[mcap] && (MCAP[mcap].min != null || MCAP[mcap].max != null) && !within(cap, MCAP[mcap])) return false;
      if (!within(t.liquidityUsd, LIQ[liq] as Range)) return false;
      if (!within(t.volume24h, VOL[vol] as Range)) return false;
      const a = AGE[age] as Range;
      if (a.min != null || a.max != null) {
        if (!t.createdAt) return false;
        const h = ageInHours(t.createdAt);
        if ((a.min != null && h < a.min) || (a.max != null && h >= a.max)) return false;
      }
      return true;
    });
    const by: Record<SortKey, (x: EvmToken, y: EvmToken) => number> = {
      rank: () => 0,
      volume: (x, y) => y.volume24h - x.volume24h,
      liquidity: (x, y) => y.liquidityUsd - x.liquidityUsd,
      change: (x, y) => (y.change24h ?? -Infinity) - (x.change24h ?? -Infinity),
      newest: (x, y) => (y.createdAt ? Date.parse(y.createdAt) : 0) - (x.createdAt ? Date.parse(x.createdAt) : 0),
    };
    return [...rows].sort(by[sort]);
  }, [tokens, query, mcap, liq, vol, age, sort, longTail]);

  const reset = () => {
    setQuery("");
    setMcap(0);
    setLiq(0);
    setVol(0);
    setAge(0);
    setSort("rank");
  };

  return (
    <section className="space-y-4" aria-label="Long Tail Radar">
      <div className="rounded-3xl border border-border bg-surface/80 p-5 backdrop-blur sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Long Tail Radar</h2>
            <p className="mt-1 max-w-xl text-sm text-muted">Low-cap and newly listed tokens on Hyperliquid&apos;s EVM chains, ranked and filtered from CoinGecko on-chain pool data.</p>
          </div>
          <SourceBadge kind="coingecko" />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <div className="inline-flex rounded-full border border-border p-1" role="group" aria-label="Network">
            {NETWORKS.map((n) => (
              <button key={n.id} type="button" onClick={() => setNetwork(n.id)} aria-pressed={network === n.id} className={`min-h-10 rounded-full px-4 text-sm transition active:scale-95 ${network === n.id ? "bg-fg font-medium text-bg" : "text-muted hover:text-fg"}`}>
                {n.label}
              </button>
            ))}
          </div>
          <div className="inline-flex rounded-full border border-border p-1" role="group" aria-label="Feed">
            {FEEDS.map((f) => (
              <button key={f.id} type="button" onClick={() => setFeed(f.id)} aria-pressed={feed === f.id} className={`min-h-10 rounded-full px-4 text-sm transition active:scale-95 ${feed === f.id ? "bg-fg font-medium text-bg" : "text-muted hover:text-fg"}`}>
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Filter label="Market cap" value={mcap} onChange={setMcap} options={MCAP} />
          <Filter label="Liquidity" value={liq} onChange={setLiq} options={LIQ} />
          <Filter label="24h volume" value={vol} onChange={setVol} options={VOL} />
          <Filter label="Pool age" value={age} onChange={setAge} options={AGE} />
        </div>

        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="relative block flex-1 text-xs text-muted">
            Search
            <Search className="pointer-events-none absolute bottom-3.5 left-3 size-4" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, symbol or contract address" className={`${selectCls} mt-1 pl-9`} />
          </label>
          <label className="block text-xs text-muted sm:w-44">
            Sort by
            <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className={`${selectCls} mt-1`}>
              <option value="rank">CoinGecko ranking</option>
              <option value="volume">24h volume</option>
              <option value="liquidity">Liquidity</option>
              <option value="change">24h change</option>
              <option value="newest">Newest pool</option>
            </select>
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={longTail} onChange={(e) => setLongTail(e.target.checked)} className="size-4 accent-[#14f195]" />
            Long tail only (market cap under $50M)
          </label>
          <div className="flex items-center gap-1 text-xs text-muted">
            <span className="tabular-nums">{tokens ? `${shown.length} of ${tokens.length} tokens` : "Loading…"}</span>
            <button type="button" onClick={reset} className="min-h-9 rounded-lg px-2.5 transition hover:bg-border hover:text-fg active:scale-95">Reset</button>
            <button type="button" onClick={() => void radar.refresh()} aria-label="Refresh radar" className="grid size-9 place-items-center rounded-lg transition hover:bg-border hover:text-fg active:scale-95">
              <RefreshCw className={`size-3.5 ${radar.fetching ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>
      </div>

      {radar.error && !tokens && (
        <p className="rounded-2xl border border-amber-300/30 bg-amber-300/10 px-4 py-3 text-sm text-amber-200" role="status">
          Radar data is unavailable right now ({radar.error}).
        </p>
      )}

      {!tokens && !radar.error && (
        <ul className="grid gap-3 sm:grid-cols-2" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="h-36 animate-pulse rounded-2xl border border-border bg-surface/60" />
          ))}
        </ul>
      )}

      {tokens && shown.length === 0 && (
        <div className="rounded-3xl border border-dashed border-border bg-surface/50 p-6 text-center text-sm text-muted">
          <p>No tokens match these filters on {network === "elysium" ? "Elysium" : "HyperEVM"}.</p>
          {network === "elysium" && <p className="mt-1">Elysium is young, so CoinGecko lists few pools there yet. Try HyperEVM, or reset the filters.</p>}
        </div>
      )}

      {shown.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shown.map((t) => (
            <TokenRow key={t.poolAddress} t={t} network={network} />
          ))}
        </ul>
      )}
    </section>
  );
}
