import type { NextRequest } from "next/server";
import { getQuotes } from "@/lib/elysium/quotes";

export const dynamic = "force-dynamic";

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** Current price and liquidity for a few tokens, for alert checks. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const network = sp.get("network") === "hyperevm" ? "hyperevm" : "elysium";
  const addresses = (sp.get("addresses") ?? "").split(",").filter((a) => ADDRESS.test(a));
  if (addresses.length === 0) return Response.json({ error: "No valid addresses" }, { status: 400 });
  try {
    return Response.json(await getQuotes(network, addresses));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Quotes unavailable" }, { status: 502 });
  }
}
