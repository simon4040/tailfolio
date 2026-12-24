"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, Radar, Wallet } from "lucide-react";
import type { HyperCoreResponse, PricesResponse } from "@/lib/elysium/chains";
import { useEvmWallet } from "@/lib/elysium/use-evm-wallet";
import { useApi } from "@/lib/use-api";
import { AlertsWatcherMount } from "./alerts-watcher-mount";
import { ElysiumRadar } from "./elysium-radar";
import { NotificationCenter } from "./notification-center";
import { PerformanceChart } from "./performance-chart";
import { HyperCorePanel } from "./hypercore-panel";
import { PortfolioCard } from "./portfolio-card";
import { SourceBadge } from "./source-badge";
import { WalletCard } from "./wallet-card";

const TABS = [
  { id: "portfolio", label: "Portfolio", icon: Wallet },
  { id: "radar", label: "Radar", icon: Radar },
  { id: "hypercore", label: "HyperCore", icon: Activity },
] as const;
type TabId = (typeof TABS)[number]["id"];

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
      <header>
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex rounded-full border border-border bg-surface/70 p-1 text-sm" role="tablist" aria-label="Network">
            <Link href="/" className="rounded-full px-4 py-2 text-muted transition hover:text-fg">Solana</Link>
            <span role="tab" aria-selected className="rounded-full bg-fg px-4 py-2 font-medium text-bg">Elysium</span>
          </div>
          <NotificationCenter />
        </div>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Tailfolio on Elysium</h1>
        <p className="mt-2 max-w-2xl text-muted">
          A portfolio and long-tail radar for Hyperliquid&apos;s L2. Values come from CoinGecko, and live HyperCore prices come from the chain&apos;s precompile reads, so you can see how the two compare.
        </p>
      </header>

      <nav className="grid grid-cols-3 gap-1 rounded-2xl border border-border bg-surface/70 p-1 backdrop-blur" aria-label="Sections">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => choose(id)}
            aria-current={tab === id ? "page" : undefined}
            className={`flex min-h-12 items-center justify-center gap-2 rounded-xl text-sm transition active:scale-95 ${tab === id ? "bg-fg font-medium text-bg" : "text-muted hover:text-fg"}`}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </button>
        ))}
      </nav>

      {prices.error && (
        <p className="rounded-2xl border border-amber-300/30 bg-amber-300/10 px-4 py-3 text-sm text-amber-200" role="status">
          CoinGecko prices are unavailable right now ({prices.error}). Precompile reads still work.
        </p>
      )}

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
    </div>
  );
}
