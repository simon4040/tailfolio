import type { NextRequest } from "next/server";
import { readAllSources } from "@/lib/elysium/hypercore";
import type { HyperCoreResponse } from "@/lib/elysium/chains";

export const dynamic = "force-dynamic";

const cache = new Map<boolean, { at: number; body: HyperCoreResponse }>();
const inflight = new Map<boolean, Promise<HyperCoreResponse>>();

/**
 * HyperCore reads through the EL1Read / L1Read precompiles on mainnet. Add ?dev=1 to also read
 * the Elysium testnet, where the native precompile is already live. Shared for 3 seconds so many
 * viewers cost one set of calls.
 */
export async function GET(req: NextRequest) {
  const dev = req.nextUrl.searchParams.get("dev") === "1";
  const hit = cache.get(dev);
  if (hit && Date.now() - hit.at < 3_000) return Response.json(hit.body);
  let pending = inflight.get(dev);
  if (!pending) {
    pending = readAllSources(dev)
      .then((sources) => ({ generatedAt: Date.now(), sources }))
      .finally(() => inflight.delete(dev));
    inflight.set(dev, pending);
  }
  const body = await pending;
  cache.set(dev, { at: Date.now(), body });
  return Response.json(body);
}
