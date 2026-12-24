import type { NextRequest } from "next/server";
import { readAccount } from "@/lib/elysium/hypercore";

export const dynamic = "force-dynamic";

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** The connected wallet's HyperCore positions and withdrawable balance, read from the precompiles. */
export async function GET(req: NextRequest) {
  const address = req.nextUrl.searchParams.get("address") ?? "";
  if (!ADDRESS.test(address)) return Response.json({ error: "Invalid address" }, { status: 400 });
  try {
    return Response.json(await readAccount(address as `0x${string}`));
  } catch {
    return Response.json({ error: "HyperCore account reads are unavailable right now" }, { status: 502 });
  }
}
