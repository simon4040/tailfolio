/**
 * Elysium / HyperCore constants. This folder is the EVM side of Tailfolio and is completely
 * separate from the Solana app: nothing in `src/lib/elysium` or `src/components/elysium` is
 * imported by the Solana code.
 */

/** Elysium mainnet (Arbitrum Orbit, settles to HyperEVM 999, HYPE is the native gas token). */
export const ELYSIUM_MAINNET = {
  id: 99901,
  hexId: "0x1863d",
  name: "Elysium",
  rpc: "https://rpc.elysium.kinetiq.xyz",
  explorer: "https://elysium.kinetiq.xyz/explorer",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  settlesTo: "HyperEVM (999)",
} as const;

/** Parameters for wallet_addEthereumChain on mainnet. */
export const ELYSIUM_MAINNET_WALLET_PARAMS = {
  chainId: ELYSIUM_MAINNET.hexId,
  chainName: ELYSIUM_MAINNET.name,
  nativeCurrency: ELYSIUM_MAINNET.nativeCurrency,
  rpcUrls: [ELYSIUM_MAINNET.rpc],
  blockExplorerUrls: [ELYSIUM_MAINNET.explorer],
};

/** Testnet is kept only as a developer reference: the native EL1Read precompile is already live there. */
export const ELYSIUM_TESTNET = {
  id: 99801,
  hexId: "0x185d9",
  name: "Elysium Testnet",
  rpc: "https://testnet-rpc.elysium.kinetiq.xyz",
  explorer: "https://elysium.kinetiq.xyz/testnet-explorer",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  settlesTo: "HyperEVM testnet (998)",
} as const;

/** Parameters for wallet_addEthereumChain. */
export const ELYSIUM_TESTNET_WALLET_PARAMS = {
  chainId: ELYSIUM_TESTNET.hexId,
  chainName: ELYSIUM_TESTNET.name,
  nativeCurrency: ELYSIUM_TESTNET.nativeCurrency,
  rpcUrls: [ELYSIUM_TESTNET.rpc],
  blockExplorerUrls: [ELYSIUM_TESTNET.explorer],
};

/**
 * HyperCore read precompiles. Elysium's EL1Read keeps the HyperEVM L1Read address layout
 * (0x...0800 to 0x...08ff), so one ABI and one set of addresses works on both chains.
 */
export const PRECOMPILE = {
  position: 0x800,
  spotBalance: 0x801,
  withdrawable: 0x803,
  markPx: 0x806,
  oraclePx: 0x807,
  spotPx: 0x808,
  l1BlockNumber: 0x809,
  perpAssetInfo: 0x80a,
  bbo: 0x80e,
  /** Elysium extensions (not in HyperEVM L1Read): order book pages and book metadata. */
  l2Book: 0x8f0,
  l2BookInfo: 0x8f1,
} as const;

export const precompileAddress = (n: number) => `0x${n.toString(16).padStart(40, "0")}` as `0x${string}`;

/** Assets shown in the app, with the CoinGecko coin that values the same market. */
export const HYPERCORE_ASSETS = [
  { coin: "HYPE", name: "Hyperliquid", coingeckoId: "hyperliquid" },
  { coin: "BTC", name: "Bitcoin", coingeckoId: "bitcoin" },
  { coin: "ETH", name: "Ethereum", coingeckoId: "ethereum" },
  { coin: "SOL", name: "Solana", coingeckoId: "solana" },
] as const;

export type HyperCoreCoin = (typeof HYPERCORE_ASSETS)[number]["coin"];

export type SourceId = "elysium-mainnet" | "hyperevm-mainnet" | "elysium-testnet";

export interface SourceInfo {
  id: SourceId;
  label: string;
  short: string;
  chainId: number;
  rpc: string;
  /** Hyperliquid REST API for the same HyperCore, used only to look up perp indices. */
  api: string;
  /** True when the HyperCore behind this source is mainnet, so prices are comparable with CoinGecko. */
  mainnetData: boolean;
  /** True for Elysium's own chain-native EL1Read precompile. */
  native: boolean;
  /** primary: the chain the app targets. reference: same HyperCore read through HyperEVM. developer: testnet proof. */
  role: "primary" | "reference" | "developer";
  /** Last known perp index per coin; verified on every read against perpAssetInfo. */
  hints: Record<HyperCoreCoin, number>;
}

export const SOURCES: SourceInfo[] = [
  {
    id: "elysium-mainnet",
    label: "Elysium EL1Read (mainnet)",
    short: "Elysium EL1Read",
    chainId: 99901,
    rpc: ELYSIUM_MAINNET.rpc,
    api: "https://api.hyperliquid.xyz/info",
    mainnetData: true,
    native: true,
    role: "primary",
    hints: { HYPE: 159, BTC: 0, ETH: 1, SOL: 5 },
  },
  {
    id: "elysium-testnet",
    label: "Elysium Testnet EL1Read",
    short: "Elysium EL1Read",
    chainId: 99801,
    rpc: ELYSIUM_TESTNET.rpc,
    api: "https://api.hyperliquid-testnet.xyz/info",
    mainnetData: false,
    native: true,
    role: "developer",
    hints: { HYPE: 135, BTC: 3, ETH: 4, SOL: 0 },
  },
  {
    id: "hyperevm-mainnet",
    label: "HyperEVM L1Read (same ABI, mainnet HyperCore)",
    short: "HyperEVM L1Read",
    chainId: 999,
    rpc: "https://rpc.hyperliquid.xyz/evm",
    api: "https://api.hyperliquid.xyz/info",
    mainnetData: true,
    native: false,
    role: "reference",
    hints: { HYPE: 159, BTC: 0, ETH: 1, SOL: 5 },
  },
];

export const sourceById = (id: SourceId) => SOURCES.find((s) => s.id === id) as SourceInfo;

// ----- response shapes shared by the API routes and the UI -----

export interface PerpRead {
  coin: HyperCoreCoin;
  index: number | null;
  szDecimals?: number;
  mark?: number;
  oracle?: number;
  bid?: number;
  ask?: number;
  spreadBps?: number;
  error?: string;
}

/** Health of the HyperCore snapshot ("pin") that EL1Read serves, from status() at 0xE15. */
export interface PinStatus {
  /** 0 means live. Anything else is an outage, lagging or recovery state. */
  state: number;
  reason: number;
  coreHeight: number;
  coreTimeMs: number;
  blocksSincePin: number;
  /** Age of the pin in milliseconds; freshness checks measure this. */
  ageMs: number;
  epoch: string;
  /** True when the pin is older than PIN_STALE_MS or the chain reports a non-live state. */
  stale: boolean;
}

/** A pin older than this is treated as stale for display and for the Guard's default policy. */
export const PIN_STALE_MS = 2_000;

export interface SourceRead {
  source: Pick<SourceInfo, "id" | "label" | "short" | "chainId" | "rpc" | "mainnetData" | "native" | "role">;
  ok: boolean;
  /** live: answering. inactive: the precompile is not switched on yet. error: the RPC or read failed. */
  status: "live" | "inactive" | "error";
  note?: string;
  /** HyperCore block height read from the l1BlockNumber precompile (0x...0809). */
  hypercoreBlock?: number;
  /** Native EL1Read only: snapshot health from status() at 0xE15. */
  pin?: PinStatus;
  latencyMs: number;
  perps: PerpRead[];
  error?: string;
}

/** Order book depth read from EL1Read's l2Book extension (0x8F0), with the slippage of a market order walking it. */
export interface DepthResponse {
  generatedAt: number;
  coin: HyperCoreCoin;
  sourceId: SourceId;
  midPx: number;
  /** Total resting levels on each side, and how many we read (the first page of 20). */
  bidLevels: number;
  askLevels: number;
  notionalUsd: number;
  buy: { avgPx: number | null; slippageBps: number | null; filledUsd: number; enough: boolean };
  sell: { avgPx: number | null; slippageBps: number | null; filledUsd: number; enough: boolean };
  top: { bids: { px: number; sz: number }[]; asks: { px: number; sz: number }[] };
}

export interface HyperCoreResponse {
  generatedAt: number;
  sources: SourceRead[];
}

export interface PricesResponse {
  generatedAt: number;
  prices: Record<string, { usd: number; change24h: number | null }>;
}

export interface CorePosition {
  coin: HyperCoreCoin;
  size: number;
  entryNotionalUsd: number;
  leverage: number;
}

export interface AccountResponse {
  generatedAt: number;
  sourceId: SourceId;
  withdrawableUsd: number | null;
  positions: CorePosition[];
  note?: string;
}

// ----- CoinGecko wallet balances and radar (EVM side) -----

export interface WalletHolding {
  address: string;
  tokenType: "native" | "erc20" | string;
  symbol: string;
  name: string;
  decimals: number;
  coinId: string | null;
  balance: number;
  priceUsd: number | null;
  valueUsd: number | null;
  change24h: number | null;
  liquidityUsd: number | null;
}

export interface WalletBalances {
  generatedAt: number;
  network: string;
  totalUsd: number;
  holdings: WalletHolding[];
}

export type RadarNetwork = "elysium" | "hyperevm";
export type RadarFeed = "trending" | "new" | "volume";

export interface EvmToken {
  address: string;
  symbol: string;
  name: string;
  logo: string | null;
  priceUsd: number;
  change24h: number | null;
  volume24h: number;
  liquidityUsd: number;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  createdAt: string | null;
  poolAddress: string;
  dex: string | null;
}

export interface RadarResponse {
  generatedAt: number;
  network: RadarNetwork;
  feed: RadarFeed;
  tokens: EvmToken[];
}

/** The best live mainnet HyperCore source: Elysium's own precompile once active, otherwise HyperEVM's L1Read. */
export function liveSource(r?: HyperCoreResponse): SourceRead | undefined {
  return r?.sources.find((s) => s.source.role === "primary" && s.status === "live") ?? r?.sources.find((s) => s.source.role === "reference" && s.status === "live");
}

// ----- alerts, history and share (EVM side) -----

export interface TokenQuote {
  address: string;
  priceUsd: number | null;
  liquidityUsd: number | null;
}

export interface QuotesResponse {
  generatedAt: number;
  network: RadarNetwork;
  quotes: TokenQuote[];
}

export interface HistoryResponse {
  generatedAt: number;
  days: number;
  points: { t: number; v: number }[];
  /** Share of the portfolio's current value that has price history (0 to 1). */
  coverage: number;
  tokensUsed: string[];
}
