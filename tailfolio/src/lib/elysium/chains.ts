/**
 * Elysium / HyperCore constants. This folder is the EVM side of Tailfolio and is completely
 * separate from the Solana app: nothing in `src/lib/elysium` or `src/components/elysium` is
 * imported by the Solana code.
 */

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

export type SourceId = "elysium-testnet" | "hyperevm-mainnet";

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
  /** Last known perp index per coin; verified on every read against perpAssetInfo. */
  hints: Record<HyperCoreCoin, number>;
}

export const SOURCES: SourceInfo[] = [
  {
    id: "elysium-testnet",
    label: "Elysium Testnet EL1Read",
    short: "Elysium EL1Read",
    chainId: 99801,
    rpc: ELYSIUM_TESTNET.rpc,
    api: "https://api.hyperliquid-testnet.xyz/info",
    mainnetData: false,
    native: true,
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
    hints: { HYPE: 159, BTC: 0, ETH: 1, SOL: 5 },
  },
];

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

export interface SourceRead {
  source: Pick<SourceInfo, "id" | "label" | "short" | "chainId" | "rpc" | "mainnetData" | "native">;
  ok: boolean;
  /** HyperCore block height read from the l1BlockNumber precompile (0x...0809). */
  hypercoreBlock?: number;
  latencyMs: number;
  perps: PerpRead[];
  error?: string;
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
