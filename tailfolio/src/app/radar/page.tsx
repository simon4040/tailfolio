import { Suspense } from "react";
import type { Metadata } from "next";
import { CoinGeckoError, getPreIpoAssets, getRadarTokens, getTokenizedStocks } from "@/lib/coingecko";
import { FEEDS, type Feed } from "@/lib/types";
import { RadarHero } from "@/components/radar/radar-hero";
import { FeedTabs } from "@/components/radar/feed-tabs";
import { MarketSwitch } from "@/components/radar/market-switch";
import { PreIpoClient } from "@/components/radar/preipo-client";
import { StocksClient } from "@/components/radar/stocks-client";
import { RadarClient } from "@/components/radar/radar-client";
import { RadarError, RadarSkeleton } from "@/components/radar/radar-states";

export const metadata: Metadata = { title: "Long Tail Radar | Tailfolio" };

const isFeed = (v: string | undefined): v is Feed => !!v && (FEEDS as readonly string[]).includes(v);

export default async function RadarPage({ searchParams }: { searchParams: Promise<{ feed?: string }> }) {
  const { feed: raw } = await searchParams;
  const market: "crypto" | "stocks" | "preipo" = raw === "stocks" ? "stocks" : raw === "preipo" ? "preipo" : "crypto";
  const feed: Feed = isFeed(raw) ? raw : "trending";

  return (
    <div className="space-y-5">
      <RadarHero />
      <MarketSwitch market={market} />
      {market === "crypto" && <FeedTabs active={feed} />}
      {/* key: switching feeds or markets shows the skeleton while the new data streams in */}
      <Suspense key={market === "crypto" ? feed : market} fallback={<RadarSkeleton />}>
        <RadarFeed feed={feed} market={market} />
      </Suspense>
    </div>
  );
}

async function RadarFeed({ feed, market }: { feed: Feed; market: "crypto" | "stocks" | "preipo" }) {
  try {
    if (market === "preipo") return <PreIpoClient assets={await getPreIpoAssets()} updatedAt={Date.now()} />;
    if (market === "stocks") return <StocksClient stocks={await getTokenizedStocks()} updatedAt={Date.now()} />;
    const tokens = await getRadarTokens(feed);
    return <RadarClient key={feed} tokens={tokens} updatedAt={Date.now()} feed={feed} />;
  } catch (e) {
    const message = e instanceof CoinGeckoError && e.status === 429 ? "CoinGecko is rate-limiting us. Give it a few seconds." : "We couldn’t reach CoinGecko. Check your API key and try again.";
    return <RadarError message={message} />;
  }
}
