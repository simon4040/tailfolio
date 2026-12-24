import "server-only";
import { createPublicClient, decodeAbiParameters, encodeAbiParameters, http, type PublicClient } from "viem";
import {
  HYPERCORE_ASSETS,
  PRECOMPILE,
  SOURCES,
  precompileAddress,
  type AccountResponse,
  type CorePosition,
  type HyperCoreCoin,
  type PerpRead,
  type SourceInfo,
  type SourceRead,
} from "./chains";

/**
 * HyperCore reads through the L1Read precompile ABI. Elysium's native EL1Read is the primary
 * source; the HyperEVM L1Read (same addresses, same ABI) is shown next to it as a mainnet
 * reference. Nothing here touches CoinGecko: that data lives in ./prices.ts.
 */

const PERP_INFO_ABI = [
  {
    type: "tuple",
    components: [
      { name: "coin", type: "string" },
      { name: "marginTableId", type: "uint32" },
      { name: "szDecimals", type: "uint8" },
      { name: "maxLeverage", type: "uint8" },
      { name: "onlyIsolated", type: "bool" },
    ],
  },
] as const;

const clients = new Map<string, PublicClient>();
function clientFor(src: SourceInfo): PublicClient {
  let c = clients.get(src.id);
  if (!c) {
    c = createPublicClient({ transport: http(src.rpc, { timeout: 8_000, retryCount: 1 }) }) as PublicClient;
    clients.set(src.id, c);
  }
  return c;
}

const u32 = (n: number) => encodeAbiParameters([{ type: "uint32" }], [n]);

async function callPrecompile(client: PublicClient, precompile: number, data: `0x${string}` = "0x") {
  const res = await client.call({ to: precompileAddress(precompile), data });
  if (!res.data || res.data === "0x") throw new Error("empty response");
  return res.data;
}

/** Perp index per coin, cached for an hour. Hints are verified, never trusted. */
const indexCache = new Map<string, { at: number; byCoin: Map<string, number> }>();

async function verifiedIndex(src: SourceInfo, client: PublicClient, coin: HyperCoreCoin): Promise<{ index: number; szDecimals: number } | null> {
  const check = async (index: number) => {
    const data = await callPrecompile(client, PRECOMPILE.perpAssetInfo, u32(index));
    const [info] = decodeAbiParameters(PERP_INFO_ABI, data);
    return info.coin === coin ? { index, szDecimals: info.szDecimals } : null;
  };

  const cached = indexCache.get(src.id);
  const known = cached && Date.now() - cached.at < 3_600_000 ? cached.byCoin.get(coin) : undefined;
  for (const candidate of [known, src.hints[coin]]) {
    if (candidate == null) continue;
    try {
      const ok = await check(candidate);
      if (ok) {
        const entry = indexCache.get(src.id) ?? { at: Date.now(), byCoin: new Map() };
        entry.byCoin.set(coin, ok.index);
        indexCache.set(src.id, entry);
        return ok;
      }
    } catch {
      /* try the next candidate */
    }
  }

  // The hint is stale (for example after a testnet reset): look the index up in the HyperCore universe.
  try {
    const res = await fetch(src.api, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "meta" }),
      signal: AbortSignal.timeout(6_000),
      next: { revalidate: 3600 },
    });
    const meta = (await res.json()) as { universe?: { name: string }[] };
    const index = meta.universe?.findIndex((u) => u.name === coin) ?? -1;
    if (index >= 0) {
      const ok = await check(index);
      if (ok) {
        const entry = indexCache.get(src.id) ?? { at: Date.now(), byCoin: new Map() };
        entry.byCoin.set(coin, ok.index);
        indexCache.set(src.id, entry);
        return ok;
      }
    }
  } catch {
    /* fall through */
  }
  return null;
}

/** Public RPCs occasionally drop a call under load, so each market gets one retry before it is reported as failed. */
async function readPerp(src: SourceInfo, client: PublicClient, coin: HyperCoreCoin): Promise<PerpRead> {
  const first = await readPerpOnce(src, client, coin);
  if (first.mark != null || !/RPC|timeout|fetch|HTTP/i.test(first.error ?? "")) return first;
  await new Promise((r) => setTimeout(r, 300));
  return readPerpOnce(src, client, coin);
}

async function readPerpOnce(src: SourceInfo, client: PublicClient, coin: HyperCoreCoin): Promise<PerpRead> {
  try {
    const found = await verifiedIndex(src, client, coin);
    if (!found) return { coin, index: null, error: `${coin} has no perp market on this HyperCore` };
    const arg = u32(found.index);
    const [mark, oracle, bbo] = await Promise.all([
      callPrecompile(client, PRECOMPILE.markPx, arg),
      callPrecompile(client, PRECOMPILE.oraclePx, arg),
      callPrecompile(client, PRECOMPILE.bbo, arg),
    ]);
    // HyperCore perp prices are integers scaled by 10^(6 - szDecimals).
    const scale = 10 ** (6 - found.szDecimals);
    const [bidRaw, askRaw] = decodeAbiParameters([{ type: "uint64" }, { type: "uint64" }], bbo);
    const bid = Number(bidRaw) / scale;
    const ask = Number(askRaw) / scale;
    const markPx = Number(BigInt(mark)) / scale;
    const mid = bid > 0 && ask > 0 ? (bid + ask) / 2 : 0;
    return {
      coin,
      index: found.index,
      szDecimals: found.szDecimals,
      mark: markPx,
      oracle: Number(BigInt(oracle)) / scale,
      bid: bid || undefined,
      ask: ask || undefined,
      spreadBps: mid > 0 ? ((ask - bid) / mid) * 10_000 : undefined,
    };
  } catch (e) {
    return { coin, index: null, error: shortError(e) };
  }
}

function shortError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const m = msg.match(/EL1ReadUnavailable\((\d+)\)|Stale|NotServed|execution reverted[^\n]*/);
  return (m?.[0] ?? msg.split("\n")[0] ?? "read failed").slice(0, 120);
}

export async function readSource(src: SourceInfo): Promise<SourceRead> {
  const started = Date.now();
  const client = clientFor(src);
  const meta = { id: src.id, label: src.label, short: src.short, chainId: src.chainId, rpc: src.rpc, mainnetData: src.mainnetData, native: src.native };
  try {
    const [height, perps] = await Promise.all([
      callPrecompile(client, PRECOMPILE.l1BlockNumber).then((d) => Number(BigInt(d))).catch(() => undefined),
      Promise.all(HYPERCORE_ASSETS.map((a) => readPerp(src, client, a.coin))),
    ]);
    const ok = perps.some((p) => p.mark != null);
    return { source: meta, ok, hypercoreBlock: height, latencyMs: Date.now() - started, perps, error: ok ? undefined : perps.find((p) => p.error)?.error ?? "No reads returned" };
  } catch (e) {
    return { source: meta, ok: false, latencyMs: Date.now() - started, perps: [], error: shortError(e) };
  }
}

export const readAllSources = () => Promise.all(SOURCES.map(readSource));

/** Connected account's HyperCore state through the position (0x800) and withdrawable (0x803) precompiles. */
export async function readAccount(address: `0x${string}`): Promise<AccountResponse> {
  const src = SOURCES[0] as SourceInfo; // Elysium testnet EL1Read
  const client = clientFor(src);
  const addrArg = (user: `0x${string}`, perp?: number) =>
    perp == null ? encodeAbiParameters([{ type: "address" }], [user]) : encodeAbiParameters([{ type: "address" }, { type: "uint16" }], [user, perp]);

  const [withdrawable, positions] = await Promise.all([
    callPrecompile(client, PRECOMPILE.withdrawable, addrArg(address))
      .then((d) => Number(BigInt(d)) / 1e6)
      .catch(() => null),
    Promise.all(
      HYPERCORE_ASSETS.map(async (a): Promise<CorePosition | null> => {
        try {
          const found = await verifiedIndex(src, client, a.coin);
          if (!found) return null;
          const data = await callPrecompile(client, PRECOMPILE.position, addrArg(address, found.index));
          const [szi, entryNtl, , leverage] = decodeAbiParameters(
            [{ type: "int64" }, { type: "uint64" }, { type: "int64" }, { type: "uint32" }, { type: "bool" }],
            data,
          );
          if (szi === 0n) return null;
          return { coin: a.coin, size: Number(szi) / 10 ** found.szDecimals, entryNotionalUsd: Number(entryNtl) / 1e6, leverage };
        } catch {
          return null;
        }
      }),
    ),
  ]);
  return {
    generatedAt: Date.now(),
    sourceId: src.id,
    withdrawableUsd: withdrawable,
    positions: positions.filter((p): p is CorePosition => p !== null),
  };
}
