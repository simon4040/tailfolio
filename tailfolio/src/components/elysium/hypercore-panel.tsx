"use client";

import { Activity, ShieldAlert, ShieldCheck } from "lucide-react";
import { HYPERCORE_ASSETS, PRECOMPILE, precompileAddress, type HyperCoreResponse, type PerpRead, type PricesResponse, type SourceRead } from "@/lib/elysium/chains";
import { formatUsd } from "@/lib/format";
import { SourceBadge } from "./source-badge";

const gapBps = (mark: number | undefined, ref: number | undefined) => (mark && ref ? (mark / ref - 1) * 10_000 : null);

type Verdict = { label: string; tone: "good" | "warn" | "bad" | "none" };

/** Plain-language read of a precompile price against the CoinGecko price for the same asset. */
function verdict(perp: PerpRead | undefined, gap: number | null): Verdict {
  if (!perp || perp.mark == null) return { label: "No read", tone: "none" };
  if ((perp.spreadBps ?? 0) > 300) return { label: "Thin book", tone: "warn" };
  if (gap == null) return { label: "No reference", tone: "none" };
  const a = Math.abs(gap);
  if (a <= 30) return { label: "In line", tone: "good" };
  if (a <= 150) return { label: "Drifting", tone: "warn" };
  return { label: "Large gap", tone: "bad" };
}

const TONE = {
  good: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  warn: "border-amber-300/30 bg-amber-300/10 text-amber-200",
  bad: "border-rose-400/30 bg-rose-400/10 text-rose-300",
  none: "border-border bg-border/40 text-muted",
} as const;

function Reading({ perp, cg, kind }: { perp?: PerpRead; cg?: number; kind: "elysium" | "hyperevm" }) {
  const gap = gapBps(perp?.mark, cg);
  const v = verdict(perp, gap);
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-bg/40 p-3">
      <div className="flex items-center justify-between gap-2">
        <SourceBadge kind={kind} />
        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${TONE[v.tone]}`}>{v.label}</span>
      </div>
      {perp?.mark != null ? (
        <>
          <p className="mt-2 text-xl font-semibold tabular-nums">{formatUsd(perp.mark)}</p>
          <dl className="mt-1.5 space-y-0.5 text-xs text-muted tabular-nums">
            <div className="flex justify-between gap-2"><dt>Oracle</dt><dd>{perp.oracle != null ? formatUsd(perp.oracle) : "N/A"}</dd></div>
            <div className="flex justify-between gap-2"><dt>Bid / ask</dt><dd>{perp.bid != null && perp.ask != null ? `${formatUsd(perp.bid)} / ${formatUsd(perp.ask)}` : "N/A"}</dd></div>
            <div className="flex justify-between gap-2"><dt>Spread</dt><dd>{perp.spreadBps != null ? `${perp.spreadBps.toFixed(1)} bps` : "N/A"}</dd></div>
            <div className="flex justify-between gap-2"><dt>vs CoinGecko</dt><dd className={v.tone === "bad" ? "text-rose-300" : v.tone === "warn" ? "text-amber-200" : ""}>{gap != null ? `${gap >= 0 ? "+" : ""}${gap.toFixed(0)} bps` : "N/A"}</dd></div>
          </dl>
        </>
      ) : (
        <p className="mt-2 text-sm text-muted">{perp?.error ?? "Waiting for the first read…"}</p>
      )}
    </div>
  );
}

function SourceStatus({ read }: { read?: SourceRead }) {
  if (!read) return <span className="text-xs text-muted">Reading…</span>;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs ${read.ok ? "text-emerald-300" : "text-rose-300"}`}>
      <span className={`size-1.5 rounded-full ${read.ok ? "animate-pulse bg-emerald-400" : "bg-rose-400"}`} aria-hidden />
      {read.source.short} {read.ok ? `answering in ${read.latencyMs} ms` : `unavailable: ${read.error ?? "no response"}`}
    </span>
  );
}

export function HyperCorePanel({ hypercore, prices, error }: { hypercore?: HyperCoreResponse; prices?: PricesResponse; error?: boolean }) {
  const elysium = hypercore?.sources.find((s) => s.source.id === "elysium-testnet");
  const hyperevm = hypercore?.sources.find((s) => s.source.id === "hyperevm-mainnet");
  const sample = elysium?.perps.find((p) => p.index != null);
  const exampleCall = sample
    ? `cast call ${precompileAddress(PRECOMPILE.markPx)} \\\n  $(cast abi-encode "f(uint32)" ${sample.index}) \\\n  --rpc-url ${elysium?.source.rpc}`
    : null;

  return (
    <section className="rounded-3xl border border-border bg-surface/80 p-5 backdrop-blur sm:p-6" aria-label="HyperCore precompile reads">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Activity className="size-5 text-emerald-300" /> HyperCore, read on Elysium</h2>
          <p className="mt-1 max-w-xl text-sm text-muted">
            Mark, oracle and best bid and offer come from the EL1Read precompiles, called as ordinary contract reads. CoinGecko prices the same markets, so you can see when a venue quote and a market price disagree.
          </p>
        </div>
        <div className="text-right text-xs text-muted">
          <p>HyperCore block</p>
          <p className="text-base font-semibold tabular-nums text-fg">{elysium?.hypercoreBlock != null ? elysium.hypercoreBlock.toLocaleString("en-US") : "…"}</p>
          <p>precompile <code className="font-mono">{precompileAddress(PRECOMPILE.l1BlockNumber).replace(/^0x0{30}/, "0x…")}</code></p>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-1 sm:flex-row sm:gap-5">
        <SourceStatus read={elysium} />
        <SourceStatus read={hyperevm} />
      </div>
      {error && <p className="mt-3 rounded-xl border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-300" role="alert">Could not reach the precompile reader. Retrying…</p>}

      <ul className="mt-4 space-y-3">
        {HYPERCORE_ASSETS.map((a) => {
          const cg = prices?.prices[a.coingeckoId]?.usd;
          const e = elysium?.perps.find((p) => p.coin === a.coin);
          const h = hyperevm?.perps.find((p) => p.coin === a.coin);
          const worst = [e, h].map((p) => verdict(p, gapBps(p?.mark, cg)).tone);
          const alert = worst.includes("bad") || worst.includes("warn");
          return (
            <li key={a.coin} className="rounded-2xl border border-border p-3 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  {alert ? <ShieldAlert className="size-5 text-amber-300" aria-hidden /> : <ShieldCheck className="size-5 text-emerald-300" aria-hidden />}
                  <div>
                    <p className="font-semibold">{a.coin} <span className="font-normal text-muted">{a.name}</span></p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <SourceBadge kind="coingecko" />
                  <span className="font-semibold tabular-nums">{cg != null ? formatUsd(cg) : "…"}</span>
                </div>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Reading perp={e} cg={cg} kind="elysium" />
                <Reading perp={h} cg={cg} kind="hyperevm" />
              </div>
            </li>
          );
        })}
      </ul>

      <details className="mt-4 rounded-2xl border border-border px-4 py-3 text-sm">
        <summary className="cursor-pointer select-none font-medium">Verify these reads yourself</summary>
        <p className="mt-2 text-muted">
          Prices are integers scaled by 10^(6 − szDecimals), where szDecimals comes from <code className="font-mono">perpAssetInfo (0x…080a)</code>. The same call works with any EVM tool:
        </p>
        {exampleCall && <pre className="mt-2 overflow-x-auto rounded-xl bg-bg/70 p-3 font-mono text-xs leading-relaxed">{exampleCall}</pre>}
        <p className="mt-2 text-xs text-muted">
          Precompiles used: markPx 0x…0806, oraclePx 0x…0807, l1BlockNumber 0x…0809, perpAssetInfo 0x…080a, bbo 0x…080e, position 0x…0800, withdrawable 0x…0803.
        </p>
      </details>
    </section>
  );
}
