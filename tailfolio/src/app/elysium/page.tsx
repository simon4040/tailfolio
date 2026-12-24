import type { Metadata } from "next";
import { ElysiumApp } from "@/components/elysium/elysium-app";

export const metadata: Metadata = {
  title: "Tailfolio on Elysium | HyperCore data from precompiles",
  description: "A portfolio for Hyperliquid's L2: CoinGecko valuation next to live HyperCore prices read from Elysium's EL1Read precompiles.",
};

export default function ElysiumPage() {
  return <ElysiumApp />;
}
