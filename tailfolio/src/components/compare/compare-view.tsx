"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { GitCompareArrows, Link2, Plus, ShieldAlert, ShieldCheck, ShieldQuestion, Sparkles, X } from "lucide-react";
import { ageInHours, formatCompactUsd, formatPct, formatTokenPrice } from "@/lib/format";
import type { RiskLevel, RiskReport } from "@/lib/risk";
import { toast } from "@/lib/toast";
import type { Candle, RadarToken } from "@/lib/types";
import { useApi, useApiMany } from "@/lib/use-api";
import { openTokenPicker, type PickedToken } from "@/components/search/search-palette";
import { TokenLogo } from "@/components/tokens/token-card";
import { ImageShareDialog } from "@/components/share/image-share-dialog";
import { ShareCardButton } from "@/components/share/share-card-button";
import { CompareChart, type CompareRange, type CompareSeries } from "./compare-chart";

const MAX_TOKENS = 4;
const COLORS = ["#a45cff", "#14f195", "#38bdf8", "#fbbf24"];

const RANGES: { key: CompareRange; label: string; tf: string; seconds: number }[] = [
  { key: "24h", label: "24H", tf: "15m", seconds: 86_400 },
  { key: "7d", label: "7D", tf: "1h", seconds: 604_800 },
  { key: "30d", label: "30D", tf: "4h", seconds: 2_592_000 },
];

const EXAMPLE = ["So11111111111111111111111111111111111111112", "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"];

const RISK_UI: Record<RiskLevel, { label: string; cls: string; Icon: typeof ShieldCheck }> = {
  low: { label: "Lower risk", cls: "bg-emerald-400/10 text-emerald-300", Icon: ShieldCheck },
  medium: { label: "Medium risk", cls: "bg-amber-300/10 text-amber-300", Icon: ShieldAlert },
  high: { label: "High risk", cls: "bg-rose-400/10 text-rose-300", Icon: ShieldAlert },
  unknown: { label: "Not enough data", cls: "bg-border text-muted", Icon: ShieldQuestion },
};

const updateUrl = (mints: string[]) => window.history.replaceState(null, "", mints.length ? `/compare?tokens=${mints.join(",")}` : "/compare");

export function CompareView({ initialMints }: { initialMints: string[] }) {
  const [mints, setMints] = useState(initialMints);
  const [picked, setPicked] = useState<Record<string, PickedToken>>({});
  const [range, setRange] = useState<CompareRange>("7d");
  const [shareOpen, setShareOpen] = useState(false);
  const cfg = RANGES.find((r) => r.key === range) ?? RANGES[1]!;

  const change = (next: string[]) => {
    setMints(next);
    updateUrl(next);
  };
  const add = (t: PickedToken) => {
    if (mints.includes(t.mint)) return toast(`${t.symbol} is already in the comparison`, { tone: "info" });
    if (mints.length >= MAX_TOKENS) return toast(`You can compare up to ${MAX_TOKENS} tokens`, { tone: "info" });
    setPicked((p) => ({ ...p, [t.mint]: t }));
    change([...mints, t.mint]);
  };
  const remove = (mint: string) => change(mints.filter((m) => m !== mint));
  const openPicker = () => openTokenPicker(add, "Add a token to compare");

  const tokensApi = useApi<{ tokens: RadarToken[] }>(mints.length ? `/api/tokens?mints=${mints.join(",")}` : null);
  const byMint = useMemo(() => new Map((tokensApi.data?.tokens ?? []).map((t) => [t.mint, t])), [tokensApi.data]);

  const candleUrls = mints.flatMap((m) => {
    const pool = byMint.get(m)?.poolAddress;
    return pool ? [`/api/terminal/ohlcv?pool=${pool}&mint=${m}&tf=${cfg.tf}`] : [];
  });
  const candles = useApiMany<{ candles: Candle[] }>(candleUrls);
  const riskUrls = mints.map((m) => `/api/risk?mint=${m}`);
  const risks = useApiMany<{ report: RiskReport }>(riskUrls);

  const columns = mints.map((mint, i) => {
    const t = byMint.get(mint);
    const p = picked[mint];
    return {
      mint,
      color: COLORS[i % COLORS.length] as string,
      symbol: t?.symbol ?? p?.symbol ?? "...",
      name: t?.name ?? p?.name ?? "Loading",
      logo: t?.logo ?? p?.logo ?? null,
      token: t ?? null,
      candleUrl: t?.poolAddress ? `/api/terminal/ohlcv?pool=${t.poolAddress}&mint=${mint}&tf=${cfg.tf}` : null,
      risk: risks.get(`/api/risk?mint=${mint}`)?.report.level ?? null,
    };
  });

  const series: CompareSeries[] = useMemo(() => {
    const raw = columns.map((c) => ({ c, list: c.candleUrl ? candles.get(c.candleUrl)?.candles ?? [] : [] }));
    const end = Math.max(0, ...raw.map((r) => r.list.at(-1)?.t ?? 0));
    return raw.map(({ c, list }) => {
      const windowed = list.filter((x) => x.t >= end - cfg.seconds);
      const base = windowed[0]?.c;
      return {
        mint: c.mint,
        symbol: c.symbol,
        color: c.color,
        points: base && base > 0 ? windowed.map((x) => ({ t: x.t, pct: (x.c / base - 1) * 100 })) : [],
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columns.map((c) => `${c.mint}:${c.symbol}:${c.candleUrl}`).join("|"), candles, cfg.seconds]);

  const rangePct = (mint: string) => {
    const pts = series.find((s) => s.mint === mint)?.points;
    return pts && pts.length > 1 ? (pts.at(-1)?.pct ?? null) : null;
  };

  const loadingChart = mints.length > 0 && (tokensApi.fetching || candles.pending > 0) && series.every((s) => s.points.length === 0);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast("Comparison link copied", { tone: "success" });
    } catch {
      toast("Could not copy the link", { tone: "error" });
    }
  };

  if (mints.length === 0) return <EmptyState onAdd={openPicker} />;

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-3xl font-semibold tracking-tight sm:text-4xl">
            <GitCompareArrows className="size-7 text-accent" />
            Compare tokens
          </h1>
          <p className="mt-1.5 text-muted">See how up to four tokens performed side by side over the same period.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {mints.length > 0 && <ShareCardButton onClick={() => setShareOpen(true)} size="md" />}
          <button onClick={copyLink} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-medium transition hover:bg-border active:scale-95">
            <Link2 className="size-4" />
            Copy link
          </button>
        </div>
      </header>
      <ImageShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title="Share this comparison"
        imagePath={`/api/share/compare?tokens=${mints.join(",")}&range=${range}`}
        filename="tailfolio-comparison.png"
        ratio={1200 / 630}
        text={`${columns.map((c) => c.symbol).join(" vs ")}: ${range.toUpperCase()} price performance compared on Tailfolio. Powered by CoinGecko API.`}
        linkPath={`/compare?tokens=${mints.join(",")}`}
      />

      {/* Selected tokens */}
      <div className="flex flex-wrap items-center gap-2">
        {columns.map((c) => (
          <span key={c.mint} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-surface/70 py-1 pl-2 pr-1 text-sm">
            <span className="size-2.5 rounded-full" style={{ background: c.color }} />
            <TokenLogo src={c.logo} symbol={c.symbol} size={24} />
            <span className="font-medium">{c.symbol}</span>
            <button onClick={() => remove(c.mint)} aria-label={`Remove ${c.symbol}`} className="grid size-9 place-items-center rounded-full text-muted transition hover:bg-border hover:text-fg active:scale-90">
              <X className="size-4" />
            </button>
          </span>
        ))}
        {mints.length < MAX_TOKENS && (
          <button onClick={openPicker} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-dashed border-border px-4 text-sm font-medium text-muted transition hover:border-accent/50 hover:text-fg active:scale-95">
            <Plus className="size-4" />
            Add token
          </button>
        )}
      </div>

      {/* Chart */}
      <section className="rounded-3xl border border-border bg-surface/80 p-4 backdrop-blur sm:p-5" aria-label="Performance comparison">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold tracking-tight">Price change</h2>
            <p className="text-xs text-muted">Each line starts at 0% at the beginning of the period.</p>
          </div>
          <div role="tablist" aria-label="Time range" className="inline-flex rounded-xl border border-border bg-bg/40 p-1">
            {RANGES.map((r) => (
              <button
                key={r.key}
                role="tab"
                aria-selected={range === r.key}
                onClick={() => setRange(r.key)}
                className={`h-9 min-w-14 rounded-lg px-3 text-sm font-medium transition active:scale-95 ${range === r.key ? "bg-fg text-bg" : "text-muted hover:text-fg"}`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-64 sm:h-80">
          {loadingChart ? <div className="h-full animate-pulse rounded-2xl bg-border/40" aria-label="Loading chart" /> : <CompareChart series={series} range={range} />}
        </div>

        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
          {columns.map((c) => {
            const pct = rangePct(c.mint);
            return (
              <span key={c.mint} className="inline-flex items-center gap-2 text-sm tabular-nums">
                <span className="size-2.5 rounded-full" style={{ background: c.color }} />
                <span className="font-medium">{c.symbol}</span>
                <span className={pct == null ? "text-muted" : pct >= 0 ? "text-emerald-400" : "text-rose-400"}>{pct == null ? "N/A" : formatPct(pct)}</span>
              </span>
            );
          })}
        </div>
        {mints.length === 1 && <p className="mt-3 text-sm text-muted">Add one more token to compare.</p>}
        {series.some((s) => s.points.length > 1 && s.points[0] && s.points[0].t > (series.find((x) => x.points.length)?.points[0]?.t ?? 0) + cfg.seconds * 0.15) && (
          <p className="mt-3 text-xs text-muted">Some tokens are newer than this period, so their line starts at their first trade.</p>
        )}
      </section>

      {/* Stats table */}
      <section className="overflow-hidden rounded-3xl border border-border bg-surface/80 backdrop-blur" aria-label="Comparison table">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                <th className="sticky left-0 z-10 w-32 bg-surface px-4 py-3 text-[11px] font-medium uppercase tracking-wider text-muted sm:w-40">Metric</th>
                {columns.map((c) => (
                  <th key={c.mint} className="px-4 py-3 text-left">
                    <Link href={`/token/${c.mint}`} className="inline-flex min-h-10 items-center gap-2 font-semibold hover:underline">
                      <span className="size-2.5 rounded-full" style={{ background: c.color }} />
                      {c.symbol}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <Row label="Price" values={columns.map((c) => (c.token ? formatTokenPrice(c.token.priceUsd) : null))} />
              <Row label={`Change (${cfg.label})`} values={columns.map((c) => rangePct(c.mint))} format={(v) => formatPct(v)} best="max" tone />
              <Row label="Change (24h)" values={columns.map((c) => c.token?.change24h ?? null)} format={(v) => formatPct(v)} best="max" tone />
              <Row label="Liquidity" values={columns.map((c) => (c.token && c.token.liquidityUsd > 0 ? c.token.liquidityUsd : null))} format={formatCompactUsd} best="max" />
              <Row label="Volume (24h)" values={columns.map((c) => (c.token ? c.token.volume24h : null))} format={formatCompactUsd} best="max" />
              <Row label="Market cap" values={columns.map((c) => c.token?.marketCapUsd ?? null)} format={formatCompactUsd} />
              <Row label="Token age" values={columns.map((c) => (c.token?.createdAt ? ageInHours(c.token.createdAt) : null))} format={formatAge} />
              <tr className="border-t border-border">
                <th scope="row" className="sticky left-0 z-10 bg-surface px-4 py-3 text-left text-xs font-normal text-muted">
                  Risk check
                </th>
                {columns.map((c) => {
                  const ui = c.risk ? RISK_UI[c.risk] : null;
                  return (
                    <td key={c.mint} className="px-4 py-3">
                      {ui ? (
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${ui.cls}`}>
                          <ui.Icon className="size-3.5" />
                          {ui.label}
                        </span>
                      ) : (
                        <span className="inline-block h-6 w-24 animate-pulse rounded-full bg-border/70" aria-label="Checking" />
                      )}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="border-t border-border px-4 py-3 text-xs leading-relaxed text-muted">
          <Sparkles className="mr-1 inline size-3.5 text-accent" />
          Green marks the strongest value in a row. Risk checks are information, not a safety guarantee or financial advice.
        </p>
      </section>
    </div>
  );
}

function formatAge(hours: number): string {
  if (!Number.isFinite(hours) || hours < 0) return "N/A";
  if (hours < 1) return "Under 1 hour";
  if (hours < 48) return `${Math.floor(hours)} hours`;
  const days = hours / 24;
  return days < 60 ? `${Math.floor(days)} days` : `${Math.floor(days / 30)} months`;
}

function Row({
  label,
  values,
  format,
  best,
  tone,
}: {
  label: string;
  values: (number | string | null)[];
  format?: (v: number) => string;
  best?: "max";
  tone?: boolean;
}) {
  const nums = values.filter((v): v is number => typeof v === "number");
  // Only mark a best value when the numbers actually differ.
  const top = best && nums.length > 1 && Math.max(...nums) !== Math.min(...nums) ? Math.max(...nums) : null;
  return (
    <tr className="border-t border-border">
      <th scope="row" className="sticky left-0 z-10 bg-surface px-4 py-3 text-left text-xs font-normal text-muted">
        {label}
      </th>
      {values.map((v, i) => {
        const isBest = top != null && v === top;
        const color = typeof v === "number" && tone ? (v >= 0 ? "text-emerald-400" : "text-rose-400") : isBest ? "text-emerald-300" : "";
        return (
          <td key={i} className={`px-4 py-3 tabular-nums ${isBest ? "font-semibold" : ""} ${color}`}>
            {v == null ? <span className="text-muted">N/A</span> : typeof v === "number" ? (format ? format(v) : String(v)) : v}
            {isBest && <span className="ml-1.5 inline-block size-1.5 rounded-full bg-emerald-400 align-middle" aria-label="Best in row" />}
          </td>
        );
      })}
    </tr>
  );
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="mx-auto max-w-xl rounded-3xl border border-dashed border-border px-6 py-14 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-[#9945ff]/25 to-[#14f195]/25">
        <GitCompareArrows className="size-7" />
      </span>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight sm:text-3xl">Compare tokens side by side</h1>
      <p className="mx-auto mt-2 max-w-md text-muted">Pick up to four Solana tokens or tokenized stocks and see how each performed over the same period, with liquidity, volume and risk next to each other.</p>
      <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <button onClick={onAdd} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-fg px-5 text-sm font-semibold text-bg transition hover:opacity-90 active:scale-95">
          <Plus className="size-4" />
          Add a token
        </button>
        <Link href={`/compare?tokens=${EXAMPLE.join(",")}`} className="inline-flex min-h-12 items-center rounded-xl border border-border px-5 text-sm font-medium transition hover:bg-border active:scale-95">
          Try SOL vs JUP vs BONK
        </Link>
      </div>
    </div>
  );
}
