"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Search, SearchX, Sparkles, X } from "lucide-react";
import { ageInHours, formatCompactUsd, formatPct } from "@/lib/format";
import type { RadarToken } from "@/lib/types";
import { useWatchlist } from "@/lib/use-watchlist";
import { RefreshBar } from "@/components/radar/refresh-bar";
import { ShareLaunchesButton } from "@/components/share/share-launches-button";
import { TOKEN_GRID, TokenCard } from "@/components/tokens/token-card";

/* ---------- filter presets ---------- */

interface Range {
  label: string;
  min?: number;
  max?: number;
}
const ANY: Range = { label: "Any" };

const MCAP: Range[] = [ANY, { label: "Under $1M", max: 1e6 }, { label: "$1M – $10M", min: 1e6, max: 1e7 }, { label: "$10M – $100M", min: 1e7, max: 1e8 }, { label: "Over $100M", min: 1e8 }];
const VOLUME: Range[] = [ANY, { label: "Over $10K", min: 1e4 }, { label: "Over $100K", min: 1e5 }, { label: "Over $1M", min: 1e6 }];
const LIQUIDITY: Range[] = [ANY, { label: "Over $10K", min: 1e4 }, { label: "Over $50K", min: 5e4 }, { label: "Over $250K", min: 2.5e5 }, { label: "Over $1M", min: 1e6 }];
const AGE: Range[] = [ANY, { label: "Under 1 hour", max: 1 }, { label: "Under 24 hours", max: 24 }, { label: "Under 7 days", max: 168 }, { label: "Over 30 days", min: 720 }];
const CHANGE: Range[] = [ANY, { label: "Gainers", min: 0 }, { label: "Over +10%", min: 10 }, { label: "Over +50%", min: 50 }, { label: "Losers", max: 0 }];

const LONG_TAIL_MAX = 1e8; // "long tail" = market cap under $100M (unknown market cap counts as long tail)

function within(value: number | null, range: Range | undefined): boolean {
  if (!range || (range.min === undefined && range.max === undefined)) return true;
  if (value == null) return false;
  return (range.min === undefined || value >= range.min) && (range.max === undefined || value < range.max);
}

/* ---------- sorting ---------- */

type SortKey = "rank" | "change" | "volume" | "liquidity" | "mcap" | "newest";
const SORTS: { key: SortKey; label: string }[] = [
  { key: "rank", label: "Rank" },
  { key: "change", label: "24h %" },
  { key: "volume", label: "Volume" },
  { key: "liquidity", label: "Liquidity" },
  { key: "mcap", label: "Mkt cap" },
  { key: "newest", label: "Newest" },
];

function sortValue(t: RadarToken, key: SortKey): number | null {
  switch (key) {
    case "change": return t.change24h;
    case "volume": return t.volume24h;
    case "liquidity": return t.liquidityUsd;
    case "mcap": return t.marketCapUsd;
    case "newest": return t.createdAt ? Date.parse(t.createdAt) : null;
    default: return null;
  }
}

/* ---------- component ---------- */

interface Filters {
  q: string;
  longTail: boolean;
  mcap: number;
  volume: number;
  liquidity: number;
  age: number;
  change: number;
}
const DEFAULTS: Filters = { q: "", longTail: true, mcap: 0, volume: 0, liquidity: 0, age: 0, change: 0 };

/* One-tap presets in plain language. Indexes point into the option lists above. */
interface Preset {
  id: string;
  label: string;
  hint: string;
  patch: Partial<Filters>;
  sort: SortKey;
}
const PRESETS: Preset[] = [
  { id: "deep", label: "Deeper liquidity", hint: "Over $250K liquidity and $100K volume, easier to trade in and out", patch: { liquidity: 3, volume: 2 }, sort: "liquidity" },
  { id: "fresh", label: "Fresh with liquidity", hint: "Under 24 hours old but already over $50K liquidity", patch: { age: 2, liquidity: 2 }, sort: "newest" },
  { id: "momentum", label: "Momentum", hint: "Up over 10% today with real volume and liquidity", patch: { change: 2, volume: 2, liquidity: 2 }, sort: "change" },
  { id: "volume", label: "Big volume", hint: "Over $1M traded in 24 hours", patch: { volume: 3 }, sort: "volume" },
];

export function RadarClient({ tokens, updatedAt, feed }: { tokens: RadarToken[]; updatedAt: number; feed: "trending" | "new" | "volume" }) {
  const [f, setF] = useState<Filters>(DEFAULTS);
  const [sort, setSort] = useState<SortKey>("rank");
  const [desc, setDesc] = useState(true);
  const { has, toggle } = useWatchlist();

  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => setF((prev) => ({ ...prev, [key]: value }));
  const presetActive = (p: Preset) => sort === p.sort && JSON.stringify(f) === JSON.stringify({ ...DEFAULTS, ...p.patch });
  const applyPreset = (p: Preset) => {
    if (presetActive(p)) {
      setF(DEFAULTS);
      setSort("rank");
    } else {
      setF({ ...DEFAULTS, ...p.patch });
      setSort(p.sort);
      setDesc(true);
    }
  };
  const dirty = JSON.stringify(f) !== JSON.stringify(DEFAULTS) || sort !== "rank";

  const list = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    const filtered = tokens.filter((t) => {
      if (q && !(t.symbol.toLowerCase().includes(q) || t.name.toLowerCase().includes(q) || t.mint.toLowerCase().startsWith(q))) return false;
      if (f.longTail && t.marketCapUsd != null && t.marketCapUsd >= LONG_TAIL_MAX) return false;
      return (
        within(t.marketCapUsd, MCAP[f.mcap]) &&
        within(t.volume24h, VOLUME[f.volume]) &&
        within(t.liquidityUsd, LIQUIDITY[f.liquidity]) &&
        within(t.createdAt ? ageInHours(t.createdAt) : null, AGE[f.age]) &&
        within(t.change24h, CHANGE[f.change])
      );
    });
    if (sort === "rank") return filtered;
    return [...filtered].sort((a, b) => {
      const av = sortValue(a, sort);
      const bv = sortValue(b, sort);
      if (av == null && bv == null) return 0;
      if (av == null) return 1; // nulls always last
      if (bv == null) return -1;
      return desc ? bv - av : av - bv;
    });
  }, [tokens, f, sort, desc]);

  const stats = useMemo(() => {
    const changes = list.flatMap((t) => (t.change24h == null ? [] : [t.change24h])).sort((a, b) => a - b);
    const median = changes.length ? (changes[Math.floor((changes.length - 1) / 2)]! + changes[Math.ceil((changes.length - 1) / 2)]!) / 2 : null;
    const top = list.reduce<RadarToken | null>((best, t) => (t.change24h != null && (best?.change24h == null || t.change24h > best.change24h) ? t : best), null);
    return { volume: list.reduce((s, t) => s + t.volume24h, 0), median, top };
  }, [list]);

  return (
    <div className="space-y-5">
      <RefreshBar updatedAt={updatedAt} extra={<ShareLaunchesButton feed={feed} />} />

      {/* Stats strip */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Tokens in view" value={String(list.length)} />
        <StatTile label="Combined volume 24h" value={formatCompactUsd(stats.volume)} />
        <StatTile label="Median 24h change" value={stats.median == null ? "N/A" : formatPct(stats.median)} tone={stats.median == null ? undefined : stats.median >= 0 ? "up" : "down"} />
        <StatTile label="Top mover" value={stats.top ? stats.top.symbol : "N/A"} sub={stats.top?.change24h != null ? formatPct(stats.top.change24h) : undefined} tone="up" />
      </div>

      {/* Controls */}
      <div className="space-y-3 rounded-3xl border border-border bg-surface/70 p-3 backdrop-blur sm:p-4">
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">
            <Sparkles className="size-3.5 text-accent" />
            Quick picks
          </p>
          <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:px-0 [scrollbar-width:none]">
            {PRESETS.map((p) => {
              const on = presetActive(p);
              return (
                <button
                  key={p.id}
                  onClick={() => applyPreset(p)}
                  aria-pressed={on}
                  title={p.hint}
                  className={`inline-flex h-10 shrink-0 items-center rounded-xl border px-3.5 text-sm font-medium transition active:scale-95 ${
                    on ? "border-accent/50 bg-accent/15 text-fg" : "border-border text-muted hover:border-accent/30 hover:text-fg"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          {PRESETS.find(presetActive) && <p className="mt-1.5 text-xs text-muted">{PRESETS.find(presetActive)?.hint}</p>}
        </div>

        <div className="flex gap-2 border-t border-border pt-3">
          <label className="flex h-10 flex-1 items-center gap-2 rounded-xl border border-border px-3 text-sm">
            <Search className="size-4 text-muted" />
            <input value={f.q} onChange={(e) => set("q", e.target.value)} placeholder="Search symbol, name or mint" className="w-full bg-transparent outline-none placeholder:text-muted" />
            {f.q && (
              <button onClick={() => set("q", "")} aria-label="Clear search" className="text-muted hover:text-fg">
                <X className="size-4" />
              </button>
            )}
          </label>
          <button
            onClick={() => set("longTail", !f.longTail)}
            aria-pressed={f.longTail}
            className={`h-10 shrink-0 rounded-xl border px-3 text-sm transition active:scale-95 ${f.longTail ? "border-accent/40 bg-accent/10 text-accent" : "border-border text-muted hover:text-fg"}`}
          >
            Long tail
          </button>
        </div>

        <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:px-0 [scrollbar-width:none]">
          <FilterSelect label="Mkt cap" value={f.mcap} options={MCAP} onChange={(v) => set("mcap", v)} />
          <FilterSelect label="Volume" value={f.volume} options={VOLUME} onChange={(v) => set("volume", v)} />
          <FilterSelect label="Liquidity" value={f.liquidity} options={LIQUIDITY} onChange={(v) => set("liquidity", v)} />
          <FilterSelect label="Age" value={f.age} options={AGE} onChange={(v) => set("age", v)} />
          <FilterSelect label="24h" value={f.change} options={CHANGE} onChange={(v) => set("change", v)} />
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
          <div className="-mx-1 flex gap-1 overflow-x-auto px-1 [scrollbar-width:none]">
            {SORTS.map((s) => (
              <button
                key={s.key}
                onClick={() => (sort === s.key && s.key !== "rank" ? setDesc(!desc) : (setSort(s.key), setDesc(true)))}
                className={`flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${sort === s.key ? "bg-border text-fg" : "text-muted hover:text-fg"}`}
              >
                {s.label}
                {sort === s.key && s.key !== "rank" && (desc ? <ArrowDown className="size-3" /> : <ArrowUp className="size-3" />)}
              </button>
            ))}
          </div>
          {dirty && (
            <button onClick={() => { setF(DEFAULTS); setSort("rank"); setDesc(true); }} className="shrink-0 text-xs text-muted underline-offset-4 hover:text-fg hover:underline">
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Results */}
      {list.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border py-16 text-center">
          <SearchX className="mx-auto size-8 text-muted" />
          <p className="mt-4 font-medium">No tokens match these filters</p>
          <p className="mt-1 text-sm text-muted">Try widening the range or turning off “Long tail”.</p>
          <button onClick={() => { setF(DEFAULTS); setSort("rank"); }} className="mt-5 h-9 rounded-xl bg-fg px-4 text-sm font-medium text-bg">
            Reset filters
          </button>
        </div>
      ) : (
        <div className={TOKEN_GRID}>
          {list.map((t, i) => (
            <TokenCard key={t.mint} token={t} index={i} watched={has(t.mint)} onAction={toggle} />
          ))}
        </div>
      )}
    </div>
  );
}

function StatTile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "up" | "down" }) {
  return (
    <div className="rounded-2xl border border-border bg-surface/70 px-4 py-3 backdrop-blur">
      <p className="text-[11px] uppercase tracking-wider text-muted">{label}</p>
      <p className={`mt-1 flex items-baseline gap-1.5 text-xl font-semibold tabular-nums ${tone === "up" ? "text-emerald-400" : tone === "down" ? "text-rose-400" : ""}`}>
        {value}
        {sub && <span className="text-xs font-medium">{sub}</span>}
      </p>
    </div>
  );
}

function FilterSelect({ label, value, options, onChange }: { label: string; value: number; options: Range[]; onChange: (v: number) => void }) {
  const active = value !== 0;
  return (
    <label className={`relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs transition-colors ${active ? "border-accent/40 bg-accent/10" : "border-border"}`}>
      <span className="text-muted">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        className="cursor-pointer appearance-none bg-transparent pr-4 font-medium outline-none"
      >
        {options.map((o, i) => (
          <option key={o.label} value={i} className="bg-surface text-fg">
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 size-3 text-muted" />
    </label>
  );
}
