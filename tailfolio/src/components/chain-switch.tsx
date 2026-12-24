"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";

const CHAINS = [
  { id: "solana", label: "Solana", href: "/" },
  { id: "elysium", label: "Elysium", href: "/elysium" },
] as const;

/** Solana | Elysium switch, shared by the Solana screens and the Elysium page. */
export function ChainSwitch({ className = "" }: { className?: string }) {
  const pathname = usePathname();
  const active = pathname.startsWith("/elysium") ? "elysium" : "solana";
  return (
    <div className={`inline-flex rounded-full border border-border bg-surface/70 p-1 text-sm backdrop-blur ${className}`} role="group" aria-label="Network">
      {CHAINS.map((c) => (
        <Link
          key={c.id}
          href={c.href}
          aria-current={active === c.id ? "page" : undefined}
          className={`relative inline-flex min-h-10 items-center rounded-full px-4 transition-colors active:scale-95 ${active === c.id ? "font-medium text-bg" : "text-muted hover:text-fg"}`}
        >
          {active === c.id && <motion.span layoutId="chain-pill" className="absolute inset-0 rounded-full bg-fg" transition={{ type: "spring", stiffness: 500, damping: 36 }} />}
          <span className="relative">{c.label}</span>
        </Link>
      ))}
    </div>
  );
}

const SOLANA_SCREENS = new Set(["/", "/radar", "/watchlist", "/compare"]);

/** Shows the switch at the top of the main Solana screens. The Elysium page renders its own next to its bell. */
export function ChainSwitchBar() {
  const pathname = usePathname();
  if (!SOLANA_SCREENS.has(pathname)) return null;
  return (
    <div className="mb-5 md:mb-6">
      <ChainSwitch />
    </div>
  );
}
