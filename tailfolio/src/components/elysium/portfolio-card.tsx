"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Layers } from "lucide-react";
import { createPublicClient, formatEther, http } from "viem";
import { ELYSIUM_TESTNET, HYPERCORE_ASSETS, type AccountResponse, type HyperCoreResponse, type PricesResponse } from "@/lib/elysium/chains";
import { formatPct, formatUsd } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { SourceBadge } from "./source-badge";

const rpc = createPublicClient({ transport: http(ELYSIUM_TESTNET.rpc) });
const num = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });

/**
 * Portfolio for an Elysium address: native HYPE valued with CoinGecko, plus the account's
 * HyperCore perp exposure valued at the Elysium precompile mark. Each number carries the
 * badge of the source it came from.
 */
export function PortfolioCard({
  address,
  prices,
  hypercore,
}: {
  address: `0x${string}`;
  prices?: PricesResponse;
  hypercore?: HyperCoreResponse;
}) {
  const [hype, setHype] = useState<number | null>(null);
  const [balanceError, setBalanceError] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      rpc
        .getBalance({ address })
        .then((wei) => {
          if (alive) {
            setHype(Number(formatEther(wei)));
            setBalanceError(false);
          }
        })
        .catch(() => alive && setBalanceError(true));
    setHype(null);
    void load();
    const id = setInterval(() => document.visibilityState === "visible" && void load(), 15_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [address]);

  const account = useApi<AccountResponse>(`/api/elysium/account?address=${address}`, { refreshMs: 15_000 });
  const cg = prices?.prices["hyperliquid"];
  const elysium = hypercore?.sources.find((s) => s.source.id === "elysium-testnet");
  const markOf = (coin: string) => elysium?.perps.find((p) => p.coin === coin)?.mark;

  const hypeValue = hype != null && cg ? hype * cg.usd : null;
  const cash = account.data?.withdrawableUsd ?? null;
  const total = (hypeValue ?? 0) + (cash ?? 0);
  const hypeDelta = hypeValue != null && cg?.change24h != null ? hypeValue - hypeValue / (1 + cg.change24h / 100) : null;
  const deltaPct = total > 0 && hypeDelta != null ? (hypeDelta / (total - hypeDelta)) * 100 : null;

  const positions = useMemo(
    () =>
      (account.data?.positions ?? []).map((p) => {
        const mark = markOf(p.coin);
        return { ...p, mark, notional: mark != null ? Math.abs(p.size) * mark : null };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [account.data, elysium],
  );
  const exposure = positions.reduce((sum, p) => sum + (p.notional ?? 0), 0);
  const up = (deltaPct ?? 0) >= 0;

  return (
    <section className="rounded-3xl border border-border bg-surface/80 p-5 backdrop-blur sm:p-6" aria-label="Portfolio">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Portfolio value</p>
          <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">{hype == null && !balanceError ? <span className="inline-block h-10 w-44 animate-pulse rounded-lg bg-border/60 align-middle" /> : formatUsd(total)}</p>
          {deltaPct != null && (
            <p className={`mt-2 inline-flex items-center gap-1 text-sm font-medium tabular-nums ${up ? "text-emerald-400" : "text-rose-400"}`}>
              {up ? <ArrowUpRight className="size-4" /> : <ArrowDownRight className="size-4" />}
              {formatPct(deltaPct)} <span className="font-normal text-muted">24h</span>
            </p>
          )}
        </div>
        <SourceBadge kind="coingecko" />
      </div>
      <p className="mt-3 text-xs text-muted">
        Testnet HYPE has no market value. It is valued at the live mainnet price from CoinGecko so you can see how valuation works.
      </p>

      <ul className="mt-5 divide-y divide-border overflow-hidden rounded-2xl border border-border">
        <li className="flex items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-emerald-400 to-sky-400 text-sm font-semibold text-black">H</span>
            <div className="min-w-0">
              <p className="font-medium">HYPE</p>
              <p className="truncate text-xs text-muted">{hype == null ? (balanceError ? "Balance unavailable" : "Loading…") : `${num.format(hype)} · ${cg ? formatUsd(cg.usd) : "price loading"}`}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-medium tabular-nums">{hypeValue != null ? formatUsd(hypeValue) : "N/A"}</p>
            {cg?.change24h != null && <p className={`text-xs tabular-nums ${cg.change24h >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{formatPct(cg.change24h)}</p>}
          </div>
        </li>
        <li className="flex items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sky-400/20 text-sm font-semibold text-sky-300">$</span>
            <div>
              <p className="font-medium">HyperCore withdrawable</p>
              <p className="text-xs text-muted">USDC, from the withdrawable precompile</p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <p className="font-medium tabular-nums">{cash != null ? formatUsd(cash) : account.fetching ? "…" : "N/A"}</p>
            <SourceBadge kind="elysium" />
          </div>
        </li>
      </ul>

      <div className="mt-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-medium"><Layers className="size-4 text-muted" /> HyperCore exposure</h3>
          <SourceBadge kind="elysium" />
        </div>
        {positions.length === 0 ? (
          <p className="mt-2 rounded-2xl border border-dashed border-border px-4 py-4 text-sm text-muted">
            {account.error ? "HyperCore account reads are unavailable right now." : "No open HyperCore perp positions for this address in HYPE, BTC, ETH or SOL."}
          </p>
        ) : (
          <>
            <ul className="mt-2 divide-y divide-border overflow-hidden rounded-2xl border border-border">
              {positions.map((p) => {
                const meta = HYPERCORE_ASSETS.find((a) => a.coin === p.coin);
                return (
                  <li key={p.coin} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="font-medium">{p.coin} <span className={`ml-1 rounded px-1.5 py-0.5 text-[10px] ${p.size > 0 ? "bg-emerald-400/15 text-emerald-300" : "bg-rose-400/15 text-rose-300"}`}>{p.size > 0 ? "LONG" : "SHORT"} {p.leverage}x</span></p>
                      <p className="text-xs text-muted">{num.format(Math.abs(p.size))} {meta?.coin} · entry {formatUsd(p.entryNotionalUsd)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium tabular-nums">{p.notional != null ? formatUsd(p.notional) : "N/A"}</p>
                      <p className="text-xs text-muted">at mark {p.mark != null ? formatUsd(p.mark) : "N/A"}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-xs text-muted">Exposure at precompile mark: <span className="tabular-nums text-fg">{formatUsd(exposure)}</span>. Not included in the portfolio value above.</p>
          </>
        )}
      </div>
    </section>
  );
}
