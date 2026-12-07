import "server-only";
import {
  POOL_WINDOWS,
  TIMEFRAMES,
  type Candle,
  type Feed,
  type HistoryPoint,
  type PoolSummary,
  type PoolWindow,
  type PreIpoAsset,
  type RadarToken,
  type RwaAsset,
  type RwaAssetType,
  type RwaTokenRow,
  type StockToken,
  type Timeframe,
  type TokenDetail,
  type TokenHolder,
  type Trade,
  type TxnWindow,
  type HoldersReport,
  type WalletPnl,
} from "@/lib/types";
import type { RiskInput } from "@/lib/risk";

const BASE = process.env.COINGECKO_API_BASE ?? "https://pro-api.coingecko.com/api/v3";
const HEADER = process.env.COINGECKO_API_HEADER ?? "x-cg-pro-api-key";
const KEY = process.env.COINGECKO_API_KEY;

export class CoinGeckoError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function cg<T>(path: string, revalidate = 30): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { accept: "application/json", ...(KEY ? { [HEADER]: KEY } : {}) },
    next: { revalidate },
  });
  if (!res.ok) {
    throw new CoinGeckoError(
      res.status === 429 ? "CoinGecko rate limit reached" : `CoinGecko error ${res.status}`,
      res.status,
    );
  }
  return (await res.json()) as T;
}

const chunk = <T,>(arr: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size));

export interface PriceInfo {
  priceUsd: number;
  change24h: number | null;
}

/** SOL spot price + 24h change. */
export async function getSolPrice(): Promise<PriceInfo> {
  const data = await cg<{ solana: { usd: number; usd_24h_change?: number } }>(
    "/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true",
  );
  return { priceUsd: data.solana.usd, change24h: data.solana.usd_24h_change ?? null };
}

interface OnchainPriceResponse {
  data: {
    attributes: {
      token_prices: Record<string, string | null>;
      h24_price_change_percentage?: Record<string, string | null>;
    };
  };
}

/** Prices for any Solana SPL / Token-2022 mints via CoinGecko on-chain data (30 per call). */
export async function getTokenPrices(mints: string[]): Promise<Map<string, PriceInfo>> {
  const out = new Map<string, PriceInfo>();
  const results = await Promise.all(
    chunk(mints, 30).map((group) =>
      cg<OnchainPriceResponse>(
        `/onchain/simple/networks/solana/token_price/${group.join(",")}?include_24hr_price_change=true`,
      ),
    ),
  );
  for (const r of results) {
    const { token_prices, h24_price_change_percentage } = r.data.attributes;
    for (const [mint, price] of Object.entries(token_prices)) {
      if (price == null) continue;
      const change = h24_price_change_percentage?.[mint];
      out.set(mint, { priceUsd: Number(price), change24h: change != null ? Number(change) : null });
    }
  }
  return out;
}

export interface TokenMeta {
  symbol: string;
  name: string;
  logo: string | null;
}

interface OnchainMetaResponse {
  data: { attributes: { address: string; name: string; symbol: string; image_url?: string | null } }[];
}

export async function getTokenMeta(mints: string[]): Promise<Map<string, TokenMeta>> {
  const out = new Map<string, TokenMeta>();
  if (mints.length === 0) return out;
  const results = await Promise.all(
    chunk(mints, 30).map((group) =>
      cg<OnchainMetaResponse>(`/onchain/networks/solana/tokens/multi/${group.join(",")}`, 3600),
    ),
  );
  for (const r of results) {
    for (const { attributes: a } of r.data) {
      out.set(a.address, {
        symbol: a.symbol,
        name: a.name,
        logo: a.image_url && a.image_url !== "missing.png" ? a.image_url : null,
      });
    }
  }
  return out;
}

/* ---------------------------------------------------------------------------
 * Long Tail Radar
 * ------------------------------------------------------------------------- */

const WSOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
/** Majors and stables are not "long tail", so they are excluded from discovery feeds. */
const EXCLUDED = new Set([WSOL, USDC, USDT]);

const num = (v: string | null | undefined): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

interface PoolAttributes {
  address: string;
  pool_created_at?: string | null;
  base_token_price_usd?: string | null;
  fdv_usd?: string | null;
  market_cap_usd?: string | null;
  reserve_in_usd?: string | null;
  price_change_percentage?: Record<string, string | null>;
  volume_usd?: Record<string, string | null>;
}

interface PoolResource {
  id: string;
  attributes: PoolAttributes;
  relationships?: { base_token?: { data?: { id: string } } };
}

interface IncludedToken {
  id: string;
  type: string;
  attributes: { address: string; name: string; symbol: string; image_url?: string | null };
}

interface PoolsResponse {
  data: PoolResource[];
  included?: IncludedToken[];
}

const image = (url?: string | null) => (url && url !== "missing.png" ? url : null);

function poolToToken(pool: PoolResource, tokens: Map<string, IncludedToken>, keepMajors = false): RadarToken | null {
  const a = pool.attributes;
  const baseId = pool.relationships?.base_token?.data?.id;
  const token = baseId ? tokens.get(baseId) : undefined;
  const price = num(a.base_token_price_usd);
  if (!token || price == null || price <= 0 || (!keepMajors && EXCLUDED.has(token.attributes.address))) return null;

  return {
    mint: token.attributes.address,
    symbol: token.attributes.symbol,
    name: token.attributes.name,
    logo: image(token.attributes.image_url),
    priceUsd: price,
    change24h: num(a.price_change_percentage?.h24),
    volume24h: num(a.volume_usd?.h24) ?? 0,
    liquidityUsd: num(a.reserve_in_usd) ?? 0,
    marketCapUsd: num(a.market_cap_usd) ?? num(a.fdv_usd),
    createdAt: a.pool_created_at ?? null,
    poolAddress: a.address,
  };
}

const FEED_PATH: Record<Feed, (page: number) => string> = {
  trending: (p) => `/onchain/networks/solana/trending_pools?include=base_token&duration=24h&page=${p}`,
  new: (p) => `/onchain/networks/solana/new_pools?include=base_token&page=${p}`,
  volume: (p) => `/onchain/networks/solana/pools?include=base_token&sort=h24_volume_usd_desc&page=${p}`,
};

/** Fetches 3 pages (~60 pools) of a feed, de-duplicated by token, preserving CoinGecko's ranking. */
export async function getRadarTokens(feed: Feed): Promise<RadarToken[]> {
  const settled = await Promise.allSettled([1, 2, 3].map((p) => cg<PoolsResponse>(FEED_PATH[feed](p), 60)));
  const pages = settled.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
  if (pages.length === 0) {
    const failure = settled.find((s): s is PromiseRejectedResult => s.status === "rejected");
    throw failure?.reason ?? new Error("No data");
  }

  const included = new Map<string, IncludedToken>();
  for (const page of pages) for (const t of page.included ?? []) included.set(t.id, t);

  const seen = new Set<string>();
  const out: RadarToken[] = [];
  for (const page of pages) {
    for (const pool of page.data) {
      const token = poolToToken(pool, included);
      if (!token || seen.has(token.mint)) continue;
      seen.add(token.mint);
      out.push(token);
    }
  }
  return out;
}

interface TokensMultiResponse {
  data: {
    attributes: {
      address: string;
      name: string;
      symbol: string;
      image_url?: string | null;
      price_usd?: string | null;
      fdv_usd?: string | null;
      market_cap_usd?: string | null;
      total_reserve_in_usd?: string | null;
      volume_usd?: Record<string, string | null>;
    };
    relationships?: { top_pools?: { data?: { id: string }[] } };
  }[];
  included?: { id: string; type: string; attributes: PoolAttributes }[];
}

/** Live data for specific mints (used by the Watchlist). */
export async function getTokensByMints(mints: string[]): Promise<RadarToken[]> {
  const pages = await Promise.all(
    chunk(mints, 30).map((group) =>
      cg<TokensMultiResponse>(`/onchain/networks/solana/tokens/multi/${group.join(",")}?include=top_pools`, 30),
    ),
  );

  const out: RadarToken[] = [];
  for (const page of pages) {
    const pools = new Map((page.included ?? []).filter((i) => i.type === "pool").map((p) => [p.id, p.attributes]));
    for (const { attributes: a, relationships } of page.data) {
      const price = num(a.price_usd);
      if (price == null) continue;
      const poolId = relationships?.top_pools?.data?.[0]?.id;
      const pool = poolId ? pools.get(poolId) : undefined;
      out.push({
        mint: a.address,
        symbol: a.symbol,
        name: a.name,
        logo: image(a.image_url),
        priceUsd: price,
        change24h: num(pool?.price_change_percentage?.h24),
        volume24h: num(a.volume_usd?.h24) ?? 0,
        liquidityUsd: num(a.total_reserve_in_usd) ?? 0,
        marketCapUsd: num(a.market_cap_usd) ?? num(a.fdv_usd),
        createdAt: pool?.pool_created_at ?? null,
        poolAddress: pool?.address ?? null,
      });
    }
  }
  return out;
}

/** Search Solana tokens by name, symbol or mint (most liquid pool per token first). */
export async function searchTokens(query: string, limit = 5): Promise<RadarToken[]> {
  const res = await cg<PoolsResponse>(
    `/onchain/search/pools?query=${encodeURIComponent(query)}&network=solana&include=base_token`,
    60,
  );
  const included = new Map((res.included ?? []).map((t) => [t.id, t]));
  const tokens = res.data
    .map((pool) => poolToToken(pool, included, true))
    .filter((t): t is RadarToken => t !== null)
    .sort((a, b) => b.liquidityUsd - a.liquidityUsd);
  const seen = new Set<string>();
  return tokens.filter((t) => (seen.has(t.mint) ? false : (seen.add(t.mint), true))).slice(0, limit);
}

export interface MarketCoin {
  id: string;
  symbol: string;
  name: string;
  priceUsd: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  change24h: number | null;
  change7d: number | null;
  change30d: number | null;
}

interface MarketsRow {
  id: string;
  symbol: string;
  name: string;
  current_price: number | null;
  market_cap: number | null;
  total_volume: number | null;
  price_change_percentage_24h_in_currency?: number | null;
  price_change_percentage_7d_in_currency?: number | null;
  price_change_percentage_30d_in_currency?: number | null;
}

/** Established coins by CoinGecko id (e.g. "solana", "bitcoin", "bonk"). */
export async function getMarketCoins(ids: string[]): Promise<MarketCoin[]> {
  const rows = await cg<MarketsRow[]>(
    `/coins/markets?vs_currency=usd&ids=${ids.map(encodeURIComponent).join(",")}&price_change_percentage=24h,7d,30d`,
    60,
  );
  return rows.map((r) => ({
    id: r.id,
    symbol: r.symbol,
    name: r.name,
    priceUsd: r.current_price,
    marketCapUsd: r.market_cap,
    volume24hUsd: r.total_volume,
    change24h: r.price_change_percentage_24h_in_currency ?? null,
    change7d: r.price_change_percentage_7d_in_currency ?? null,
    change30d: r.price_change_percentage_30d_in_currency ?? null,
  }));
}

/* ---------------------------------------------------------------------------
 * Historical prices (portfolio performance chart)
 * ------------------------------------------------------------------------- */

interface OhlcvResponse {
  data: { attributes: { ohlcv_list: number[][] } };
}

/** Close prices from a pool's OHLCV candles, keyed by candle start (unix ms), priced in `mint`. */
export async function getPoolCloses(
  pool: string,
  mint: string,
  timeframe: "day" | "hour",
  aggregate: number,
  limit: number,
): Promise<[number, number][]> {
  const res = await cg<OhlcvResponse>(
    `/onchain/networks/solana/pools/${pool}/ohlcv/${timeframe}?aggregate=${aggregate}&limit=${limit}&currency=usd&token=${mint}`,
    900,
  );
  return res.data.attributes.ohlcv_list.flatMap((row) => {
    const ts = row[0];
    const close = row[4];
    return ts == null || close == null ? [] : [[ts * 1000, close] as [number, number]];
  });
}

/** [unix ms, usd price] pairs for an established coin. */
export async function getCoinPrices(id: string, days: number, daily = false): Promise<[number, number][]> {
  const res = await cg<{ prices: [number, number][] }>(
    `/coins/${id}/market_chart?vs_currency=usd&days=${days}${daily ? "&interval=daily" : ""}`,
    900,
  );
  return res.prices;
}

/* ---------------------------------------------------------------------------
 * Token detail (in-app token page)
 * ------------------------------------------------------------------------- */

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const COIN_ID_RE = /^[a-z0-9][a-z0-9._-]{0,99}$/;
const MAX_CHART_POINTS = 200;

const toPoints = (rows: [number, number][]): HistoryPoint[] => {
  const points = rows
    .filter(([, v]) => Number.isFinite(v))
    .sort((a, b) => a[0] - b[0])
    .map(([t, v]) => ({ t, v }));
  if (points.length <= MAX_CHART_POINTS) return points;
  const step = Math.ceil(points.length / MAX_CHART_POINTS);
  return points.filter((_, i) => i % step === 0 || i === points.length - 1);
};

const settledPoints = (r: PromiseSettledResult<[number, number][]>): HistoryPoint[] =>
  r.status === "fulfilled" ? toPoints(r.value) : [];

/** Plain-text, short description: strips markup and trims to a sentence boundary. */
function shortDescription(raw: string | null | undefined, max = 360): string | null {
  if (!raw) return null;
  const text = raw
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = cut.lastIndexOf(". ");
  return end > max * 0.5 ? cut.slice(0, end + 1) : `${cut.replace(/\s+\S*$/, "")}…`;
}

const geckoTerminalUrl = (mint: string | null, pool: string | null): string | null =>
  pool ? `https://www.geckoterminal.com/solana/pools/${pool}` : mint ? `https://www.geckoterminal.com/solana/tokens/${mint}` : null;

interface OnchainTokenResponse {
  data: {
    attributes: {
      address: string;
      name: string;
      symbol: string;
      image_url?: string | null;
      price_usd?: string | null;
      fdv_usd?: string | null;
      market_cap_usd?: string | null;
      total_reserve_in_usd?: string | null;
      normalized_total_supply?: string | null;
      volume_usd?: Record<string, string | null>;
    };
    relationships?: { top_pools?: { data?: { id: string }[] } };
  };
  included?: { id: string; type: string; attributes: PoolAttributes }[];
}

async function getOnchainToken(mint: string) {
  const res = await cg<OnchainTokenResponse>(`/onchain/networks/solana/tokens/${mint}?include=top_pools`, 30);
  const poolId = res.data.relationships?.top_pools?.data?.[0]?.id;
  const pool = res.included?.find((i) => i.type === "pool" && i.id === poolId)?.attributes;
  return { a: res.data.attributes, pool };
}

async function getOnchainDescription(mint: string): Promise<string | null> {
  const res = await cg<{ data: { attributes: { description?: string | null } } }>(
    `/onchain/networks/solana/tokens/${mint}/info`,
    3600,
  );
  return shortDescription(res.data.attributes.description);
}

async function getOnchainDetail(mint: string): Promise<TokenDetail> {
  const [{ a, pool }, description] = await Promise.all([getOnchainToken(mint), getOnchainDescription(mint).catch(() => null)]);
  const price = num(a.price_usd);
  if (price == null) throw new CoinGeckoError("No price available", 404);

  const poolAddress = pool?.address ?? null;
  // No history is fetched here: the terminal loads its own candles in parallel on the client,
  // and the 7d change is derived there. This keeps the token page to a single round of API calls.
  const charts = { 7: [], 30: [] };

  return {
    id: mint,
    source: "onchain",
    coinId: null,
    mint: a.address,
    symbol: a.symbol,
    name: a.name,
    logo: image(a.image_url),
    description,
    priceUsd: price,
    change24h: num(pool?.price_change_percentage?.h24),
    change7d: null,
    marketCapUsd: num(a.market_cap_usd),
    fdvUsd: num(a.fdv_usd),
    volume24hUsd: num(a.volume_usd?.h24),
    liquidityUsd: num(a.total_reserve_in_usd),
    circulatingSupply: null,
    totalSupply: num(a.normalized_total_supply),
    poolAddress,
    geckoTerminalUrl: geckoTerminalUrl(a.address, poolAddress),
    charts,
  };
}

interface CoinDetailResponse {
  id: string;
  symbol: string;
  name: string;
  description?: { en?: string | null };
  image?: { large?: string | null; small?: string | null };
  platforms?: Record<string, string>;
  market_data?: {
    current_price?: { usd?: number | null };
    market_cap?: { usd?: number | null };
    fully_diluted_valuation?: { usd?: number | null };
    total_volume?: { usd?: number | null };
    price_change_percentage_24h?: number | null;
    price_change_percentage_7d?: number | null;
    circulating_supply?: number | null;
    total_supply?: number | null;
  };
}

async function getCoinDetail(id: string): Promise<TokenDetail> {
  const coin = await cg<CoinDetailResponse>(
    `/coins/${encodeURIComponent(id)}?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=false`,
    60,
  );
  const m = coin.market_data;
  const price = m?.current_price?.usd;
  if (price == null) throw new CoinGeckoError("No price available", 404);

  const mint = coin.platforms?.solana || (coin.id === "solana" ? WSOL : null);
  // With a Solana mint the terminal supplies the charts, so only fetch history for tokens without one.
  const [c7, c30, onchain] = await Promise.allSettled([
    mint ? Promise.reject(new Error("terminal")) : getCoinPrices(coin.id, 7),
    mint ? Promise.reject(new Error("terminal")) : getCoinPrices(coin.id, 30),
    mint ? getOnchainToken(mint) : Promise.reject(new Error("no mint")),
  ]);
  const pool = onchain.status === "fulfilled" ? onchain.value.pool : undefined;
  const liquidity = onchain.status === "fulfilled" ? num(onchain.value.a.total_reserve_in_usd) : null;
  const poolAddress = pool?.address ?? null;

  return {
    id: coin.id,
    source: "coin",
    coinId: coin.id,
    mint,
    symbol: coin.symbol,
    name: coin.name,
    logo: image(coin.image?.large ?? coin.image?.small),
    description: shortDescription(coin.description?.en),
    priceUsd: price,
    change24h: m?.price_change_percentage_24h ?? null,
    change7d: m?.price_change_percentage_7d ?? null,
    marketCapUsd: m?.market_cap?.usd ?? null,
    fdvUsd: m?.fully_diluted_valuation?.usd ?? null,
    volume24hUsd: m?.total_volume?.usd ?? null,
    liquidityUsd: liquidity,
    circulatingSupply: m?.circulating_supply ?? null,
    totalSupply: m?.total_supply ?? null,
    poolAddress,
    geckoTerminalUrl: geckoTerminalUrl(mint, poolAddress),
    charts: { 7: settledPoints(c7), 30: settledPoints(c30) },
  };
}

/** Token detail by CoinGecko coin id (e.g. "bonk") or Solana mint address. Throws a 404 CoinGeckoError when unknown. */
export async function getTokenDetail(id: string): Promise<TokenDetail> {
  const trimmed = id.trim();
  if (MINT_RE.test(trimmed)) return getOnchainDetail(trimmed);
  const coinId = trimmed.toLowerCase();
  if (COIN_ID_RE.test(coinId)) return getCoinDetail(coinId);
  throw new CoinGeckoError("Unknown token", 404);
}

/* ---------------------------------------------------------------------------
 * Terminal: pool candles, trades and pool list
 * ------------------------------------------------------------------------- */

const asNum = (v: unknown): number | null => {
  const n = typeof v === "string" || typeof v === "number" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** OHLCV candles for a pool, priced in USD for `mint`, oldest first. Pass `before` (unix s) to page back. */
export async function getPoolOhlcv(pool: string, mint: string, tf: Timeframe, before?: number, limit = 300): Promise<Candle[]> {
  const { unit, aggregate } = TIMEFRAMES[tf];
  const qs = new URLSearchParams({
    aggregate: String(aggregate),
    limit: String(Math.min(Math.max(limit, 1), 1000)),
    currency: "usd",
    token: mint,
    include_empty_intervals: "true",
  });
  if (before) qs.set("before_timestamp", String(Math.floor(before)));
  const res = await cg<OhlcvResponse>(`/onchain/networks/solana/pools/${pool}/ohlcv/${unit}?${qs}`, before ? 60 : 8);

  const byTime = new Map<number, Candle>();
  for (const row of res.data.attributes.ohlcv_list) {
    const [t, o, h, l, c, v] = row;
    if ([t, o, h, l, c].some((x) => x == null || !Number.isFinite(x))) continue;
    byTime.set(t as number, { t: t as number, o: o as number, h: h as number, l: l as number, c: c as number, v: v ?? 0 });
  }
  return [...byTime.values()].sort((a, b) => a.t - b.t);
}

interface TradesResponse {
  data: {
    id: string;
    attributes: {
      tx_hash: string;
      tx_from_address: string;
      from_token_amount: string;
      to_token_amount: string;
      price_from_in_usd: string;
      price_to_in_usd: string;
      block_timestamp: string;
      volume_in_usd: string;
      from_token_address: string;
      to_token_address: string;
    };
  }[];
}

/** Latest trades (up to ~300 from the past day) on a pool, seen from `mint`'s side, newest first. */
export async function getPoolTrades(pool: string, mint: string, limit = 100): Promise<Trade[]> {
  const res = await cg<TradesResponse>(`/onchain/networks/solana/pools/${pool}/trades?trade_volume_in_usd_greater_than=0`, 5);
  const out: Trade[] = [];
  for (const { id, attributes: a } of res.data) {
    // Buying `mint` means it is the token received.
    const buy = a.to_token_address === mint;
    if (!buy && a.from_token_address !== mint) continue;
    const price = asNum(buy ? a.price_to_in_usd : a.price_from_in_usd);
    const amount = asNum(buy ? a.to_token_amount : a.from_token_amount);
    const volume = asNum(a.volume_in_usd);
    const t = Date.parse(a.block_timestamp);
    if (price == null || amount == null || volume == null || !Number.isFinite(t)) continue;
    out.push({ id, t, side: buy ? "buy" : "sell", priceUsd: price, amount, volumeUsd: volume, wallet: a.tx_from_address, tx: a.tx_hash });
  }
  return out.sort((a, b) => b.t - a.t).slice(0, limit);
}

interface TokenPoolsResponse {
  data: {
    attributes: {
      address: string;
      name: string;
      pool_created_at?: string | null;
      base_token_price_usd?: string | null;
      quote_token_price_usd?: string | null;
      reserve_in_usd?: string | null;
      volume_usd?: Record<string, string | null>;
      price_change_percentage?: Record<string, string | null>;
      transactions?: Record<string, { buys?: number; sells?: number; buyers?: number; sellers?: number } | undefined>;
    };
    relationships?: { base_token?: { data?: { id: string } }; dex?: { data?: { id: string } } };
  }[];
  included?: { id: string; type: string; attributes: { name?: string } }[];
}

/** Top pools for a token (most liquid and active first), with per-window stats. */
export async function getTokenPools(mint: string): Promise<PoolSummary[]> {
  const res = await cg<TokenPoolsResponse>(`/onchain/networks/solana/tokens/${mint}/pools?include=dex&page=1`, 30);
  const dexNames = new Map((res.included ?? []).filter((i) => i.type === "dex").map((d) => [d.id, d.attributes.name ?? d.id]));

  return res.data.map(({ attributes: a, relationships }) => {
    const isBase = relationships?.base_token?.data?.id?.endsWith(mint) ?? true;
    const dexId = relationships?.dex?.data?.id;
    const txn = (w: PoolWindow): TxnWindow | null => {
      const x = a.transactions?.[w];
      return x ? { buys: x.buys ?? 0, sells: x.sells ?? 0, buyers: x.buyers ?? 0, sellers: x.sellers ?? 0 } : null;
    };
    return {
      address: a.address,
      name: a.name,
      dex: dexId ? (dexNames.get(dexId) ?? dexId) : null,
      priceUsd: num(isBase ? a.base_token_price_usd : a.quote_token_price_usd),
      liquidityUsd: num(a.reserve_in_usd) ?? 0,
      volume24h: num(a.volume_usd?.h24) ?? 0,
      createdAt: a.pool_created_at ?? null,
      change: Object.fromEntries(POOL_WINDOWS.map((w) => [w, num(a.price_change_percentage?.[w])])) as PoolSummary["change"],
      txns: Object.fromEntries(POOL_WINDOWS.map((w) => [w, txn(w)])) as PoolSummary["txns"],
    };
  });
}

/* ---------------------------------------------------------------------------
 * Token risk signals
 * ------------------------------------------------------------------------- */

interface TokenInfoResponse {
  data: {
    attributes: {
      gt_score?: number | null;
      gt_verified?: boolean | null;
      holders?: { count?: number | null; distribution_percentage?: Record<string, string | null> } | null;
      mint_authority?: string | null;
      freeze_authority?: string | null;
      is_honeypot?: string | null;
      is_nsfw?: boolean | null;
      developer_holding_percentage?: string | null;
      launchpad_details?: { completed?: boolean | null } | null;
    };
  };
}

/**
 * Gathers the signals behind the risk check. These are the same upstream URLs the token page and terminal
 * already request, so most of this resolves from the Next fetch cache instead of new API calls.
 */
export async function getTokenRiskInput(mint: string): Promise<RiskInput> {
  const [tok, info, pools] = await Promise.allSettled([
    getOnchainToken(mint),
    cg<TokenInfoResponse>(`/onchain/networks/solana/tokens/${mint}/info`, 3600),
    getTokenPools(mint),
  ]);
  if (tok.status === "rejected" && info.status === "rejected" && pools.status === "rejected") throw tok.reason;

  const a = tok.status === "fulfilled" ? tok.value.a : null;
  const i = info.status === "fulfilled" ? info.value.data.attributes : null;
  const list = pools.status === "fulfilled" ? pools.value : [];

  const txns = list.map((p) => p.txns.h24).filter((t): t is TxnWindow => t != null);
  const created = list.map((p) => (p.createdAt ? Date.parse(p.createdAt) : NaN)).filter(Number.isFinite);
  const earliest = created.length ? new Date(Math.min(...created)).toISOString() : (tok.status === "fulfilled" ? (tok.value.pool?.pool_created_at ?? null) : null);

  return {
    liquidityUsd: a ? num(a.total_reserve_in_usd) : null,
    volume24hUsd: a ? num(a.volume_usd?.h24) : null,
    poolCreatedAt: earliest,
    buys24h: txns.length ? txns.reduce((s, t) => s + t.buys, 0) : null,
    sells24h: txns.length ? txns.reduce((s, t) => s + t.sells, 0) : null,
    gtScore: asNum(i?.gt_score),
    gtVerified: i?.gt_verified ?? null,
    holdersCount: asNum(i?.holders?.count),
    top10Pct: asNum(i?.holders?.distribution_percentage?.top_10),
    mintAuthority: i?.mint_authority ?? null,
    freezeAuthority: i?.freeze_authority ?? null,
    isHoneypot: i?.is_honeypot ?? null,
    devHoldingPct: asNum(i?.developer_holding_percentage),
    isNsfw: i?.is_nsfw ?? null,
    launchpadCompleted: i?.launchpad_details ? (i.launchpad_details.completed ?? null) : null,
  };
}

/* ---------------------------------------------------------------------------
 * Tokenized stocks on Solana
 * ------------------------------------------------------------------------- */

const STOCK_CATEGORIES = ["tokenized-stock", "xstocks-ecosystem"];
const STOCK_POOL = 80;

interface StockMarketRow {
  id: string;
  symbol: string;
  name: string;
  image?: string | null;
  current_price: number | null;
  market_cap: number | null;
  total_volume: number | null;
  price_change_percentage_24h_in_currency?: number | null;
  price_change_percentage_7d_in_currency?: number | null;
}

/** Runs `fn` over `items` with a small concurrency limit so a cold cache does not burst the API. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i] as T);
      }
    }),
  );
  return out;
}

/**
 * Tokenized stocks and ETFs that have a Solana mint, largest first.
 * Market data is one category call; the Solana mint of each coin comes from /coins/{id} and is cached for hours.
 */
export async function getTokenizedStocks(): Promise<StockToken[]> {
  let rows: StockMarketRow[] = [];
  for (const category of STOCK_CATEGORIES) {
    try {
      rows = await cg<StockMarketRow[]>(
        `/coins/markets?vs_currency=usd&category=${category}&order=market_cap_desc&per_page=${STOCK_POOL}&page=1&price_change_percentage=24h,7d`,
        300,
      );
      if (rows.length > 0) break;
    } catch (e) {
      if (!(e instanceof CoinGeckoError) || e.status === 429) throw e;
    }
  }
  rows = rows.filter((r) => r.current_price != null && r.current_price > 0);

  const mints = await mapLimit(rows, 8, async (r) => {
    try {
      const coin = await cg<{ platforms?: Record<string, string> }>(
        `/coins/${encodeURIComponent(r.id)}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`,
        21_600,
      );
      return coin.platforms?.solana || null;
    } catch {
      return null;
    }
  });

  return rows.flatMap((r, i) => {
    const mint = mints[i];
    if (!mint || r.current_price == null) return [];
    return [
      {
        id: r.id,
        mint,
        symbol: r.symbol.toUpperCase(),
        name: r.name,
        logo: image(r.image),
        priceUsd: r.current_price,
        change24h: r.price_change_percentage_24h_in_currency ?? null,
        change7d: r.price_change_percentage_7d_in_currency ?? null,
        marketCapUsd: r.market_cap,
        volume24hUsd: r.total_volume,
      },
    ];
  });
}

/* ---------- Real-world assets (RWA) ---------- */

interface RwaMarketBlock {
  current_price?: number | null;
  market_cap?: number | null;
  total_volume?: number | null;
  price_change_percentage_24h?: number | null;
  price_change_percentage_24h_in_currency?: number | null;
  price_change_percentage_7d_in_currency?: number | null;
}
interface RwaPerpsBlock {
  volume_24h?: number | null;
  open_interest_24h?: number | null;
}
interface RwaDetailResponse {
  id: string;
  symbol: string;
  name: string;
  asset_type: string;
  image?: { large?: string; small?: string; thumb?: string };
  tokens?: {
    id: string;
    symbol: string;
    name: string;
    platforms?: Record<string, string>;
    issuer_details?: { id?: string; name?: string };
    perps_market_data?: RwaPerpsBlock;
  }[];
  tokenized_market_data?: RwaMarketBlock;
  perps_market_data?: RwaPerpsBlock;
  last_updated?: string;
}

const RWA_ID_RE = /^[a-z0-9][a-z0-9._-]{0,99}$/;
const asType = (v: string): RwaAssetType => (v === "commodity" || v === "etf" ? v : "stock");

function mapRwa(r: RwaDetailResponse): RwaAsset {
  const m = r.tokenized_market_data;
  return {
    id: r.id,
    name: r.name,
    symbol: r.symbol.toUpperCase(),
    assetType: asType(r.asset_type),
    logo: image(r.image?.large ?? r.image?.small ?? r.image?.thumb),
    priceUsd: m?.current_price ?? null,
    change24h: m?.price_change_percentage_24h_in_currency ?? m?.price_change_percentage_24h ?? null,
    change7d: m?.price_change_percentage_7d_in_currency ?? null,
    marketCapUsd: m?.market_cap ?? null,
    volume24hUsd: m?.total_volume ?? null,
    perpsVolume24h: r.perps_market_data?.volume_24h ?? null,
    perpsOpenInterest: r.perps_market_data?.open_interest_24h ?? null,
    updatedAt: r.last_updated ?? null,
    tokens: (r.tokens ?? []).map((t) => ({
      id: t.id,
      symbol: t.symbol.toUpperCase(),
      name: t.name,
      issuer: t.issuer_details?.name ?? null,
      networks: Object.keys(t.platforms ?? {}),
      mint: t.platforms?.solana || null,
      perpsVolume24h: t.perps_market_data?.volume_24h ?? null,
      perpsOpenInterest: t.perps_market_data?.open_interest_24h ?? null,
    })),
  };
}

/** One tokenized real-world asset with every token that represents it (all issuers, all networks). */
export async function getRwaAsset(id: string): Promise<RwaAsset> {
  if (!RWA_ID_RE.test(id)) throw new CoinGeckoError("Invalid asset id", 404);
  const r = await cg<RwaDetailResponse>(`/rwas/${encodeURIComponent(id)}?tokens=true&tokenized_market_data=true&perps_market_data=true`, 60);
  return mapRwa(r);
}

/** Market data for each Solana token of an asset, so issuers can be compared side by side. */
export async function getRwaTokenRows(asset: RwaAsset): Promise<RwaTokenRow[]> {
  const sol = asset.tokens.filter((t) => t.mint);
  if (sol.length === 0) return [];
  const [coins, onchain] = await Promise.allSettled([getMarketCoins(sol.map((t) => t.id)), getTokensByMints(sol.map((t) => t.mint as string))]);
  const coinById = new Map(coins.status === "fulfilled" ? coins.value.map((c) => [c.id, c]) : []);
  const chainByMint = new Map(onchain.status === "fulfilled" ? onchain.value.map((t) => [t.mint, t]) : []);
  return sol.map((token) => {
    const c = coinById.get(token.id);
    const o = chainByMint.get(token.mint as string);
    return {
      token,
      priceUsd: c?.priceUsd ?? o?.priceUsd ?? null,
      change24h: c?.change24h ?? o?.change24h ?? null,
      change7d: c?.change7d ?? null,
      marketCapUsd: c?.marketCapUsd ?? o?.marketCapUsd ?? null,
      volume24hUsd: c?.volume24hUsd ?? o?.volume24h ?? null,
      liquidityUsd: o?.liquidityUsd ?? null,
    };
  });
}

/** Pre-IPO companies (OpenAI, SpaceX, Anthropic and more) that have at least one token on Solana. */
export async function getPreIpoAssets(): Promise<PreIpoAsset[]> {
  const list = await cg<{ id: string; name: string }[]>("/rwas/list", 3600);
  const ids = list.filter((x) => /\(pre-ipo\)/i.test(x.name)).map((x) => x.id);
  const details = await mapLimit(ids, 6, (id) => getRwaAsset(id).catch(() => null));
  return details
    .flatMap((a) => {
      if (!a) return [];
      const sol = a.tokens.filter((t) => t.mint);
      if (sol.length === 0) return [];
      return [
        {
          id: a.id,
          name: a.name.replace(/\s*\(pre-ipo\)\s*/i, "").trim() || a.name,
          symbol: a.symbol,
          logo: a.logo,
          priceUsd: a.priceUsd,
          change24h: a.change24h,
          change7d: a.change7d,
          marketCapUsd: a.marketCapUsd,
          volume24hUsd: a.volume24hUsd,
          solanaTokenCount: sol.length,
          issuers: [...new Set(sol.flatMap((t) => (t.issuer ? [t.issuer] : [])))],
          mints: sol.map((t) => t.mint as string),
        } satisfies PreIpoAsset,
      ];
    })
    .sort((a, b) => (b.marketCapUsd ?? 0) - (a.marketCapUsd ?? 0));
}

/* ---------- Wallet PnL and token holders (Analyst plan and above) ---------- */

interface PnlResponse {
  data?: {
    attributes?: {
      total_realized_pnl_usd?: string | null;
      total_unrealized_pnl_usd?: string | null;
      total_tokens?: number;
      token_stats?: {
        address: string;
        name: string;
        symbol: string;
        realized_pnl_usd?: string | null;
        unrealized_pnl_usd?: string | null;
        average_buy_price_usd?: string | null;
        average_sell_price_usd?: string | null;
        total_buy_count?: number;
        total_sell_count?: number;
        total_buy_usd?: string | null;
        total_sell_usd?: string | null;
      }[];
    };
  };
}

const SOL_ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** All-time realized and unrealized PnL for a Solana wallet, with per-token buy and sell stats. */
export async function getWalletPnl(address: string): Promise<WalletPnl> {
  if (!SOL_ADDRESS_RE.test(address)) throw new CoinGeckoError("Invalid address", 400);
  const res = await cg<PnlResponse>(`/onchain/wallets/${address}/pnl?networks=solana&sort=total_buy_usd_desc&per_page=300`, 120);
  const a = res.data?.attributes;
  const tokens = (a?.token_stats ?? []).map((t) => ({
    mint: t.address,
    symbol: t.symbol,
    name: t.name,
    realizedUsd: num(t.realized_pnl_usd),
    unrealizedUsd: num(t.unrealized_pnl_usd),
    avgBuyUsd: num(t.average_buy_price_usd),
    avgSellUsd: num(t.average_sell_price_usd),
    buys: t.total_buy_count ?? 0,
    sells: t.total_sell_count ?? 0,
    totalBuyUsd: num(t.total_buy_usd),
    totalSellUsd: num(t.total_sell_usd),
  }));
  return { realizedUsd: num(a?.total_realized_pnl_usd), unrealizedUsd: num(a?.total_unrealized_pnl_usd), tokenCount: a?.total_tokens ?? tokens.length, tokens };
}

interface HoldersResponse {
  data?: {
    attributes?: {
      last_updated_at?: string;
      holders?: {
        rank: number;
        address: string;
        label?: string | null;
        amount?: string | null;
        percentage?: string | null;
        value?: string | null;
        explorer_url?: string | null;
      }[];
    };
  };
}
interface HoldersChartResponse {
  data?: { attributes?: { token_holders_list?: [string, number][] } };
}

/** Top holders of a Solana token plus how its holder count has changed over 30 days. */
export async function getTokenHolders(mint: string): Promise<HoldersReport> {
  if (!SOL_ADDRESS_RE.test(mint)) throw new CoinGeckoError("Invalid mint", 400);
  const [top, chart] = await Promise.allSettled([
    cg<HoldersResponse>(`/onchain/networks/solana/tokens/${mint}/top_holders?holders=10`, 300),
    cg<HoldersChartResponse>(`/onchain/networks/solana/tokens/${mint}/holders_chart?days=30`, 900),
  ]);
  if (top.status === "rejected" && chart.status === "rejected") throw top.reason;
  const a = top.status === "fulfilled" ? top.value.data?.attributes : undefined;
  const holders: TokenHolder[] = (a?.holders ?? []).map((h) => ({
    rank: h.rank,
    address: h.address,
    label: h.label ?? null,
    amount: num(h.amount),
    pct: num(h.percentage),
    valueUsd: num(h.value),
    explorerUrl: h.explorer_url ?? null,
  }));
  const trend =
    chart.status === "fulfilled"
      ? (chart.value.data?.attributes?.token_holders_list ?? []).flatMap(([iso, count]) => {
          const t = Math.floor(Date.parse(iso) / 1000);
          return Number.isFinite(t) && typeof count === "number" ? [{ t, count }] : [];
        })
      : [];
  return { holders, trend, updatedAt: a?.last_updated_at ?? null };
}
