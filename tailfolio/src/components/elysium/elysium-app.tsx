"use client";

import { useState } from "react";
import Link from "next/link";
import { Database, Radar, Zap } from "lucide-react";
import type { HyperCoreResponse, PricesResponse } from "@/lib/elysium/chains";
import { useEvmWallet } from "@/lib/elysium/use-evm-wallet";
import { useApi } from "@/lib/use-api";
import { HyperCorePanel } from "./hypercore-panel";
import { PortfolioCard } from "./portfolio-card";
import { SourceBadge } from "./source-badge";
import { WalletCard } from "./wallet-card";

export function ElysiumApp() {
  const wallet = useEvmWallet();
  const [preview, setPreview] = useState<`0x${string}` | null>(null);
  const hypercore = useApi<HyperCoreResponse>("/api/elysium/hypercore", { refreshMs: 5_000 });
  const prices = useApi<PricesResponse>("/api/elysium/prices", { refreshMs: 30_000 });
  const address = wallet.address ?? preview;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header>
        <div className="inline-flex rounded-full border border-border bg-surface/70 p-1 text-sm" role="tablist" aria-label="Network">
          <Link href="/" className="rounded-full px-4 py-2 text-muted transition hover:text-fg">Solana</Link>
          <span role="tab" aria-selected className="rounded-full bg-fg px-4 py-2 font-medium text-bg">Elysium</span>
        </div>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Tailfolio on Elysium</h1>
        <p className="mt-2 max-w-2xl text-muted">
          A portfolio for Hyperliquid&apos;s L2. Values come from CoinGecko, and live HyperCore prices come straight from Elysium&apos;s precompiles, so you can see how the two compare.
        </p>
      </header>

      <WalletCard wallet={wallet} preview={preview} onPreview={setPreview} />

      {prices.error && (
        <p className="rounded-2xl border border-amber-300/30 bg-amber-300/10 px-4 py-3 text-sm text-amber-200" role="status">
          CoinGecko prices are unavailable right now ({prices.error}). Precompile reads below still work.
        </p>
      )}

      {address ? (
        <PortfolioCard address={address} prices={prices.data} hypercore={hypercore.data} />
      ) : (
        <section className="rounded-3xl border border-dashed border-border bg-surface/50 p-6 text-center text-sm text-muted">
          Connect a wallet or preview an address to see your holdings and HyperCore positions.
        </section>
      )}

      <HyperCorePanel hypercore={hypercore.data} prices={prices.data} error={!!hypercore.error && !hypercore.data} />

      <section className="rounded-3xl border border-border bg-surface/80 p-5 backdrop-blur sm:p-6" aria-label="Where the data comes from">
        <h2 className="text-lg font-semibold">Where each number comes from</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-border p-4">
            <SourceBadge kind="coingecko" />
            <p className="mt-2 flex items-center gap-2 text-sm font-medium"><Database className="size-4 text-muted" /> What things are worth</p>
            <p className="mt-1 text-sm text-muted">Portfolio valuation and 24h change. Used for the totals and as the market reference for every precompile price.</p>
          </div>
          <div className="rounded-2xl border border-border p-4">
            <SourceBadge kind="elysium" />
            <p className="mt-2 flex items-center gap-2 text-sm font-medium"><Zap className="size-4 text-muted" /> What the venue is quoting</p>
            <p className="mt-1 text-sm text-muted">HyperCore mark, oracle, best bid and offer, account positions and block height, read onchain. Used for exposure and the pricing check.</p>
          </div>
        </div>
        <p className="mt-4 flex items-start gap-2 rounded-2xl bg-border/40 px-4 py-3 text-sm text-muted">
          <Radar className="mt-0.5 size-4 shrink-0" />
          Next on Elysium: Long Tail Radar with CoinGecko on-chain data, price alerts and shareable portfolio cards. The Solana app keeps all of these today.
        </p>
      </section>
    </div>
  );
}
