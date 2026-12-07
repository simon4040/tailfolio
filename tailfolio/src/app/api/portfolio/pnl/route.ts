import { NextResponse, type NextRequest } from "next/server";
import { CoinGeckoError, getWalletPnl } from "@/lib/coingecko";

const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function GET(req: NextRequest) {
  const address = req.nextUrl.searchParams.get("address") ?? "";
  if (!ADDRESS_RE.test(address)) return NextResponse.json({ error: "Invalid address" }, { status: 400 });
  try {
    return NextResponse.json({ pnl: await getWalletPnl(address) });
  } catch (e) {
    if (e instanceof CoinGeckoError && e.status === 429) return NextResponse.json({ error: "Rate limit reached. Retrying shortly." }, { status: 429 });
    // Plan limits, unsupported wallets and upstream errors all read the same to the UI: PnL is simply not available.
    return NextResponse.json({ error: "Profit and loss is not available for this wallet." }, { status: 502 });
  }
}
