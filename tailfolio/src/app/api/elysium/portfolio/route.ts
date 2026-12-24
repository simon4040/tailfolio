import type { NextRequest } from "next/server";
import { getWalletBalances } from "@/lib/elysium/portfolio";

export const dynamic = "force-dynamic";

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** Elysium holdings with prices from CoinGecko's on-chain wallet balances. */
export async function GET(req: NextRequest) {
  const address = req.nextUrl.searchParams.get("address") ?? "";
  if (!ADDRESS.test(address)) return Response.json({ error: "Invalid address" }, { status: 400 });
  try {
    return Response.json(await getWalletBalances(address));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Balances unavailable" }, { status: 502 });
  }
}
