"use client";

import { useState } from "react";
import { Activity, Info, ShieldAlert, ShieldCheck } from "lucide-react";
import {
  HYPERCORE_ASSETS,
  PRECOMPILE,
  liveSource,
  precompileAddress,
  type DepthResponse,
  type HyperCoreCoin,
  type HyperCoreResponse,
  type PerpRead,
  type PricesResponse,
  type SourceRead,
} from "@/lib/elysium/chains";
import { formatCompactUsd, formatUsd } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { SourceBadge } from "./source-badge";

const gapBps = (mark: number | undefined, ref: number | undefined) => (mark && ref ? (mark / ref - 1) * 10_000 : null);

type Verdict = { label: string; tone: "good" | "warn" | "bad" | "none" };

/** Plain-language read of a precompile price against the CoinGecko price for the same asset. */
function verdict(perp: PerpRead | undefined, gap: number | null, stale = false): Verdict {
  if (!perp || perp.mark == null) return { label: "No read", tone: "none" };
  // A price from an old HyperCore snapshot must not be trusted, whatever it says.
  if (stale) return { label: "Stale pin", tone: "bad" };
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

function Reading({ perp, cg, kind, stale = false }: { perp?: PerpRead; cg?: number; kind: "elysium" | "hyperevm"; stale?: boolean }) {
  const gap = gapBps(perp?.mark, cg);
  const v = verdict(perp, gap, stale);
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-bg/40 p-3">
      <div className="flex items-center justify-between gap-2">
        <SourceBadge kind={kind} />
        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${TONE[v.tone]}`}>{v.label}</span>
      </div>
      {perp?.mark != null ? (
        <>
          <p className="mt-2 text-2xl font-semibold tabular-nums">{formatUsd(perp.mark)}</p>
          <p className="mt-0.5 text-xs text-muted tabular-nums">
            Bid {perp.bid != null ? formatUsd(perp.bid) : "N/A"} · Ask {perp.ask != null ? formatUsd(perp.ask) : "N/A"}
          </p>
          <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-border pt-3 text-xs tabular-nums">
            <div className="min-w-0"><dt className="text-[10px] uppercase tracking-wide text-muted">Oracle</dt><dd className="truncate font-medium">{perp.oracle != null ? formatUsd(perp.oracle) : "N/A"}</dd></div>
            <div className="min-w-0"><dt className="text-[10px] uppercase tracking-wide text-muted">Spread</dt><dd className="truncate font-medium">{perp.spreadBps != null ? `${perp.spreadBps.toFixed(1)} bps` : "N/A"}</dd></div>
            <div className="min-w-0"><dt className="text-[10px] uppercase tracking-wide text-muted">vs CoinGecko</dt><dd className={`truncate font-medium ${v.tone === "bad" ? "text-rose-300" : v.tone === "warn" ? "text-amber-200" : v.tone === "good" ? "text-emerald-300" : ""}`}>{gap != null ? `${gap >= 0 ? "+" : ""}${gap.toFixed(0)} bps` : "N/A"}</dd></div>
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
  const tone = read.status === "live" ? "text-emerald-300" : read.status === "inactive" ? "text-amber-200" : "text-rose-300";
  const dot = read.status === "live" ? "animate-pulse bg-emerald-400" : read.status === "inactive" ? "bg-amber-300" : "bg-rose-400";
  const text = read.status === "live" ? `answering in ${read.latencyMs} ms` : read.status === "inactive" ? "not active on mainnet yet" : `unavailable: ${read.error ?? "no response"}`;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs ${tone}`}>
      <span className={`size-1.5 rounded-full ${dot}`} aria-hidden />
      {read.source.short} ({read.source.chainId}) {text}
      {read.pin && <span className={read.pin.stale ? "text-rose-300" : "text-muted"}> · pin {read.pin.ageMs} ms old · epoch {read.pin.epoch}{read.pin.stale ? " · stale" : ""}</span>}
    </span>
  );
}

const DEPTH_SIZES = [1_000, 10_000, 100_000] as const;

/** Order book depth through EL1Read's l2Book extension: what a market order of a given size would cost right now. */
function DepthCheck() {
  const [coin, setCoin] = useState<HyperCoreCoin>("BTC");
  const [usd, setUsd] = useState<number>(10_000);
  const depth = useApi<DepthResponse & { error?: string }>(`/api/elysium/depth?net=testnet&coin=${coin}&usd=${usd}`, { refreshMs: 10_000 });
  const d = depth.data && !depth.data.error ? depth.data : null;
  const row = (label: string, r: DepthResponse["buy"]) => (
    <div className="rounded-xl border border-border px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-muted">{label}</p>
      {r.enough ? (
        <p className="mt-0.5 tabular-nums"><span className="font-semibold">{r.slippageBps != null ? `${r.slippageBps.toFixed(1)} bps` : "N/A"}</span> <span className="text-muted">slippage · avg {r.avgPx != null ? formatUsd(r.avgPx) : "N/A"}</span></p>
      ) : (
        <p className="mt-0.5 text-amber-200">Larger than the first 20 levels (filled {formatUsd(r.filledUsd)}). Thin for this size.</p>
      )}
    </div>
  );
  return (
    <div className="mt-4 border-t border-border pt-4">
      <p className="font-medium">Order book depth, read natively (0x8F0)</p>
      <p className="mt-1 text-xs text-muted">HyperEVM&apos;s L1Read has no book read. EL1Read adds one, so a contract can size an action to the real depth.</p>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Depth check">
        {HYPERCORE_ASSETS.map((a) => (
          <button key={a.coin} type="button" onClick={() => setCoin(a.coin)} aria-pressed={coin === a.coin} className={`min-h-10 rounded-full border px-3.5 text-sm transition active:scale-95 ${coin === a.coin ? "border-fg bg-fg text-bg" : "border-border text-muted hover:text-fg"}`}>{a.coin}</button>
        ))}
        <span className="mx-1 hidden w-px bg-border sm:block" aria-hidden />
        {DEPTH_SIZES.map((s) => (
          <button key={s} type="button" onClick={() => setUsd(s)} aria-pressed={usd === s} className={`min-h-10 rounded-full border px-3.5 text-sm transition active:scale-95 ${usd === s ? "border-cyan-300/50 bg-cyan-300/15 text-cyan-100" : "border-border text-muted hover:text-fg"}`}>{formatCompactUsd(s)}</button>
        ))}
      </div>
      {depth.data?.error && <p className="mt-2 text-xs text-amber-200">{depth.data.error}</p>}
      {!d && !depth.data?.error && <p className="mt-2 text-xs text-muted">Reading the book…</p>}
      {d && (
        <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
          {row(`Buy ${formatCompactUsd(d.notionalUsd)} of ${d.coin}`, d.buy)}
          {row(`Sell ${formatCompactUsd(d.notionalUsd)} of ${d.coin}`, d.sell)}
          <p className="text-muted sm:col-span-2 tabular-nums">Mid {formatUsd(d.midPx)} · {d.bidLevels} bid and {d.askLevels} ask levels resting · testnet data</p>
        </div>
      )}
    </div>
  );
}

/** The native precompile as it runs today on testnet, shown on demand so reviewers can see it answer. */
function DeveloperProof() {
  const [open, setOpen] = useState(false);
  const dev = useApi<HyperCoreResponse>(open ? "/api/elysium/hypercore?dev=1" : null, { refreshMs: open ? 10_000 : 0 });
  const testnet = dev.data?.sources.find((s) => s.source.id === "elysium-testnet");
  return (
    <details className="mt-4 rounded-2xl border border-border px-4 py-3 text-sm" onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className="cursor-pointer select-none font-medium">Developer: see EL1Read answering on Elysium testnet</summary>
      <p className="mt-2 text-muted">Kinetiq has switched the native precompile on for testnet (chain 99801) ahead of mainnet. This is the same read path Tailfolio will use on mainnet the moment it answers there.</p>
      {open && !testnet && <p className="mt-2 text-muted">Reading testnet…</p>}
      {testnet && (
        <div className="mt-3">
          <SourceStatus read={testnet} />
          {testnet.hypercoreBlock != null && <p className="mt-1 text-xs text-muted">HyperCore block <span className="tabular-nums text-fg">{testnet.hypercoreBlock.toLocaleString("en-US")}</span></p>}
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {testnet.perps.filter((p) => p.mark != null).map((p) => (
              <li key={p.coin} className="rounded-xl border border-border px-3 py-2 text-xs tabular-nums">
                <span className="font-medium">{p.coin}</span> mark {formatUsd(p.mark as number)}{p.spreadBps != null ? ` · spread ${p.spreadBps.toFixed(0)} bps` : ""}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">Testnet markets can be thin, so their spreads are wider than mainnet.</p>
          <DepthCheck />
        </div>
      )}
    </details>
  );
}

export function HyperCorePanel({ hypercore, prices, error }: { hypercore?: HyperCoreResponse; prices?: PricesResponse; error?: boolean }) {
  const elysium = hypercore?.sources.find((s) => s.source.id === "elysium-mainnet");
  const hyperevm = hypercore?.sources.find((s) => s.source.id === "hyperevm-mainnet");
  const live = liveSource(hypercore);
  const elysiumInactive = elysium?.status === "inactive";
  const sample = live?.perps.find((p) => p.index != null);
  const exampleCall = sample && live
    ? `cast call ${precompileAddress(PRECOMPILE.markPx)} \\\n  $(cast abi-encode "f(uint32)" ${sample.index}) \\\n  --rpc-url ${live.source.rpc}`
    : null;

  return (
    <section className="rounded-3xl border border-border bg-surface/80 p-5 backdrop-blur sm:p-6" aria-label="HyperCore precompile reads">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Activity className="size-5 text-emerald-300" /> HyperCore, read onchain</h2>
          <p className="mt-1 max-w-xl text-sm text-muted">
            Mark, oracle and best bid and offer come from the precompiles, called as ordinary contract reads. CoinGecko prices the same markets, so you can see when a venue quote and a market price disagree.
          </p>
        </div>
        <div className="text-right text-xs text-muted">
          <p>HyperCore block{live ? ` (${live.source.short})` : ""}</p>
          <p className="text-base font-semibold tabular-nums text-fg">{live?.hypercoreBlock != null ? live.hypercoreBlock.toLocaleString("en-US") : "…"}</p>
          <p>precompile <code className="font-mono">0x…0809</code></p>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-1">
        <SourceStatus read={elysium} />
        <SourceStatus read={hyperevm} />
      </div>
      {error && <p className="mt-3 rounded-xl border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-300" role="alert">Could not reach the precompile reader. Retrying…</p>}
      {elysiumInactive && (
        <p className="mt-3 flex gap-2 rounded-2xl border border-border bg-border/30 px-4 py-3 text-sm text-muted">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Elysium mainnet runs stock ArbOS until Kinetiq ships the HyperCore read upgrade. Until then Tailfolio reads the same HyperCore data through HyperEVM&apos;s L1Read (same addresses and ABI), and it switches to Elysium&apos;s native EL1Read automatically as soon as that answers.
          </span>
        </p>
      )}

      <ul className="mt-4 space-y-3">
        {HYPERCORE_ASSETS.map((a) => {
          const cg = prices?.prices[a.coingeckoId]?.usd;
          const e = elysium?.perps.find((p) => p.coin === a.coin);
          const h = hyperevm?.perps.find((p) => p.coin === a.coin);
          const tones = [verdict(e, gapBps(e?.mark, cg), elysium?.pin?.stale), verdict(h, gapBps(h?.mark, cg))].map((v) => v.tone);
          const alert = tones.includes("bad") || tones.includes("warn");
          return (
            <li key={a.coin} className="rounded-2xl border border-border p-3 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  {alert ? <ShieldAlert className="size-5 text-amber-300" aria-hidden /> : <ShieldCheck className="size-5 text-emerald-300" aria-hidden />}
                  <p className="font-semibold">{a.coin} <span className="font-normal text-muted">{a.name}</span></p>
                </div>
                <div className="flex items-center gap-2">
                  <SourceBadge kind="coingecko" />
                  <span className="font-semibold tabular-nums">{cg != null ? formatUsd(cg) : "…"}</span>
                </div>
              </div>
              <div className={`mt-3 grid gap-3 ${elysiumInactive ? "" : "sm:grid-cols-2"}`}>
                {!elysiumInactive && <Reading perp={e} cg={cg} kind="elysium" stale={elysium?.pin?.stale} />}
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

      <DeveloperProof />
    </section>
  );
}
