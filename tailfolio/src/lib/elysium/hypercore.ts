import "server-only";
import { createPublicClient, decodeAbiParameters, encodeAbiParameters, http, type PublicClient } from "viem";
import {
  HYPERCORE_ASSETS,
  PIN_STALE_MS,
  PRECOMPILE,
  SOURCES,
  precompileAddress,
  type AccountResponse,
  type CorePosition,
  type DepthResponse,
  type HyperCoreCoin,
  type PerpRead,
  type PinStatus,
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

const INACTIVE = /empty response|EL1ReadUnavailable/;

/** status() at 0xE15 returns eight words: state, reason, since, coreHeight, coreTimeMs, blocksSincePin, coreAgeMs, epoch. */
async function readPin(client: PublicClient): Promise<PinStatus | undefined> {
  try {
    const res = await client.call({ to: "0x0000000000000000000000000000000000000e15", data: "0x200d2ed2" });
    if (!res.data || res.data === "0x") return undefined;
    const [state, reason, , coreHeight, coreTimeMs, blocksSincePin, ageMs, epoch] = decodeAbiParameters(
      [{ type: "uint8" }, { type: "uint8" }, { type: "uint64" }, { type: "uint64" }, { type: "uint64" }, { type: "uint64" }, { type: "uint64" }, { type: "uint64" }],
      res.data,
    );
    const age = Number(ageMs);
    return { state: Number(state), reason: Number(reason), coreHeight: Number(coreHeight), coreTimeMs: Number(coreTimeMs), blocksSincePin: Number(blocksSincePin), ageMs: age, epoch: epoch.toString(), stale: Number(state) !== 0 || age > PIN_STALE_MS };
  } catch {
    return undefined;
  }
}

export async function readSource(src: SourceInfo): Promise<SourceRead> {
  const started = Date.now();
  const client = clientFor(src);
  const meta = { id: src.id, label: src.label, short: src.short, chainId: src.chainId, rpc: src.rpc, mainnetData: src.mainnetData, native: src.native, role: src.role };

  // Probe the HyperCore block-height precompile first. On a chain where EL1Read is not switched on
  // it has no code, so we report "inactive" instead of burning calls on every market.
  let height: number | undefined;
  try {
    height = Number(BigInt(await callPrecompile(client, PRECOMPILE.l1BlockNumber)));
  } catch (e) {
    const msg = shortError(e);
    if (src.native && INACTIVE.test(msg)) {
      return {
        source: meta,
        ok: false,
        status: "inactive",
        latencyMs: Date.now() - started,
        perps: [],
        note: "EL1Read is not switched on for this chain yet. Kinetiq ships it in an ArbOS upgrade, and Tailfolio starts using it automatically once it answers.",
        error: msg,
      };
    }
    if (!src.native) return { source: meta, ok: false, status: "error", latencyMs: Date.now() - started, perps: [], error: msg };
  }

  try {
    const [perps, pin] = await Promise.all([Promise.all(HYPERCORE_ASSETS.map((a) => readPerp(src, client, a.coin))), src.native ? readPin(client) : Promise.resolve(undefined)]);
    const ok = perps.some((p) => p.mark != null);
    return {
      source: meta,
      ok,
      status: ok ? "live" : "error",
      hypercoreBlock: pin?.coreHeight ?? height,
      pin,
      latencyMs: Date.now() - started,
      perps,
      error: ok ? undefined : perps.find((p) => p.error)?.error ?? "No reads returned",
    };
  } catch (e) {
    return { source: meta, ok: false, status: "error", latencyMs: Date.now() - started, perps: [], error: shortError(e) };
  }
}

/** Mainnet sources by default. The testnet developer source (where EL1Read is already live) is opt-in. */
export const readAllSources = (includeDeveloper = false): Promise<SourceRead[]> =>
  Promise.all(SOURCES.filter((s) => includeDeveloper || s.role !== "developer").map(readSource));

/** Connected account's HyperCore state through the position (0x800) and withdrawable (0x803) precompiles. */
export async function readAccount(address: `0x${string}`): Promise<AccountResponse> {
  // Use the first mainnet source that answers: Elysium's EL1Read when it is active, otherwise HyperEVM's L1Read.
  const candidates = SOURCES.filter((s) => s.role !== "developer");
  let src = candidates[candidates.length - 1] as SourceInfo;
  for (const c of candidates) {
    try {
      await callPrecompile(clientFor(c), PRECOMPILE.l1BlockNumber);
      src = c;
      break;
    } catch {
      /* try the next source */
    }
  }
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

const LEVELS_ABI = [{ type: "tuple[]", components: [{ name: "px", type: "uint64" }, { name: "sz", type: "uint64" }, { name: "n", type: "uint64" }] }] as const;

/** Walk one side of the book with a USD notional and report the average fill and slippage against the mid. */
function walk(levels: { px: number; sz: number }[], usd: number, mid: number, side: "buy" | "sell") {
  let left = usd;
  let cost = 0;
  let size = 0;
  for (const l of levels) {
    const take = Math.min(left, l.px * l.sz);
    cost += take;
    size += take / l.px;
    left -= take;
    if (left <= 0.000001) break;
  }
  const filledUsd = usd - Math.max(0, left);
  const avgPx = size > 0 ? cost / size : null;
  const slip = avgPx != null && mid > 0 ? ((side === "buy" ? avgPx / mid : mid / avgPx) - 1) * 10_000 : null;
  return { avgPx, slippageBps: slip, filledUsd, enough: left <= 0.000001 };
}

/**
 * Order book depth through EL1Read's l2Book extension (0x8F0). HyperEVM's L1Read has no book read, so this
 * only works on a chain where Elysium's native EL1Read is switched on (testnet today).
 */
export async function readDepth(src: SourceInfo, coin: HyperCoreCoin, notionalUsd: number): Promise<DepthResponse> {
  const client = clientFor(src);
  await callPrecompile(client, PRECOMPILE.l1BlockNumber); // throws "empty response" when EL1Read is not active
  const found = await verifiedIndex(src, client, coin);
  if (!found) throw new Error(`${coin} has no perp market on this HyperCore`);
  const asset = found.index;
  const info = await callPrecompile(client, PRECOMPILE.l2BookInfo, u32(asset));
  const [pxDec, szDec, bidLevels, askLevels] = decodeAbiParameters([{ type: "uint8" }, { type: "uint8" }, { type: "uint64" }, { type: "uint64" }], info);
  const page = async (side: 0 | 1) => {
    const raw = await callPrecompile(client, PRECOMPILE.l2Book, encodeAbiParameters([{ type: "uint32" }, { type: "uint8" }, { type: "uint64" }], [asset, side, 0n]));
    const [levels] = decodeAbiParameters(LEVELS_ABI, raw);
    return levels.map((l) => ({ px: Number(l.px) / 10 ** Number(pxDec), sz: Number(l.sz) / 10 ** Number(szDec) }));
  };
  const [bids, asks] = await Promise.all([page(0), page(1)]);
  const best = { bid: bids[0]?.px ?? 0, ask: asks[0]?.px ?? 0 };
  const midPx = best.bid > 0 && best.ask > 0 ? (best.bid + best.ask) / 2 : best.bid || best.ask;
  return {
    generatedAt: Date.now(),
    coin,
    sourceId: src.id,
    midPx,
    bidLevels: Number(bidLevels),
    askLevels: Number(askLevels),
    notionalUsd,
    buy: walk(asks, notionalUsd, midPx, "buy"),
    sell: walk(bids, notionalUsd, midPx, "sell"),
    top: { bids: bids.slice(0, 5), asks: asks.slice(0, 5) },
  };
}
