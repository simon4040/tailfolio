import "server-only";
import { ageInHours } from "@/lib/format";
import { getMarketCoins, getPreIpoAssets, getRadarTokens, getTokenizedStocks, getTokenRiskInput, getWalletPnl, searchTokens } from "@/lib/coingecko";
import { computeRisk } from "@/lib/risk";
import { getPortfolio } from "@/lib/portfolio";
import { FEEDS, type RadarToken } from "@/lib/types";

export interface ToolContext {
  /** Connected wallet address supplied by the client, if any */
  address: string | null;
}

export const TOOLS = [
  {
    name: "get_portfolio",
    description:
      "Get the user's connected-wallet Solana portfolio: total USD value, 24h change and each holding with price, value, share and 24h change. Fails if no wallet is connected.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_radar",
    description:
      "Discover Solana long-tail tokens from CoinGecko on-chain pools. feed: trending, new (newest pools) or volume (top 24h volume). Optional filters narrow the results.",
    input_schema: {
      type: "object",
      properties: {
        feed: { type: "string", enum: [...FEEDS] },
        max_market_cap_usd: { type: "number", description: "Keep tokens with market cap (or FDV) below this" },
        min_market_cap_usd: { type: "number" },
        min_volume_usd: { type: "number", description: "Minimum 24h volume in USD" },
        min_liquidity_usd: { type: "number", description: "Minimum pool liquidity in USD" },
        max_age_hours: { type: "number", description: "Only tokens whose pool is newer than this" },
        sort_by: { type: "string", enum: ["rank", "change", "volume", "liquidity"] },
        limit: { type: "number", description: "Max results, default 10, max 15" },
      },
      required: ["feed"],
      additionalProperties: false,
    },
  },
  {
    name: "search_token",
    description:
      "Look up a Solana token (including tokenized stocks) by name, symbol or mint address. Returns price, 24h change, volume, liquidity and market cap.",
    input_schema: {
      type: "object",
      properties: { query: { type: "string" } },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "get_market_coins",
    description:
      "Market data for established coins by CoinGecko id (e.g. solana, bitcoin, bonk, jupiter-exchange-solana): price, market cap, volume and 24h/7d/30d change. Use for majors and for comparisons.",
    input_schema: {
      type: "object",
      properties: { ids: { type: "array", items: { type: "string" }, maxItems: 6 } },
      required: ["ids"],
      additionalProperties: false,
    },
  },
  {
    name: "get_tokenized_stocks",
    description:
      "Tokenized stocks and ETFs that trade on Solana (for example xStocks): price, 24h and 7d change, market cap and volume. Use for questions about stocks, shares, ETFs or real-world assets onchain.",
    input_schema: {
      type: "object",
      properties: {
        sort_by: { type: "string", enum: ["market_cap", "change_24h", "volume"] },
        limit: { type: "number", description: "Max results, default 10, max 20" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_wallet_pnl",
    description:
      "All-time realized and unrealized profit and loss for the user's connected wallet on Solana, plus the best and weakest tokens by realized PnL with buy and sell counts and average buy price. Fails if no wallet is connected or CoinGecko has no trade history for it.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_pre_ipo_assets",
    description:
      "Pre-IPO companies (such as OpenAI, SpaceX, Anthropic) that are tokenized on Solana. Each company aggregates tokens from several issuers: returns the combined price, 24h and 7d change, market cap, volume, the issuers and the Solana mints. Use for questions about pre-IPO or private-company tokens, or which issuer's token to look at.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional company name filter, for example openai" },
        limit: { type: "number", description: "Max results, default 10, max 15" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_token_risk",
    description:
      "Risk check for a Solana token by mint address: overall level (low, medium, high) plus plain-language checks on liquidity, age, trading activity, buyers vs sellers, holder concentration, creator controls (mint/freeze authority), honeypot flag and GeckoTerminal score. Use for any safety, scam or 'is it risky' question. If you only know a name or symbol, call search_token first to get the mint.",
    input_schema: {
      type: "object",
      properties: { mint: { type: "string", description: "Solana token mint address" } },
      required: ["mint"],
      additionalProperties: false,
    },
  },
] as const;

export type ToolName = (typeof TOOLS)[number]["name"];

const r = (n: number | null, d = 2) => (n == null ? null : Number(n.toPrecision(d + 3)));

function compactToken(t: RadarToken) {
  return {
    symbol: t.symbol,
    name: t.name,
    mint: t.mint,
    price_usd: t.priceUsd,
    change_24h_pct: r(t.change24h),
    volume_24h_usd: Math.round(t.volume24h),
    liquidity_usd: Math.round(t.liquidityUsd),
    market_cap_usd: t.marketCapUsd == null ? null : Math.round(t.marketCapUsd),
    age_hours: t.createdAt ? Math.round(ageInHours(t.createdAt)) : null,
  };
}

const optNum = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

export async function runTool(name: string, input: Record<string, unknown>, ctx: ToolContext): Promise<unknown> {
  switch (name) {
    case "get_portfolio": {
      if (!ctx.address) return { error: "No wallet connected. Ask the user to connect a wallet first." };
      const p = await getPortfolio(ctx.address);
      return {
        total_usd: r(p.totalUsd),
        change_24h_usd: r(p.change24hUsd),
        change_24h_pct: r(p.change24hPct),
        holdings: p.holdings.slice(0, 20).map((h) => ({
          symbol: h.symbol,
          name: h.name,
          amount: h.amount,
          price_usd: h.priceUsd,
          value_usd: r(h.valueUsd),
          share_pct: p.totalUsd > 0 ? r((h.valueUsd / p.totalUsd) * 100) : 0,
          change_24h_pct: r(h.change24h),
        })),
      };
    }

    case "get_radar": {
      const feed = FEEDS.find((f) => f === input.feed) ?? "trending";
      const maxCap = optNum(input.max_market_cap_usd);
      const minCap = optNum(input.min_market_cap_usd);
      const minVol = optNum(input.min_volume_usd);
      const minLiq = optNum(input.min_liquidity_usd);
      const maxAge = optNum(input.max_age_hours);
      const limit = Math.min(Math.max(optNum(input.limit) ?? 10, 1), 15);

      let tokens = (await getRadarTokens(feed)).filter(
        (t) =>
          (maxCap === undefined || (t.marketCapUsd != null && t.marketCapUsd < maxCap)) &&
          (minCap === undefined || (t.marketCapUsd != null && t.marketCapUsd >= minCap)) &&
          (minVol === undefined || t.volume24h >= minVol) &&
          (minLiq === undefined || t.liquidityUsd >= minLiq) &&
          (maxAge === undefined || (t.createdAt != null && ageInHours(t.createdAt) < maxAge)),
      );
      const sortBy = input.sort_by;
      if (sortBy === "change") tokens = [...tokens].sort((a, b) => (b.change24h ?? -Infinity) - (a.change24h ?? -Infinity));
      if (sortBy === "volume") tokens = [...tokens].sort((a, b) => b.volume24h - a.volume24h);
      if (sortBy === "liquidity") tokens = [...tokens].sort((a, b) => b.liquidityUsd - a.liquidityUsd);
      return { feed, count: tokens.length, tokens: tokens.slice(0, limit).map(compactToken) };
    }

    case "search_token": {
      const query = typeof input.query === "string" ? input.query.trim().slice(0, 80) : "";
      if (!query) return { error: "Empty query" };
      return { tokens: (await searchTokens(query)).map(compactToken) };
    }

    case "get_market_coins": {
      const ids = Array.isArray(input.ids) ? input.ids.filter((i): i is string => typeof i === "string").slice(0, 6) : [];
      if (ids.length === 0) return { error: "No ids" };
      return { coins: await getMarketCoins(ids) };
    }

    case "get_tokenized_stocks": {
      const limit = Math.min(Math.max(optNum(input.limit) ?? 10, 1), 20);
      const sort = input.sort_by === "change_24h" ? "change" : input.sort_by === "volume" ? "volume" : "mcap";
      const stocks = await getTokenizedStocks();
      const key = (x: (typeof stocks)[number]) => (sort === "change" ? x.change24h : sort === "volume" ? x.volume24hUsd : x.marketCapUsd);
      const ranked = [...stocks].sort((a, b) => (key(b) ?? -Infinity) - (key(a) ?? -Infinity)).slice(0, limit);
      return {
        count: stocks.length,
        stocks: ranked.map((x) => ({
          symbol: x.symbol,
          name: x.name,
          mint: x.mint,
          price_usd: x.priceUsd,
          change_24h_pct: r(x.change24h),
          change_7d_pct: r(x.change7d),
          market_cap_usd: x.marketCapUsd == null ? null : Math.round(x.marketCapUsd),
          volume_24h_usd: x.volume24hUsd == null ? null : Math.round(x.volume24hUsd),
        })),
      };
    }

    case "get_wallet_pnl": {
      if (!ctx.address) return { error: "No wallet is connected. Ask the user to connect a wallet first." };
      const pnl = await getWalletPnl(ctx.address);
      const priced = pnl.tokens.filter((t) => t.realizedUsd != null);
      const row = (t: (typeof priced)[number]) => ({ symbol: t.symbol, realized_pnl_usd: t.realizedUsd == null ? null : Math.round(t.realizedUsd), buys: t.buys, sells: t.sells, avg_buy_price_usd: t.avgBuyUsd });
      return {
        total_realized_pnl_usd: pnl.realizedUsd == null ? null : Math.round(pnl.realizedUsd),
        total_unrealized_pnl_usd: pnl.unrealizedUsd == null ? null : Math.round(pnl.unrealizedUsd),
        tokens_traded: pnl.tokenCount,
        best: [...priced].sort((a, b) => (b.realizedUsd ?? 0) - (a.realizedUsd ?? 0)).slice(0, 5).map(row),
        weakest: [...priced].sort((a, b) => (a.realizedUsd ?? 0) - (b.realizedUsd ?? 0)).slice(0, 5).map(row),
        note: "All-time, based on onchain trades CoinGecko can see. Transfers between own wallets can skew it. Not tax advice.",
      };
    }

    case "get_pre_ipo_assets": {
      const limit = Math.min(Math.max(optNum(input.limit) ?? 10, 1), 15);
      const q = typeof input.query === "string" ? input.query.trim().toLowerCase() : "";
      const all = await getPreIpoAssets();
      const list = (q ? all.filter((a) => a.name.toLowerCase().includes(q) || a.symbol.toLowerCase().includes(q)) : all).slice(0, limit);
      return {
        count: all.length,
        assets: list.map((a) => ({
          company: a.name,
          price_usd: a.priceUsd,
          change_24h_pct: r(a.change24h),
          change_7d_pct: r(a.change7d),
          market_cap_usd: a.marketCapUsd == null ? null : Math.round(a.marketCapUsd),
          volume_24h_usd: a.volume24hUsd == null ? null : Math.round(a.volume24hUsd),
          solana_tokens: a.solanaTokenCount,
          issuers: a.issuers,
          mints: a.mints,
          page: `/asset/${a.id}`,
        })),
      };
    }

    case "get_token_risk": {
      const mint = typeof input.mint === "string" ? input.mint.trim() : "";
      if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) return { error: "A valid Solana mint address is required. Use search_token to find it." };
      const report = computeRisk(await getTokenRiskInput(mint));
      return {
        mint,
        level: report.level,
        headline: report.headline,
        summary: report.summary,
        signals_available: `${report.known} of ${report.total}`,
        checks: report.checks.map((c) => ({ check: c.label, status: c.status, detail: c.detail })),
      };
    }

    default:
      return { error: `Unknown tool ${name}` };
  }
}
