export interface Holding {
  mint: string;
  symbol: string;
  name: string;
  logo: string | null;
  amount: number;
  priceUsd: number;
  valueUsd: number;
  /** 24h price change in percent, null when unknown */
  change24h: number | null;
}

export interface PortfolioResponse {
  address: string;
  totalUsd: number;
  change24hUsd: number;
  change24hPct: number;
  holdings: Holding[];
  updatedAt: number;
}

export const FEEDS = ["trending", "new", "volume"] as const;
export type Feed = (typeof FEEDS)[number];

/** A Solana token as shown on Radar / Watchlist cards (derived from its top pool). */
export interface RadarToken {
  mint: string;
  symbol: string;
  name: string;
  logo: string | null;
  priceUsd: number;
  change24h: number | null;
  volume24h: number;
  liquidityUsd: number;
  /** Market cap, falling back to FDV when CoinGecko has no market cap */
  marketCapUsd: number | null;
  /** ISO timestamp of pool creation, used as token age */
  createdAt: string | null;
  poolAddress: string | null;
}

export interface WatchItem extends RadarToken {
  addedAt: number;
}

export interface HistoryPoint {
  /** Unix ms */
  t: number;
  /** Portfolio value in USD */
  v: number;
}

export interface PortfolioHistory {
  range: 7 | 30;
  points: HistoryPoint[];
  changePct: number;
  /** Share (0-100) of current portfolio value that has real price history */
  coveragePct: number;
}

export interface PriceAlert {
  id: string;
  mint: string;
  symbol: string;
  name: string;
  logo: string | null;
  /** "above" and "below" compare the price; "liquidity_below" compares pool liquidity in USD */
  condition: "above" | "below" | "liquidity_below";
  /** Price in USD, or liquidity in USD for "liquidity_below" */
  target: number;
  createdAt: number;
  triggeredAt?: number;
  /** The price (or liquidity) seen when the alert fired */
  triggeredPrice?: number;
  /** Set once the person has seen the notification */
  readAt?: number;
}

/** Full detail for the in-app token page. Works for a CoinGecko coin id or a Solana mint. */
export interface TokenDetail {
  /** Route id the page was opened with */
  id: string;
  source: "coin" | "onchain";
  coinId: string | null;
  /** Solana mint, when the token has one (needed for watchlist and GeckoTerminal) */
  mint: string | null;
  symbol: string;
  name: string;
  logo: string | null;
  description: string | null;
  priceUsd: number;
  change24h: number | null;
  change7d: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  volume24hUsd: number | null;
  liquidityUsd: number | null;
  circulatingSupply: number | null;
  totalSupply: number | null;
  poolAddress: string | null;
  geckoTerminalUrl: string | null;
  /** Price history keyed by range in days */
  charts: { 7: HistoryPoint[]; 30: HistoryPoint[] };
}

/* ---------------------------------------------------------------------------
 * Terminal (pool charts, trades, pools)
 * ------------------------------------------------------------------------- */

/** Chart timeframes mapped to CoinGecko OHLCV (unit + aggregate). */
export const TIMEFRAMES = {
  "1m": { unit: "minute", aggregate: 1, seconds: 60 },
  "5m": { unit: "minute", aggregate: 5, seconds: 300 },
  "15m": { unit: "minute", aggregate: 15, seconds: 900 },
  "1h": { unit: "hour", aggregate: 1, seconds: 3600 },
  "4h": { unit: "hour", aggregate: 4, seconds: 14_400 },
  "12h": { unit: "hour", aggregate: 12, seconds: 43_200 },
  "1d": { unit: "day", aggregate: 1, seconds: 86_400 },
} as const;
export type Timeframe = keyof typeof TIMEFRAMES;
export const TIMEFRAME_KEYS = Object.keys(TIMEFRAMES) as Timeframe[];

export interface Candle {
  /** Unix seconds (candle open) */
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  /** Volume in USD */
  v: number;
}

export interface Trade {
  id: string;
  /** Unix ms */
  t: number;
  side: "buy" | "sell";
  priceUsd: number;
  /** Token amount traded */
  amount: number;
  volumeUsd: number;
  wallet: string;
  tx: string;
}

export const POOL_WINDOWS = ["m5", "h1", "h6", "h24"] as const;
export type PoolWindow = (typeof POOL_WINDOWS)[number];

export interface TxnWindow {
  buys: number;
  sells: number;
  buyers: number;
  sellers: number;
}

export interface PoolSummary {
  address: string;
  name: string;
  dex: string | null;
  priceUsd: number | null;
  liquidityUsd: number;
  volume24h: number;
  createdAt: string | null;
  change: Record<PoolWindow, number | null>;
  txns: Record<PoolWindow, TxnWindow | null>;
}

/** A tokenized stock or ETF that trades on Solana (from CoinGecko's tokenized-stock category). */
export interface StockToken {
  /** CoinGecko coin id, used for the token page route */
  id: string;
  mint: string;
  symbol: string;
  name: string;
  logo: string | null;
  priceUsd: number;
  change24h: number | null;
  change7d: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
}

/** A real-world asset (stock, ETF, commodity or pre-IPO company) as tracked by CoinGecko's RWA endpoints. */
export type RwaAssetType = "stock" | "commodity" | "etf";

export interface RwaTokenInfo {
  /** CoinGecko coin id of the token */
  id: string;
  symbol: string;
  name: string;
  issuer: string | null;
  /** Networks the token exists on (CoinGecko platform ids) */
  networks: string[];
  /** Solana mint, when the token exists on Solana */
  mint: string | null;
  perpsVolume24h: number | null;
  perpsOpenInterest: number | null;
}

export interface RwaAsset {
  id: string;
  name: string;
  symbol: string;
  assetType: RwaAssetType;
  logo: string | null;
  /** Aggregated across every issuer's token */
  priceUsd: number | null;
  change24h: number | null;
  change7d: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  perpsVolume24h: number | null;
  perpsOpenInterest: number | null;
  updatedAt: string | null;
  tokens: RwaTokenInfo[];
}

/** One Solana token of an asset with its own market data, for the issuer comparison. */
export interface RwaTokenRow {
  token: RwaTokenInfo;
  priceUsd: number | null;
  change24h: number | null;
  change7d: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  liquidityUsd: number | null;
}

/** A pre-IPO company with at least one token on Solana. */
export interface PreIpoAsset {
  id: string;
  /** Company name without the "(Pre-IPO)" suffix */
  name: string;
  symbol: string;
  logo: string | null;
  priceUsd: number | null;
  change24h: number | null;
  change7d: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  solanaTokenCount: number;
  issuers: string[];
  mints: string[];
}

/** All-time profit and loss for a wallet, from CoinGecko's onchain wallet PnL endpoint. */
export interface WalletPnlToken {
  mint: string;
  symbol: string;
  name: string;
  realizedUsd: number | null;
  /** Null when the token is no longer held */
  unrealizedUsd: number | null;
  avgBuyUsd: number | null;
  avgSellUsd: number | null;
  buys: number;
  sells: number;
  totalBuyUsd: number | null;
  totalSellUsd: number | null;
}

export interface WalletPnl {
  realizedUsd: number | null;
  unrealizedUsd: number | null;
  tokenCount: number;
  tokens: WalletPnlToken[];
}

/** One of the largest holders of a token. */
export interface TokenHolder {
  rank: number;
  address: string;
  /** CoinGecko label such as an exchange or "Wallet 1", when known */
  label: string | null;
  amount: number | null;
  /** Share of supply in percent */
  pct: number | null;
  valueUsd: number | null;
  explorerUrl: string | null;
}

export interface HoldersReport {
  holders: TokenHolder[];
  /** Holder count over time, oldest first (unix seconds) */
  trend: { t: number; count: number }[];
  updatedAt: string | null;
}
