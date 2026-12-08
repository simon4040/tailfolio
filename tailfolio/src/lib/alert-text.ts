import { formatCompactUsd, formatTokenPrice } from "@/lib/format";
import type { PriceAlert } from "@/lib/types";

/** Short plain-language description of an alert's rule, e.g. "price above $0.012" or "liquidity below $25K". */
export function alertRule(a: Pick<PriceAlert, "condition" | "target">): string {
  if (a.condition === "liquidity_below") return `liquidity below ${formatCompactUsd(a.target)}`;
  return `price ${a.condition} ${formatTokenPrice(a.target)}`;
}

/** Title and body for the notification shown when an alert fires. */
export function alertMessage(a: Pick<PriceAlert, "condition" | "target" | "symbol">, value: number): { title: string; body: string } {
  if (a.condition === "liquidity_below") {
    return { title: `${a.symbol} liquidity fell below ${formatCompactUsd(a.target)}`, body: `Now ${formatCompactUsd(value)}. Thin liquidity makes it harder to sell.` };
  }
  return { title: `${a.symbol} ${a.condition === "above" ? "rose above" : "fell below"} ${formatTokenPrice(a.target)}`, body: `Now ${formatTokenPrice(value)}` };
}

export function timeAgo(ms: number): string {
  const s = Math.max(1, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}
