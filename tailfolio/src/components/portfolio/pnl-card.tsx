"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { formatCompactUsd, formatPrice, formatUsd } from "@/lib/format";
import type { WalletPnl, WalletPnlToken } from "@/lib/types";

// Collapsed by default so the card never pushes the holdings list down. The choice is remembered.
const OPEN_KEY = "tailfolio:pnl:open";
const listeners = new Set<() => void>();
const readOpen = () => {
  try {
    return localStorage.getItem(OPEN_KEY) === "1";
  } catch {
    return false;
  }
};
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key === OPEN_KEY && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
};
function writeOpen(v: boolean) {
  try {
    localStorage.setItem(OPEN_KEY, v ? "1" : "0");
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((f) => f());
}

const signed = (n: number) => `${n >= 0 ? "+" : "-"}${formatUsd(Math.abs(n))}`;
const signedCompact = (n: number) => `${n >= 0 ? "+" : "-"}${formatCompactUsd(Math.abs(n))}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const tone = (n: number | null) => (n == null ? "text-muted" : n >= 0 ? "text-emerald-400" : "text-rose-400");

export function PnlCard({ pnl }: { pnl: WalletPnl }) {
  const expanded = useSyncExternalStore(subscribe, readOpen, () => false);
  const realized = pnl.realizedUsd;
  const unrealized = pnl.unrealizedUsd;
  const total = realized == null && unrealized == null ? null : (realized ?? 0) + (unrealized ?? 0);

  const withRealized = pnl.tokens.filter((t) => t.realizedUsd != null && Math.abs(t.realizedUsd) >= 1);
  const best = [...withRealized].sort((a, b) => (b.realizedUsd ?? 0) - (a.realizedUsd ?? 0)).filter((t) => (t.realizedUsd ?? 0) > 0).slice(0, 3);
  const worst = [...withRealized].sort((a, b) => (a.realizedUsd ?? 0) - (b.realizedUsd ?? 0)).filter((t) => (t.realizedUsd ?? 0) < 0).slice(0, 3);

  return (
    <section className="rounded-3xl border border-border bg-surface/80 backdrop-blur" aria-label="Profit and loss">
      <button
        type="button"
        onClick={() => writeOpen(!expanded)}
        aria-expanded={expanded}
        aria-controls="pnl-body"
        className="flex min-h-16 w-full items-center gap-3 rounded-3xl p-4 text-left transition hover:bg-border/30 active:scale-[0.995] sm:px-6"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#14f195]/25 to-[#38bdf8]/25">
          <Wallet className="size-4.5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="text-base font-semibold tracking-tight">Profit and loss</span>
            {total != null && <span className={`text-sm font-semibold tabular-nums ${tone(total)}`}>{signed(total)}</span>}
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted">{expanded ? "All-time, from trades CoinGecko tracks for this wallet" : `Realized ${realized == null ? "N/A" : signed(realized)} · Unrealized ${unrealized == null ? "N/A" : signed(unrealized)}`}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-muted">
          <span className="hidden sm:inline">{expanded ? "Hide" : "Show details"}</span>
          <ChevronDown className={`size-5 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`} />
        </span>
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div id="pnl-body" key="body" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22, ease: "easeOut" }} className="overflow-hidden">
            <div className="space-y-4 border-t border-border px-4 pb-5 pt-4 sm:px-6 sm:pb-6">
              {pnl.tokenCount === 0 ? (
                <p className="text-sm text-muted">No trades found for this wallet on Solana yet, so there is no profit or loss to show.</p>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2 sm:gap-3">
                    <Tile label="Realized" value={realized} hint="Locked in by selling" />
                    <Tile label="Unrealized" value={unrealized} hint="On what you still hold" />
                    <Tile label="Total" value={total} hint="Realized + unrealized" />
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <TokenList title="Best trades" icon={<TrendingUp className="size-3.5 text-emerald-400" />} tokens={best} empty="No profitable sells yet." />
                    <TokenList title="Weakest trades" icon={<TrendingDown className="size-3.5 text-rose-400" />} tokens={worst} empty="No losing sells yet." />
                  </div>
                </>
              )}
              <p className="text-xs leading-relaxed text-muted">
                Based on onchain trades CoinGecko can see for this wallet across {pnl.tokenCount} {pnl.tokenCount === 1 ? "token" : "tokens"}. Transfers between your own wallets or trades on venues it does not track can skew the numbers. Information only, not tax or financial advice.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function Tile({ label, value, hint }: { label: string; value: number | null; hint: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-bg/40 p-3 sm:p-4">
      <p className="text-[11px] font-medium uppercase tracking-wider text-muted">{label}</p>
      <p className={`mt-1 truncate text-base font-semibold tabular-nums sm:text-xl ${tone(value)}`}>
        {value == null ? "N/A" : (
          <>
            <span className="sm:hidden">{signedCompact(value)}</span>
            <span className="hidden sm:inline">{signed(value)}</span>
          </>
        )}
      </p>
      <p className="mt-0.5 hidden truncate text-[11px] text-muted sm:block">{hint}</p>
    </div>
  );
}

function TokenList({ title, icon, tokens, empty }: { title: string; icon: React.ReactNode; tokens: WalletPnlToken[]; empty: string }) {
  return (
    <div className="rounded-2xl border border-border bg-bg/40 p-4">
      <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">
        {icon}
        {title}
      </h3>
      {tokens.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="space-y-1">
          {tokens.map((t) => (
            <li key={t.mint}>
              <Link href={`/token/${t.mint}`} className="flex min-h-11 items-center justify-between gap-3 rounded-xl px-2 text-sm transition hover:bg-border/60 active:scale-[0.99]">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{t.symbol}</span>
                  <span className="block truncate text-xs text-muted tabular-nums">
                    {plural(t.buys, "buy", "buys")} · {plural(t.sells, "sell", "sells")}{t.avgBuyUsd ? ` · avg buy ${formatPrice(t.avgBuyUsd)}` : ""}
                  </span>
                </span>
                <span className={`shrink-0 font-medium tabular-nums ${tone(t.realizedUsd)}`}>{t.realizedUsd == null ? "N/A" : signed(t.realizedUsd)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
