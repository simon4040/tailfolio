import { readAllSources } from "@/lib/elysium/hypercore";
import type { HyperCoreResponse } from "@/lib/elysium/chains";

export const dynamic = "force-dynamic";

let cache: { at: number; body: HyperCoreResponse } | null = null;
let inflight: Promise<HyperCoreResponse> | null = null;

/** HyperCore reads through the EL1Read / L1Read precompiles. Shared for 3s so many viewers cost one set of calls. */
export async function GET() {
  if (cache && Date.now() - cache.at < 3_000) return Response.json(cache.body);
  inflight ??= readAllSources()
    .then((sources) => ({ generatedAt: Date.now(), sources }))
    .finally(() => {
      inflight = null;
    });
  const body = await inflight;
  cache = { at: Date.now(), body };
  return Response.json(body);
}
