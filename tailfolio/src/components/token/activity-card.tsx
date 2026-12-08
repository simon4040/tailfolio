"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Activity, Share2 } from "lucide-react";
import { ImageShareDialog } from "@/components/share/image-share-dialog";
import { formatCompactUsd } from "@/lib/format";

interface Level {
  label: string;
  tone: string;
  bar: string;
  text: string;
}

function levelFor(ratio: number): Level {
  if (ratio < 2) return { label: "Calm", tone: "bg-emerald-400/10 text-emerald-300", bar: "text-emerald-300", text: "Trading is calm compared with the money in the pool." };
  if (ratio < 8) return { label: "Busy", tone: "bg-lime-300/10 text-lime-300", bar: "text-lime-300", text: "Busy, but the pool is keeping up with the trading." };
  if (ratio < 25) return { label: "Hot", tone: "bg-amber-300/10 text-amber-300", bar: "text-amber-300", text: "Hot. A lot of trading is going through a small pool, so the price can jump around." };
  return { label: "Extreme", tone: "bg-rose-400/10 text-rose-300", bar: "text-rose-300", text: "Extreme. The pool is small for this much trading. Expect big swings and read the risk details." };
}

/** "Loud vs real": 24h volume against liquidity, with a shareable image. */
export function ActivityCard({ mint, symbol, volumeUsd, liquidityUsd }: { mint: string; symbol: string; volumeUsd: number; liquidityUsd: number }) {
  const [open, setOpen] = useState(false);
  if (!(volumeUsd > 0) || !(liquidityUsd > 0)) return null;

  const ratio = volumeUsd / liquidityUsd;
  const level = levelFor(ratio);
  const liqPct = Math.max(2, Math.min(100, 100 / ratio));
  const ratioText = ratio >= 100 ? `${Math.round(ratio)}×` : ratio >= 10 ? `${Math.round(ratio)}×` : `${ratio.toFixed(1)}×`;
  const sym = symbol.toUpperCase();

  return (
    <section aria-label="Volume versus liquidity" className="rounded-3xl border border-border bg-surface/80 p-4 backdrop-blur sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Activity className="size-4 text-muted" aria-hidden />
            <h2 className="text-sm font-medium">Loud vs real</h2>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${level.tone}`}>{level.label}</span>
          </div>
          <p className="mt-1 text-xs text-muted">24h volume against the money in the pool.</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-border px-3 text-xs transition hover:bg-border active:scale-95"
        >
          <Share2 className="size-3.5" /> Share
        </button>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="space-y-3">
          <div>
            <div className="mb-1 flex items-baseline justify-between text-xs">
              <span className="uppercase tracking-wider text-muted">24h volume</span>
              <span className="font-medium tabular-nums">{formatCompactUsd(volumeUsd)}</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-border/60">
              <motion.div initial={{ width: 0 }} animate={{ width: "100%" }} transition={{ duration: 0.7, ease: "easeOut" }} className="h-full rounded-full bg-lime-300 shadow-[0_0_18px_rgba(190,242,100,0.45)]" />
            </div>
          </div>
          <div>
            <div className="mb-1 flex items-baseline justify-between text-xs">
              <span className="uppercase tracking-wider text-muted">Liquidity</span>
              <span className="font-medium tabular-nums">{formatCompactUsd(liquidityUsd)}</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-border/60">
              <motion.div initial={{ width: 0 }} animate={{ width: `${liqPct}%` }} transition={{ duration: 0.7, delay: 0.1, ease: "easeOut" }} className="h-full rounded-full bg-rose-400 shadow-[0_0_14px_rgba(251,113,133,0.45)]" />
            </div>
          </div>
        </div>
        <div className="text-center sm:min-w-28">
          <p className={`text-4xl font-semibold tabular-nums tracking-tight ${level.bar}`}>{ratioText}</p>
          <p className="text-[11px] uppercase tracking-wider text-muted">volume ÷ liquidity</p>
        </div>
      </div>

      <p className="mt-4 text-sm text-muted">
        {level.text} <span className="text-fg/80">Volume tells you how loud it is. Liquidity tells you how much is actually there.</span>
      </p>

      <ImageShareDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Share: ${sym} volume vs liquidity`}
        imagePath={`/api/share/activity?mint=${mint}`}
        filename={`tailfolio-${sym.toLowerCase()}-volume-vs-liquidity.png`}
        ratio={1080 / 1350}
        text={`${formatCompactUsd(volumeUsd)} traded through a ${formatCompactUsd(liquidityUsd)} pool in 24h (${ratioText} volume to liquidity) for $${sym}. Powered by CoinGecko API.`}
      />
    </section>
  );
}
