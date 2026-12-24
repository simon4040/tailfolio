import "server-only";
import { HYPERCORE_ASSETS, type PricesResponse } from "./chains";

/**
 * CoinGecko data for the Elysium side of Tailfolio. Kept apart from the precompile reads on
 * purpose: CoinGecko answers "what is it worth", HyperCore answers "what is the venue quoting
 * right now". The app shows both and the gap between them.
 *
 * Endpoint: GET /simple/price (prices, 24h change). Same env vars as the Solana app.
 */
const BASE = process.env.COINGECKO_API_BASE ?? "https://pro-api.coingecko.com/api/v3";
const HEADER = process.env.COINGECKO_API_HEADER ?? "x-cg-pro-api-key";
const KEY = process.env.COINGECKO_API_KEY;

export async function getElysiumPrices(): Promise<PricesResponse> {
  const ids = HYPERCORE_ASSETS.map((a) => a.coingeckoId).join(",");
  const res = await fetch(`${BASE}/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`, {
    headers: { accept: "application/json", ...(KEY ? { [HEADER]: KEY } : {}) },
    next: { revalidate: 15 },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(res.status === 429 ? "CoinGecko is rate limiting requests. Try again in a minute." : `CoinGecko returned ${res.status}`);
  const json = (await res.json()) as Record<string, { usd?: number; usd_24h_change?: number }>;
  const prices: PricesResponse["prices"] = {};
  for (const [id, v] of Object.entries(json)) {
    if (typeof v.usd === "number") prices[id] = { usd: v.usd, change24h: typeof v.usd_24h_change === "number" ? v.usd_24h_change : null };
  }
  return { generatedAt: Date.now(), prices };
}
