import "server-only";
import type { WalletBalances, WalletHolding } from "./chains";

/**
 * Holdings for an Elysium address from CoinGecko's on-chain wallet data.
 * Endpoint: GET /onchain/wallets/{address}/balances?networks=elysium (Analyst plan and above).
 * It returns native HYPE and every ERC-20 with price, value and 24h change, so Tailfolio does not
 * need a hand-made token list.
 */
const BASE = process.env.COINGECKO_API_BASE ?? "https://pro-api.coingecko.com/api/v3";
const HEADER = process.env.COINGECKO_API_HEADER ?? "x-cg-pro-api-key";
const KEY = process.env.COINGECKO_API_KEY;

const num = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

interface BalanceRow {
  address: string;
  token_type: string;
  name?: string;
  symbol?: string;
  decimals?: number;
  coingecko_coin_id?: string | null;
  balance_raw?: string;
  balance?: string | null;
  price_usd?: string | null;
  value_usd?: string | null;
  h24_price_change_percentage?: string | null;
  total_reserve_in_usd?: string | null;
}

export async function getWalletBalances(address: string, network = "elysium"): Promise<WalletBalances> {
  const res = await fetch(`${BASE}/onchain/wallets/${address}/balances?networks=${network}&per_page=100&sort=value_usd_desc`, {
    headers: { accept: "application/json", ...(KEY ? { [HEADER]: KEY } : {}) },
    next: { revalidate: 30 },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(res.status === 429 ? "CoinGecko is rate limiting requests." : `CoinGecko returned ${res.status}`);
  const json = (await res.json()) as { data?: { attributes?: { total_value_usd?: string; balances?: BalanceRow[] } } };
  const attr = json.data?.attributes;
  const holdings: WalletHolding[] = (attr?.balances ?? []).map((b) => {
    const decimals = b.decimals ?? 18;
    const balance = num(b.balance) ?? (b.balance_raw ? Number(b.balance_raw) / 10 ** decimals : 0);
    return {
      address: b.address,
      tokenType: b.token_type,
      symbol: b.symbol ?? "?",
      name: b.name ?? b.symbol ?? "Unknown token",
      decimals,
      coinId: b.coingecko_coin_id ?? null,
      balance,
      priceUsd: num(b.price_usd),
      valueUsd: num(b.value_usd),
      change24h: num(b.h24_price_change_percentage),
      liquidityUsd: num(b.total_reserve_in_usd),
    };
  });
  return { generatedAt: Date.now(), network, totalUsd: num(attr?.total_value_usd) ?? holdings.reduce((s, h) => s + (h.valueUsd ?? 0), 0), holdings };
}
