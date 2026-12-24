"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Layers } from "lucide-react";
import { createPublicClient, formatEther, http } from "viem";
import {
  ELYSIUM_MAINNET,
  HYPERCORE_ASSETS,
  liveSource,
  type AccountResponse,
  type HyperCoreResponse,
  type PricesResponse,
  type WalletBalances,
  type WalletHolding,
} from "@/lib/elysium/chains";
import { formatPct, formatTokenPrice, formatUsd } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { ImageShareDialog } from "@/components/share/image-share-dialog";
import { ShareCardButton } from "@/components/share/share-card-button";
import { AlertBell } from "./alert-bell";
import { SourceBadge } from "./source-badge";

const rpc = createPublicClient({ transport: http(ELYSIUM_MAINNET.rpc) });
const num = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });

function Row({ h }: { h: WalletHolding }) {
  const canAlert = h.tokenType !== "native" && h.priceUsd != null;
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-white/[0.03]">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-cyan-300 to-indigo-400 text-sm font-semibold text-black shadow-[0_0_0_3px_rgba(255,255,255,0.05)]">{h.symbol.slice(0, 1).toUpperCase()}</span>
        <div className="min-w-0">
          <p className="truncate font-medium">{h.symbol}</p>
          <p className="truncate text-xs text-muted">
            {num.format(h.balance)} · {h.priceUsd != null ? formatTokenPrice(h.priceUsd) : "no CoinGecko price"}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="text-right">
          <p className="font-medium tabular-nums">{h.valueUsd != null ? formatUsd(h.valueUsd) : "N/A"}</p>
          {h.change24h != null && <p className={`text-xs tabular-nums ${h.change24h >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{formatPct(h.change24h)}</p>}
        </div>
        {canAlert ? (
          <AlertBell token={{ network: "elysium", address: h.address, symbol: h.symbol, name: h.name, logo: null, priceUsd: h.priceUsd, liquidityUsd: h.liquidityUsd }} />
        ) : (
          <span className="size-9 shrink-0" aria-hidden />
        )}
      </div>
    </li>
  );
}

/**
 * Portfolio for an Elysium address. Holdings and values come from CoinGecko's on-chain wallet balances
 * (native HYPE and every ERC-20). If that endpoint is unavailable, native HYPE is read from the RPC and
 * valued with CoinGecko's HYPE price. HyperCore exposure is read from the precompiles and valued at their mark.
 */
export function PortfolioCard({ address, prices, hypercore }: { address: `0x${string}`; prices?: PricesResponse; hypercore?: HyperCoreResponse }) {
  const balances = useApi<{ error?: string } & Partial<WalletBalances>>(`/api/elysium/portfolio?address=${address}`, { refreshMs: 30_000 });
  const account = useApi<AccountResponse>(`/api/elysium/account?address=${address}`, { refreshMs: 15_000 });
  const cgHype = prices?.prices["hyperliquid"];

  // Fallback: native HYPE straight from the RPC when CoinGecko's wallet endpoint cannot answer.
  const [rpcHype, setRpcHype] = useState<number | null>(null);
  const needFallback = !!balances.error && !balances.data;
  useEffect(() => {
    if (!needFallback) return;
    let alive = true;
    const load = () => rpc.getBalance({ address }).then((wei) => alive && setRpcHype(Number(formatEther(wei)))).catch(() => undefined);
    void load();
    const id = setInterval(() => document.visibilityState === "visible" && void load(), 15_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [needFallback, address]);

  const holdings: WalletHolding[] = useMemo(() => {
    if (balances.data?.holdings) return balances.data.holdings;
    if (rpcHype != null && cgHype) {
      return [{ address: "native", tokenType: "native", symbol: "HYPE", name: "Hyperliquid", decimals: 18, coinId: "hyperliquid", balance: rpcHype, priceUsd: cgHype.usd, valueUsd: rpcHype * cgHype.usd, change24h: cgHype.change24h, liquidityUsd: null }];
    }
    return [];
  }, [balances.data, rpcHype, cgHype]);

  const priced = holdings.filter((h) => h.valueUsd != null);
  const unpriced = holdings.filter((h) => h.valueUsd == null);
  const holdingsUsd = balances.data?.totalUsd ?? priced.reduce((s, h) => s + (h.valueUsd ?? 0), 0);
  const cash = account.data?.withdrawableUsd ?? null;
  const total = holdingsUsd + (cash ?? 0);
  const delta = priced.reduce((s, h) => (h.change24h != null && h.valueUsd != null ? s + (h.valueUsd - h.valueUsd / (1 + h.change24h / 100)) : s), 0);
  const deltaPct = total > 0 && delta !== 0 ? (delta / (total - delta)) * 100 : null;
  const up = (deltaPct ?? 0) >= 0;
  const loading = !balances.data && !balances.error && rpcHype == null;

  const [shareOpen, setShareOpen] = useState(false);
  const [showBalance, setShowBalance] = useState(false); // private by default
  const sharePath = useMemo(() => {
    const p = new URLSearchParams();
    if (showBalance) p.set("v", String(Math.round(total)));
    if (deltaPct != null) p.set("c", deltaPct.toFixed(2));
    const base = priced.reduce((sum, h) => sum + (h.valueUsd ?? 0), 0);
    p.set("h", priced.slice(0, 5).map((h) => `${h.symbol.replace(/[^A-Za-z0-9]/g, "").slice(0, 8)}:${base > 0 ? (((h.valueUsd ?? 0) / base) * 100).toFixed(1) : "0"}`).join(","));
    p.set("a", `${address.slice(0, 6)}…${address.slice(-4)}`);
    return `/api/share/elysium-portfolio?${p.toString()}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showBalance, total, deltaPct, address, balances.data, rpcHype]);

  const live = liveSource(hypercore);
  const marks = new Map(live?.perps.map((p) => [p.coin as string, p.mark]) ?? []);
  const positions = (account.data?.positions ?? []).map((p) => {
    const mark = marks.get(p.coin);
    return { ...p, mark, notional: mark != null ? Math.abs(p.size) * mark : null };
  });
  const exposure = positions.reduce((sum, p) => sum + (p.notional ?? 0), 0);
  const coreBadge = live?.source.native ? "elysium" : "hyperevm";

  return (
    <section className="relative overflow-hidden rounded-3xl border border-border bg-surface/80 p-5 backdrop-blur sm:p-6" aria-label="Portfolio">
      <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 size-64 rounded-full bg-cyan-400/10 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-16 size-56 rounded-full bg-indigo-500/10 blur-3xl" />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Portfolio value</p>
          <p className="mt-1 bg-gradient-to-b from-white to-white/75 bg-clip-text text-4xl font-semibold tracking-tight text-transparent tabular-nums sm:text-5xl">
            {loading ? <span className="inline-block h-10 w-44 animate-pulse rounded-lg bg-border/60 align-middle" /> : formatUsd(total)}
          </p>
          {deltaPct != null && (
            <p className={`mt-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-medium tabular-nums ${up ? "bg-emerald-400/10 text-emerald-400" : "bg-rose-400/10 text-rose-400"}`}>
              {up ? <ArrowUpRight className="size-4" /> : <ArrowDownRight className="size-4" />}
              {formatPct(deltaPct)} <span className="font-normal text-muted">24h</span>
            </p>
          )}
        </div>
        <div className="flex flex-col items-end gap-2">
          <SourceBadge kind="coingecko" />
          {priced.length > 0 && <ShareCardButton onClick={() => setShareOpen(true)} />}
        </div>
      </div>
      <p className="mt-3 text-xs text-muted">
        Valued by CoinGecko. HYPE on Elysium is bridged 1:1 from HyperEVM.
        {needFallback && " CoinGecko's wallet endpoint is unavailable, so only native HYPE is shown."}
      </p>

      {priced.length === 0 && !loading ? (
        <p className="mt-5 rounded-2xl border border-dashed border-border px-4 py-5 text-sm text-muted">
          {balances.error && rpcHype == null ? `Holdings are unavailable right now (${balances.error}).` : "No priced tokens found for this address on Elysium."}
        </p>
      ) : (
        <ul className="mt-5 divide-y divide-border overflow-hidden rounded-2xl border border-border">
          {priced.slice(0, 20).map((h) => (
            <Row key={`${h.address}-${h.symbol}`} h={h} />
          ))}
          <li className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-white/[0.03]">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sky-400/20 text-sm font-semibold text-sky-300">$</span>
              <div>
                <p className="whitespace-nowrap font-medium">HyperCore cash</p>
                <p className="text-xs text-muted">Withdrawable USDC</p>
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              <p className="font-medium tabular-nums">{cash != null ? formatUsd(cash) : account.fetching ? "…" : "N/A"}</p>
              <SourceBadge kind={coreBadge} />
            </div>
          </li>
        </ul>
      )}
      {priced.length > 20 && <p className="mt-2 text-xs text-muted">Showing the 20 largest of {priced.length} priced tokens.</p>}
      {unpriced.length > 0 && (
        <p className="mt-2 text-xs text-muted">
          {unpriced.length} token{unpriced.length === 1 ? "" : "s"} without a CoinGecko price {unpriced.length === 1 ? "is" : "are"} not counted: {unpriced.slice(0, 4).map((h) => h.symbol).join(", ")}
          {unpriced.length > 4 ? "…" : ""}.
        </p>
      )}

      <div className="mt-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-medium"><Layers className="size-4 text-muted" /> HyperCore exposure</h3>
          <SourceBadge kind={coreBadge} />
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
      <ImageShareDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title="Share your Elysium portfolio"
        imagePath={sharePath}
        filename="tailfolio-elysium-portfolio.png"
        ratio={1200 / 630}
        text={`My Elysium portfolio${deltaPct != null ? ` (${deltaPct >= 0 ? "+" : ""}${deltaPct.toFixed(2)}% today)` : ""} on Tailfolio. Powered by CoinGecko API.`}
        linkPath="/elysium"
      >
        <label className="mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border px-4 py-3 text-sm">
          <span>
            Show total balance
            <span className="block text-xs text-muted">Off by default. Only % change and allocation are shown.</span>
          </span>
          <input type="checkbox" checked={showBalance} onChange={(e) => setShowBalance(e.target.checked)} className="size-4 accent-[#14f195]" />
        </label>
      </ImageShareDialog>
    </section>
  );
}
