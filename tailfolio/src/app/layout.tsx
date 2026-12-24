import { ChainSwitchBar } from "@/components/chain-switch";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Inter, Space_Grotesk } from "next/font/google";
import { Providers } from "@/components/providers";
import { BottomTabs, TopNav } from "@/components/nav";
import { AssistantFab } from "@/components/assistant/assistant-fab";
import { AlertsWatcher } from "@/components/alerts/alerts-watcher";
import { SearchPalette } from "@/components/search/search-palette";
import { DataCredit } from "@/components/brand/data-credit";
import { NavTracker } from "@/components/nav-tracker";
import { ToastHost } from "@/components/toast-host";
import "@solana/wallet-adapter-react-ui/styles.css";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const brand = Space_Grotesk({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-brand" });

// Absolute base for social images. Set SITE_URL on your host; Vercel's production URL is the fallback.
const siteUrl =
  process.env.SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

const TITLE = "Tailfolio | Every token you hold. Every token worth finding.";
const DESCRIPTION = "Track your Solana portfolio and discover long-tail tokens beyond the top 100, with live CoinGecko data.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: TITLE,
  description: DESCRIPTION,
  applicationName: "Tailfolio",
  openGraph: { type: "website", siteName: "Tailfolio", title: TITLE, description: DESCRIPTION, url: "/" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export const viewport: Viewport = { themeColor: "#08080a", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${brand.variable}`}>
      <body className="min-h-dvh antialiased">
        <Providers>
          <div className="relative min-h-dvh">
            <div className="app-bg" aria-hidden />
            <TopNav />
            <main className="mx-auto max-w-5xl px-4 pb-8 pt-6 md:pb-12 md:pt-10"><ChainSwitchBar />{children}</main>
            <footer className="mx-auto max-w-5xl space-y-3 border-t border-border px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-5 md:pb-8">
              <DataCredit />
              <p className="text-xs leading-relaxed text-muted">
                Tailfolio is an independent project, not endorsed by or affiliated with CoinGecko. For information only, not financial advice.
              </p>
              <p className="text-xs text-muted">
                Also on{" "}
                <Link href="/elysium" className="underline underline-offset-2 transition hover:text-fg">
                  Elysium
                </Link>
                , Hyperliquid&apos;s L2, with HyperCore data read from its precompiles.
              </p>
            </footer>
          </div>
          <BottomTabs />
          <AssistantFab />
          <AlertsWatcher />
          <ToastHost />
          <SearchPalette />
          <NavTracker />
        </Providers>
      </body>
    </html>
  );
}
