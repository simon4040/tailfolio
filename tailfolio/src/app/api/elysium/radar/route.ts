import type { NextRequest } from "next/server";
import type { RadarFeed, RadarNetwork, RadarResponse } from "@/lib/elysium/chains";
import { getEvmRadar } from "@/lib/elysium/radar";

export const dynamic = "force-dynamic";

/** Long Tail Radar for Elysium and HyperEVM from CoinGecko on-chain pools. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const network: RadarNetwork = sp.get("network") === "hyperevm" ? "hyperevm" : "elysium";
  const raw = sp.get("feed");
  const feed: RadarFeed = raw === "new" || raw === "volume" ? raw : "trending";
  try {
    const tokens = await getEvmRadar(network, feed);
    return Response.json({ generatedAt: Date.now(), network, feed, tokens } satisfies RadarResponse);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Radar unavailable" }, { status: 502 });
  }
}
