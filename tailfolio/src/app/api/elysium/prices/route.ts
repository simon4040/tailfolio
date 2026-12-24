import { getElysiumPrices } from "@/lib/elysium/prices";

export const dynamic = "force-dynamic";

/** CoinGecko prices for the assets shown on the Elysium side. */
export async function GET() {
  try {
    return Response.json(await getElysiumPrices());
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Prices unavailable" }, { status: 502 });
  }
}
