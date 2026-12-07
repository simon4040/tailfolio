import { NextResponse, type NextRequest } from "next/server";
import { CoinGeckoError, getTokenHolders } from "@/lib/coingecko";

const ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export async function GET(req: NextRequest) {
  const mint = req.nextUrl.searchParams.get("mint") ?? "";
  if (!ADDRESS_RE.test(mint)) return NextResponse.json({ error: "Invalid mint" }, { status: 400 });
  try {
    return NextResponse.json({ report: await getTokenHolders(mint) });
  } catch (e) {
    const limited = e instanceof CoinGeckoError && e.status === 429;
    return NextResponse.json({ error: limited ? "Rate limit reached. Retrying shortly." : "Holder data is not available for this token." }, { status: limited ? 429 : 502 });
  }
}
