import type { NextRequest } from "next/server";
import { HYPERCORE_ASSETS, SOURCES, type HyperCoreCoin } from "@/lib/elysium/chains";
import { readDepth } from "@/lib/elysium/hypercore";

export const dynamic = "force-dynamic";

/**
 * Order book depth and slippage from EL1Read's l2Book extension.
 * ?coin=BTC&usd=10000&net=testnet|mainnet. Mainnet answers "not active" until Elysium switches EL1Read on.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const coin = (sp.get("coin") ?? "BTC").toUpperCase() as HyperCoreCoin;
  if (!HYPERCORE_ASSETS.some((a) => a.coin === coin)) return Response.json({ error: "Unsupported coin" }, { status: 400 });
  const usd = Math.min(5_000_000, Math.max(100, Number(sp.get("usd") ?? 10_000) || 10_000));
  const src = SOURCES.find((s) => s.id === (sp.get("net") === "mainnet" ? "elysium-mainnet" : "elysium-testnet"));
  if (!src) return Response.json({ error: "Unknown network" }, { status: 400 });
  try {
    return Response.json(await readDepth(src, coin, usd));
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Depth read failed";
    const inactive = /empty response|EL1ReadUnavailable|returned no data|0x/i.test(msg);
    return Response.json({ error: inactive ? "EL1Read is not active on this network yet." : msg.split("\n")[0]?.slice(0, 160) }, { status: inactive ? 409 : 502 });
  }
}
