"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, Bell, Radar, Wallet } from "lucide-react";
import type { HyperCoreResponse, PricesResponse } from "@/lib/elysium/chains";
import { useEvmWallet } from "@/lib/elysium/use-evm-wallet";
import { useApi } from "@/lib/use-api";
import { AlertsWatcherMount } from "./alerts-watcher-mount";
import { ElysiumRadar } from "./elysium-radar";
import { ChainSwitch } from "@/components/chain-switch";
import { AlertsPanel } from "./alerts-panel";
import { useElysiumAlerts } from "@/lib/elysium/alerts";
import { PerformanceChart } from "./performance-chart";
import { HyperCorePanel } from "./hypercore-panel";
import { PortfolioCard } from "./portfolio-card";
import { SourceBadge } from "./source-badge";
import { WalletCard } from "./wallet-card";

const TABS = [
  { id: "portfolio", label: "Portfolio", icon: Wallet },
  { id: "radar", label: "Radar", icon: Radar },
  { id: "hypercore", label: "HyperCore", icon: Activity },
  { id: "alerts", label: "Alerts", icon: Bell },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** Bottom navigation for phones, styled like the Solana one. */
function BottomTabs({ tab, onChoose }: { tab: TabId; onChoose: (id: TabId) => void }) {
  const { unreadCount } = useElysiumAlerts();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-bg/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden" aria-label="Sections">
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <li key={id}>
              <button type="button" onClick={() => onChoose(id)} aria-current={active ? "page" : undefined} className={`relative flex w-full flex-col items-center gap-1 py-3 text-[11px] transition-colors active:scale-95 ${active ? "text-fg" : "text-muted"}`}>
                <span className="relative">
                  <Icon className="size-5" strokeWidth={active ? 2.25 : 1.75} aria-hidden />
                  {id === "alerts" && unreadCount > 0 && <span className="absolute -right-2 -top-1.5 grid min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold leading-4 text-white">{unreadCount}</span>}
                </span>
                {label}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function ElysiumApp() {
  const wallet = useEvmWallet();
  const [preview, setPreview] = useState<`0x${string}` | null>(null);
  const [tab, setTab] = useState<TabId>("portfolio");
  const hypercore = useApi<HyperCoreResponse>("/api/elysium/hypercore", { refreshMs: 5_000 });
  const prices = useApi<PricesResponse>("/api/elysium/prices", { refreshMs: 30_000 });
  const address = wallet.address ?? preview;

  // Restore the tab from the URL hash after hydration (links like /elysium#radar work).
  useEffect(() => {
    const h = window.location.hash.replace("#", "");
    if (TABS.some((t) => t.id === h)) setTab(h as TabId);
    // Links like /elysium?preview=0x... (from the Solana home screen) open that address read-only.
    const shared = new URLSearchParams(window.location.search).get("preview");
    if (shared && /^0x[0-9a-fA-F]{40}$/.test(shared)) {
      setPreview(shared as `0x${string}`);
      setTab("portfolio");
    }
  }, []);
  const choose = (id: TabId) => {
    setTab(id);
    window.history.replaceState(null, "", `#${id}`);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <AlertsWatcherMount />
      <header className="relative">
        <div aria-hidden className="pointer-events-none absolute -left-10 top-6 -z-10 size-56 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="flex items-center justify-between gap-3">
          <ChainSwitch />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/25 bg-cyan-300/10 px-2.5 py-1 text-[11px] font-medium text-cyan-200">
            <span className="size-1.5 animate-pulse rounded-full bg-cyan-300" /> Elysium mainnet · chain 99901
          </span>
          <span className="rounded-full border border-border px-2.5 py-1 text-[11px] text-muted">HYPE gas</span>
        </div>
        <h1 className="mt-3 text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">
          Tailfolio on <span className="bg-gradient-to-r from-cyan-300 via-sky-400 to-indigo-400 bg-clip-text text-transparent">Elysium</span>
        </h1>
        <p className="mt-3 max-w-xl text-pretty text-muted">
          Your portfolio and a long-tail radar for Hyperliquid&apos;s L2. CoinGecko sets the values, and HyperCore prices come straight from onchain precompile reads.
        </p>
      </header>

      <nav className="hidden grid-cols-4 gap-1 rounded-2xl border border-border bg-surface/70 p-1 backdrop-blur md:grid" aria-label="Sections">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => choose(id)}
            aria-current={tab === id ? "page" : undefined}
            className={`relative flex min-h-12 items-center justify-center gap-2 rounded-xl text-sm transition-colors active:scale-95 ${tab === id ? "font-medium text-bg" : "text-muted hover:text-fg"}`}
          >
            {tab === id && <motion.span layoutId="ely-tab" className="absolute inset-0 rounded-xl bg-fg shadow-[0_6px_20px_-8px_rgba(103,232,249,0.5)]" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
            <span className="relative inline-flex items-center gap-2"><Icon className="size-4" aria-hidden /> {label}</span>
          </button>
        ))}
      </nav>

      {prices.error && (
        <p className="rounded-2xl border border-amber-300/30 bg-amber-300/10 px-4 py-3 text-sm text-amber-200" role="status">
          CoinGecko prices are unavailable right now ({prices.error}). Precompile reads still work.
        </p>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }} className="space-y-5">
          {tab === "portfolio" && (
        <>
          <WalletCard wallet={wallet} preview={preview} onPreview={setPreview} />
          {address ? (
            <>
              <PortfolioCard address={address} prices={prices.data} hypercore={hypercore.data} />
              <PerformanceChart address={address} />
            </>
          ) : (
            <section className="rounded-3xl border border-dashed border-border bg-surface/50 p-6 text-center text-sm text-muted">
              Connect a wallet or preview an address to see your holdings and HyperCore positions.
            </section>
          )}
        </>
      )}

      {tab === "radar" && <ElysiumRadar />}

      {tab === "alerts" && <AlertsPanel onOpenRadar={() => choose("radar")} />}

      {tab === "hypercore" && (
        <>
          <HyperCorePanel hypercore={hypercore.data} prices={prices.data} error={!!hypercore.error && !hypercore.data} />
          <section className="rounded-3xl border border-border bg-surface/80 p-5 backdrop-blur sm:p-6" aria-label="Where the data comes from">
            <h2 className="text-lg font-semibold">Where each number comes from</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-border p-4">
                <SourceBadge kind="coingecko" />
                <p className="mt-2 text-sm font-medium">What things are worth</p>
                <p className="mt-1 text-sm text-muted">Holdings, valuation, 24h change and the Radar. Also the market reference for every precompile price.</p>
              </div>
              <div className="rounded-2xl border border-border p-4">
                <SourceBadge kind="elysium" />
                <p className="mt-2 text-sm font-medium">What the venue is quoting</p>
                <p className="mt-1 text-sm text-muted">HyperCore mark, oracle, best bid and offer, account positions and block height, read onchain. Used for exposure and the pricing check.</p>
              </div>
            </div>
          </section>
        </>
      )}
        </motion.div>
      </AnimatePresence>
      <BottomTabs tab={tab} onChoose={choose} />
    </div>
  );
}
