import "server-only";
import { getSolPrice, getTokenMeta, getTokenPrices } from "@/lib/coingecko";
import type { Holding, PortfolioResponse } from "@/lib/types";

export const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const RPC = process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";
const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const WSOL = "So11111111111111111111111111111111111111112";
const SOL_LOGO = "/brand/solana.svg";

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
  });
  const json = (await res.json()) as { result?: T; error?: { message: string } };
  if (json.error || json.result === undefined) throw new Error(json.error?.message ?? "RPC error");
  return json.result;
}

interface ParsedAccounts {
  value: { account: { data: { parsed: { info: { mint: string; tokenAmount: { uiAmount: number | null } } } } } }[];
}

async function tokenBalances(owner: string): Promise<Map<string, number>> {
  const balances = new Map<string, number>();
  const programs = [TOKEN_PROGRAM, TOKEN_2022_PROGRAM]; // Token-2022 covers most tokenized stocks
  const results = await Promise.all(
    programs.map((programId) =>
      rpc<ParsedAccounts>("getTokenAccountsByOwner", [owner, { programId }, { encoding: "jsonParsed" }]),
    ),
  );
  for (const r of results) {
    for (const { account } of r.value) {
      const { mint, tokenAmount } = account.data.parsed.info;
      const amount = tokenAmount.uiAmount ?? 0;
      if (amount > 0) balances.set(mint, (balances.get(mint) ?? 0) + amount);
    }
  }
  return balances;
}

export async function getPortfolio(address: string): Promise<PortfolioResponse> {
  const [lamports, balances, sol] = await Promise.all([
    rpc<{ value: number }>("getBalance", [address]),
    tokenBalances(address),
    getSolPrice(),
  ]);

  const mints = [...balances.keys()].filter((m) => m !== WSOL);
  const [prices, meta] = await Promise.all([getTokenPrices(mints), getTokenMeta(mints)]);

  const holdings: Holding[] = [];

  const solAmount = lamports.value / 1e9 + (balances.get(WSOL) ?? 0);
  if (solAmount > 0) {
    holdings.push({
      mint: WSOL,
      symbol: "SOL",
      name: "Solana",
      logo: SOL_LOGO,
      amount: solAmount,
      priceUsd: sol.priceUsd,
      valueUsd: solAmount * sol.priceUsd,
      change24h: sol.change24h,
    });
  }

  for (const mint of mints) {
    const price = prices.get(mint);
    if (!price) continue; // unpriced tokens (NFTs, dust, spam) are skipped
    const amount = balances.get(mint) ?? 0;
    const m = meta.get(mint);
    holdings.push({
      mint,
      symbol: m?.symbol ?? `${mint.slice(0, 4)}…`,
      name: m?.name ?? "Unknown token",
      logo: m?.logo ?? null,
      amount,
      priceUsd: price.priceUsd,
      valueUsd: amount * price.priceUsd,
      change24h: price.change24h,
    });
  }

  holdings.sort((a, b) => b.valueUsd - a.valueUsd);

  const totalUsd = holdings.reduce((s, h) => s + h.valueUsd, 0);
  const change24hUsd = holdings.reduce(
    (s, h) => (h.change24h == null ? s : s + (h.valueUsd - h.valueUsd / (1 + h.change24h / 100))),
    0,
  );
  const prevTotal = totalUsd - change24hUsd;

  return {
    address,
    totalUsd,
    change24hUsd,
    change24hPct: prevTotal > 0 ? (change24hUsd / prevTotal) * 100 : 0,
    holdings,
    updatedAt: Date.now(),
  };
}
