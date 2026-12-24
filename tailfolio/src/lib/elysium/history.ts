import "server-only";
import type { HistoryResponse, WalletBalances } from "./chains";

/**
 * Estimated portfolio value over time: today's balances priced with each token's historical prices.
 * Endpoint: GET /coins/{id}/market_chart (for holdings that have a CoinGecko coin id).
 * It is an estimate (past balances are not known), and the response says how much of the value it covers.
 */
const BASE = process.env.COINGECKO_API_BASE ?? "https://pro-api.coingecko.com/api/v3";
const HEADER = process.env.COINGECKO_API_HEADER ?? "x-cg-pro-api-key";
const KEY = process.env.COINGECKO_API_KEY;

async function chart(coinId: string, days: number): Promise<[number, number][]> {
  const res = await fetch(`${BASE}/coins/${encodeURIComponent(coinId)}/market_chart?vs_currency=usd&days=${days}`, {
    headers: { accept: "application/json", ...(KEY ? { [HEADER]: KEY } : {}) },
    next: { revalidate: 300 },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`market_chart ${res.status}`);
  return ((await res.json()) as { prices: [number, number][] }).prices;
}

export async function getPortfolioHistory(balances: WalletBalances, days: number): Promise<HistoryResponse> {
  const total = balances.holdings.reduce((s, h) => s + (h.valueUsd ?? 0), 0);
  // Same coin can appear twice (for example native and wrapped), so group by coin id.
  const byCoin = new Map<string, number>();
  for (const h of balances.holdings) {
    if (h.coinId && h.valueUsd != null) byCoin.set(h.coinId, (byCoin.get(h.coinId) ?? 0) + h.balance);
  }
  const top = [...byCoin.entries()]
    .map(([id, qty]) => ({ id, qty, value: balances.holdings.filter((h) => h.coinId === id).reduce((s, h) => s + (h.valueUsd ?? 0), 0) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);
  const settled = await Promise.allSettled(top.map((t) => chart(t.id, days)));

  // Bucket every series to a common time grid so the sums line up.
  const bucketMs = days <= 1 ? 600_000 : days <= 7 ? 3_600_000 : 14_400_000;
  const sums = new Map<number, number>();
  const used: string[] = [];
  let covered = 0;
  settled.forEach((s, i) => {
    const t = top[i];
    if (!t || s.status !== "fulfilled" || s.value.length < 2) return;
    used.push(t.id);
    covered += t.value;
    // Forward-fill each series onto the grid.
    const grid = new Map<number, number>();
    for (const [ts, price] of s.value) grid.set(Math.floor(ts / bucketMs) * bucketMs, price);
    let last = s.value[0]?.[1] ?? 0;
    const starts = [...grid.keys()].sort((a, b) => a - b);
    for (const k of starts) {
      last = grid.get(k) ?? last;
      sums.set(k, (sums.get(k) ?? 0) + last * t.qty);
    }
  });
  const points = [...sums.entries()].sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ t, v }));
  return { generatedAt: Date.now(), days, points, coverage: total > 0 ? Math.min(1, covered / total) : 0, tokensUsed: used };
}
