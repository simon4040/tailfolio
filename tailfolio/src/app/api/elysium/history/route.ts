import type { NextRequest } from "next/server";
import { getPortfolioHistory } from "@/lib/elysium/history";
import { getWalletBalances } from "@/lib/elysium/portfolio";

export const dynamic = "force-dynamic";

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** Estimated portfolio value over the last 1, 7 or 30 days. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const address = sp.get("address") ?? "";
  const raw = Number(sp.get("days"));
  const days = raw === 1 || raw === 30 ? raw : 7;
  if (!ADDRESS.test(address)) return Response.json({ error: "Invalid address" }, { status: 400 });
  try {
    const balances = await getWalletBalances(address);
    return Response.json(await getPortfolioHistory(balances, days));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "History unavailable" }, { status: 502 });
  }
}
