import "server-only";
import type { QuotesResponse, RadarNetwork, TokenQuote } from "./chains";

/**
 * Current price and pool liquidity for specific tokens, used to check alerts.
 * Endpoint: GET /onchain/networks/{network}/tokens/multi/{addresses} (up to 30 per call).
 */
const BASE = process.env.COINGECKO_API_BASE ?? "https://pro-api.coingecko.com/api/v3";
const HEADER = process.env.COINGECKO_API_HEADER ?? "x-cg-pro-api-key";
const KEY = process.env.COINGECKO_API_KEY;

const num = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export async function getQuotes(network: RadarNetwork, addresses: string[]): Promise<QuotesResponse> {
  const list = [...new Set(addresses)].slice(0, 30);
  const res = await fetch(`${BASE}/onchain/networks/${network}/tokens/multi/${list.join(",")}`, {
    headers: { accept: "application/json", ...(KEY ? { [HEADER]: KEY } : {}) },
    next: { revalidate: 20 },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(res.status === 429 ? "CoinGecko is rate limiting requests." : `CoinGecko returned ${res.status}`);
  const json = (await res.json()) as { data?: { attributes: { address: string; price_usd?: string | null; total_reserve_in_usd?: string | null } }[] };
  const quotes: TokenQuote[] = (json.data ?? []).map((d) => ({
    address: d.attributes.address,
    priceUsd: num(d.attributes.price_usd),
    liquidityUsd: num(d.attributes.total_reserve_in_usd),
  }));
  return { generatedAt: Date.now(), network, quotes };
}
