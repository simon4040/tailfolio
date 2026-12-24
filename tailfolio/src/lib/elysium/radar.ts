import "server-only";
import type { EvmToken, RadarFeed, RadarNetwork } from "./chains";

/**
 * Long Tail Radar data for the EVM side, from CoinGecko's on-chain pools.
 *   trending: GET /onchain/networks/{network}/trending_pools
 *   new:      GET /onchain/networks/{network}/new_pools
 *   volume:   GET /onchain/networks/{network}/pools (sorted by 24h volume)
 * `elysium` is Elysium itself; `hyperevm` is the settlement chain with the deepest Hyperliquid-side token markets.
 */
const BASE = process.env.COINGECKO_API_BASE ?? "https://pro-api.coingecko.com/api/v3";
const HEADER = process.env.COINGECKO_API_HEADER ?? "x-cg-pro-api-key";
const KEY = process.env.COINGECKO_API_KEY;

/** Majors and stables are not "long tail", so discovery feeds hide them. */
const HIDDEN = new Set(["HYPE", "WHYPE", "USDC", "USDT", "USDT0", "USDE", "USDHL", "USDH", "DAI", "WETH", "ETH", "WBTC", "UBTC", "UETH", "USOL", "BTC"]);

const num = (v: string | null | undefined): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

interface PoolAttr {
  address: string;
  name?: string;
  pool_created_at?: string | null;
  base_token_price_usd?: string | null;
  fdv_usd?: string | null;
  market_cap_usd?: string | null;
  reserve_in_usd?: string | null;
  price_change_percentage?: Record<string, string | null>;
  volume_usd?: Record<string, string | null>;
}
interface Pool {
  id: string;
  attributes: PoolAttr;
  relationships?: { base_token?: { data?: { id: string } }; dex?: { data?: { id: string } } };
}
interface Included {
  id: string;
  type: string;
  attributes: { address?: string; name: string; symbol?: string; image_url?: string | null };
}
interface PoolsResponse {
  data: Pool[];
  included?: Included[];
}

async function cg<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { accept: "application/json", ...(KEY ? { [HEADER]: KEY } : {}) },
    next: { revalidate: 60 },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(res.status === 429 ? "CoinGecko is rate limiting requests." : `CoinGecko returned ${res.status}`);
  return (await res.json()) as T;
}

const path = (network: RadarNetwork, feed: RadarFeed, page: number) =>
  feed === "trending"
    ? `/onchain/networks/${network}/trending_pools?include=base_token,dex&duration=24h&page=${page}`
    : feed === "new"
      ? `/onchain/networks/${network}/new_pools?include=base_token,dex&page=${page}`
      : `/onchain/networks/${network}/pools?include=base_token,dex&sort=h24_volume_usd_desc&page=${page}`;

export async function getEvmRadar(network: RadarNetwork, feed: RadarFeed): Promise<EvmToken[]> {
  const settled = await Promise.allSettled([1, 2, 3].map((p) => cg<PoolsResponse>(path(network, feed, p))));
  const pages = settled.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
  if (pages.length === 0) {
    const failure = settled.find((s): s is PromiseRejectedResult => s.status === "rejected");
    throw failure?.reason ?? new Error("No data");
  }
  const included = new Map<string, Included>();
  for (const page of pages) for (const t of page.included ?? []) included.set(t.id, t);

  const seen = new Set<string>();
  const out: EvmToken[] = [];
  for (const page of pages) {
    for (const pool of page.data) {
      const a = pool.attributes;
      const token = included.get(pool.relationships?.base_token?.data?.id ?? "");
      const price = num(a.base_token_price_usd);
      const address = token?.attributes.address;
      const symbol = token?.attributes.symbol;
      if (!token || !address || !symbol || price == null || price <= 0) continue;
      if (HIDDEN.has(symbol.toUpperCase()) || seen.has(address.toLowerCase())) continue;
      seen.add(address.toLowerCase());
      const image = token.attributes.image_url;
      out.push({
        address,
        symbol,
        name: token.attributes.name,
        logo: image && image !== "missing.png" ? image : null,
        priceUsd: price,
        change24h: num(a.price_change_percentage?.h24),
        volume24h: num(a.volume_usd?.h24) ?? 0,
        liquidityUsd: num(a.reserve_in_usd) ?? 0,
        fdvUsd: num(a.fdv_usd),
        marketCapUsd: num(a.market_cap_usd),
        createdAt: a.pool_created_at ?? null,
        poolAddress: a.address,
        dex: included.get(pool.relationships?.dex?.data?.id ?? "")?.attributes.name ?? null,
      });
    }
  }
  return out;
}
