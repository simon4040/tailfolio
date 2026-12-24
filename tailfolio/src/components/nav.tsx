"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, GitCompareArrows, Radar, Search, Star, Wallet, Zap } from "lucide-react";
import { motion } from "framer-motion";
import { Logo } from "@/components/brand/logo";
import { NotificationBell } from "@/components/alerts/notification-bell";
import { EvmWalletButton } from "@/components/elysium/evm-wallet-button";
import { NotificationCenter } from "@/components/elysium/notification-center";
import { OPEN_SEARCH_EVENT } from "@/components/search/search-palette";
import { WalletButton } from "./wallet-button";

const CORE_TABS = [
  { href: "/", label: "Portfolio", icon: Wallet },
  { href: "/radar", label: "Radar", icon: Radar },
  { href: "/watchlist", label: "Watchlist", icon: Star },
  { href: "/compare", label: "Compare", icon: GitCompareArrows },
] as const;

// Desktop keeps a text link to the assistant; on phones it is the floating button, so the bottom bar uses Compare instead.
const TABS = [...CORE_TABS, { href: "/assistant", label: "AI", icon: Bot }, { href: "/elysium", label: "Elysium", icon: Zap }] as const;
const BOTTOM_TABS = CORE_TABS;

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

export function TopNav() {
  const path = usePathname();
  // The Elysium (EVM) app lives under /elysium and has its own wallet, so the Solana controls are hidden there.
  const onElysium = path.startsWith("/elysium");
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
        <Link href="/" aria-label="Tailfolio home" className="rounded-xl py-1">
          <Logo size={34} />
        </Link>
        <nav className={`hidden items-center gap-1 ${onElysium ? "" : "md:flex"}`}>
          {TABS.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className={`relative rounded-lg px-3 py-1.5 text-sm transition-colors ${
                isActive(path, href) ? "text-fg" : "text-muted hover:text-fg"
              }`}
            >
              {isActive(path, href) && (
                <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-lg bg-border" transition={{ type: "spring", duration: 0.4 }} />
              )}
              <span className="relative">{label}</span>
            </Link>
          ))}
        </nav>
        {onElysium ? (
          <div className="flex items-center gap-2">
            <NotificationCenter />
            <EvmWalletButton />
          </div>
        ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT))}
            aria-label="Search tokens"
            className="inline-flex h-10 min-w-10 items-center justify-center gap-2 rounded-xl border border-border bg-surface/60 px-3 text-sm text-muted transition hover:text-fg active:scale-95"
          >
            <Search className="size-4" />
            <span className="hidden lg:inline">Search tokens</span>
            <kbd className="hidden rounded border border-border px-1.5 text-[11px] lg:inline">Ctrl K</kbd>
          </button>
          <NotificationBell />
          <WalletButton />
        </div>
        )}
      </div>
    </header>
  );
}

export function BottomTabs() {
  const path = usePathname();
  if (path.startsWith("/elysium")) return null;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-bg/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {BOTTOM_TABS.map(({ href, label, icon: Icon }) => {
          const active = isActive(path, href);
          return (
            <li key={href}>
              <Link href={href} className={`flex flex-col items-center gap-1 py-3 text-[11px] ${active ? "text-fg" : "text-muted"}`}>
                <Icon className="size-5" strokeWidth={active ? 2.25 : 1.75} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
