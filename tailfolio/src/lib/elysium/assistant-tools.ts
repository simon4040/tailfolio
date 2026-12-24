import "server-only";
import { HYPERCORE_ASSETS, liveSource, type RadarFeed, type RadarNetwork } from "./chains";
import { readAccount, readAllSources } from "./hypercore";
import { getElysiumPrices } from "./prices";
import { getWalletBalances } from "./portfolio";
import { getEvmRadar } from "./radar";
import { ageInHours } from "@/lib/format";

/** Tools for the Elysium assistant. Each one reads CoinGecko or the HyperCore precompiles, never memory. */
export const ELYSIUM_TOOLS = [
  {
    name: "get_elysium_portfolio",
    description:
      "The connected EVM wallet's holdings on Elysium (every token with CoinGecko price, value and 24h change) plus its HyperCore cash and perp positions read from the precompiles. Use for any question about 'my portfolio', balances, movers or exposure.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_hypercore_prices",
    description:
      "HyperCore mark, oracle and best bid/ask for HYPE, BTC, ETH and SOL, read through the EL1Read or L1Read precompile, next to CoinGecko's price and the gap in basis points. Use for pricing checks, spreads, thin books and 'is the venue in line with the market'.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "get_elysium_radar",
    description:
      "Long Tail Radar from CoinGecko on-chain pool data for Elysium or HyperEVM. Use for discovery: trending, new pools, high volume, with optional filters.",
    input_schema: {
      type: "object",
      properties: {
        network: { type: "string", enum: ["elysium", "hyperevm"], description: "Default hyperevm if elysium returns nothing" },
        feed: { type: "string", enum: ["trending", "new", "volume"] },
        max_market_cap_usd: { type: "number" },
        min_liquidity_usd: { type: "number" },
        min_volume_24h_usd: { type: "number" },
        max_age_hours: { type: "number" },
        limit: { type: "number", description: "Default 8, max 15" },
      },
    },
  },
] as const;

const round = (n: number | null | undefined, d = 2) => (n == null || !Number.isFinite(n) ? null : Number(n.toFixed(d)));

export async function runElysiumTool(name: string, input: Record<string, unknown>, ctx: { address: `0x${string}` | null }): Promise<unknown> {
  switch (name) {
    case "get_elysium_portfolio": {
      if (!ctx.address) return { error: "No EVM wallet is connected. Ask the user to connect a wallet or preview an address on the Portfolio tab." };
      const [balances, account] = await Promise.allSettled([getWalletBalances(ctx.address), readAccount(ctx.address)]);
      const holdings = balances.status === "fulfilled" ? balances.value : null;
      return {
        source: "CoinGecko API (on-chain wallet balances) and HyperCore precompile reads",
        wallet: `${ctx.address.slice(0, 6)}…${ctx.address.slice(-4)}`,
        holdings: holdings
          ? {
              totalUsd: round(holdings.totalUsd),
              top: holdings.holdings.slice(0, 15).map((h) => ({ symbol: h.symbol, balance: round(h.balance, 4), priceUsd: h.priceUsd, valueUsd: round(h.valueUsd), change24hPct: round(h.change24h) })),
              unpricedTokens: holdings.holdings.filter((h) => h.valueUsd == null).length,
            }
          : { error: balances.status === "rejected" ? String((balances.reason as Error).message) : "unavailable" },
        hypercore:
          account.status === "fulfilled"
            ? { source: account.value.sourceId, withdrawableUsd: round(account.value.withdrawableUsd), positions: account.value.positions.map((p) => ({ coin: p.coin, size: p.size, leverage: p.leverage, entryNotionalUsd: round(p.entryNotionalUsd) })) }
            : { error: "HyperCore account reads unavailable" },
      };
    }

    case "get_hypercore_prices": {
      const [sources, prices] = await Promise.all([readAllSources(false), getElysiumPrices().catch(() => null)]);
      const live = liveSource({ generatedAt: Date.now(), sources });
      return {
        source: live ? `${live.source.label} (chain ${live.source.chainId})` : "no precompile source answered",
        elysiumNativePrecompile: sources.find((s) => s.source.id === "elysium-mainnet")?.status ?? "unknown",
        hypercoreBlock: live?.hypercoreBlock ?? null,
        assets: HYPERCORE_ASSETS.map((a) => {
          const p = live?.perps.find((x) => x.coin === a.coin);
          const cg = prices?.prices[a.coingeckoId]?.usd;
          const gap = p?.mark != null && cg ? ((p.mark / cg - 1) * 10_000) : null;
          return { coin: a.coin, hypercoreMark: round(p?.mark, 4), oracle: round(p?.oracle, 4), spreadBps: round(p?.spreadBps, 1), coingeckoUsd: cg ?? null, gapBpsVsCoingecko: round(gap, 0) };
        }),
      };
    }

    case "get_elysium_radar": {
      const network: RadarNetwork = input.network === "elysium" ? "elysium" : "hyperevm";
      const feed: RadarFeed = input.feed === "new" || input.feed === "volume" ? input.feed : "trending";
      const num = (k: string) => (typeof input[k] === "number" && Number.isFinite(input[k]) ? (input[k] as number) : null);
      const maxCap = num("max_market_cap_usd"), minLiq = num("min_liquidity_usd"), minVol = num("min_volume_24h_usd"), maxAge = num("max_age_hours");
      const limit = Math.min(15, Math.max(1, num("limit") ?? 8));
      let tokens = await getEvmRadar(network, feed);
      tokens = tokens.filter((t) => {
        const cap = t.marketCapUsd ?? t.fdvUsd;
        if (maxCap != null && (cap == null || cap > maxCap)) return false;
        if (minLiq != null && t.liquidityUsd < minLiq) return false;
        if (minVol != null && t.volume24h < minVol) return false;
        if (maxAge != null && (!t.createdAt || ageInHours(t.createdAt) > maxAge)) return false;
        return true;
      });
      return {
        source: "CoinGecko API (on-chain pools)",
        network,
        feed,
        count: tokens.length,
        tokens: tokens.slice(0, limit).map((t) => ({ symbol: t.symbol, name: t.name, priceUsd: t.priceUsd, change24hPct: round(t.change24h), volume24hUsd: round(t.volume24h, 0), liquidityUsd: round(t.liquidityUsd, 0), marketCapUsd: round(t.marketCapUsd ?? t.fdvUsd, 0), ageHours: t.createdAt ? round(ageInHours(t.createdAt), 0) : null, dex: t.dex })),
        note: tokens.length === 0 && network === "elysium" ? "CoinGecko lists few or no Elysium pools yet. Try hyperevm." : undefined,
      };
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}
