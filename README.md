<h1 align="center">Tailfolio</h1>

<p align="center"><b>Every token you hold. Every token worth finding.</b></p>

<p align="center">
  <a href="https://tailfolio.vercel.app">Live app</a> ·
  <a href="https://youtube.com/shorts/KDlXWLbO26s">Demo video</a> ·
  <a href="https://x.com/simnojie/status/2128440216595931363">X post</a> ·
  <a href="#how-coingecko-api-is-used">How CoinGecko is used</a> ·
  <a href="#how-solana-is-used">How Solana is used</a>
</p>

<p align="center">
  <img src="tailfolio/docs/screenshots/radar.png" alt="Long Tail Radar with live Solana token cards" width="100%" />
</p>

<p align="center">
  <a href="https://youtube.com/shorts/KDlXWLbO26s">▶ <b>Watch the demo video</b></a>
</p>

<p align="center">
  <img src="tailfolio/docs/screenshots/token.png" alt="Token page with price, actions and a plain-language risk check" width="100%" />
</p>

<table>
  <tr>
    <td width="40%"><img src="tailfolio/docs/screenshots/terminal.png" alt="In-app candlestick terminal with pool activity" /><br /><sub><b>In-app terminal:</b> candles, volume, pools and live trades, no redirect.</sub></td>
    <td width="40%"><img src="tailfolio/docs/screenshots/stocks.png" alt="Tokenized stocks feed" /><br /><sub><b>Tokenized stocks:</b> a Crypto | Stocks switch on the Radar.</sub></td>
    <td width="20%" align="center"><img src="tailfolio/docs/screenshots/portfolio.png" alt="Portfolio on mobile with a connected wallet" /><br /><sub><b>Portfolio on mobile</b></sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="tailfolio/docs/screenshots/assistant.png" alt="AI assistant with suggested prompts next to the watchlist" /><br /><sub><b>AI assistant and watchlist:</b> answers come from live CoinGecko tool results and say when data is missing.</sub></td>
    <td width="20%" align="center"><img src="tailfolio/docs/screenshots/mobile-token.png" alt="Mobile token page" /><br /><sub><b>Token page on mobile</b></sub></td>
  </tr>
</table>

Tailfolio is a Solana portfolio tracker and discovery app built on CoinGecko data. Connect a wallet (or paste any address) to see every token you hold, from SOL to tokenized stocks, priced live. Then explore the long tail with a Radar of new and trending tokens, a plain-language risk check, and a full in-app trading terminal for each one.

Built for the **CoinGecko API x Superteam "Long Tail" hackathon**, Consumer Apps track.

## Contents

- [Why Tailfolio](#why-tailfolio)
- [Features](#features)
- [How CoinGecko API is used](#how-coingecko-api-is-used)
- [How Solana is used](#how-solana-is-used)
- [Built during the hackathon](#built-during-the-hackathon)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [Known limitations](#known-limitations)
- [Data attribution](#data-attribution)

## Why Tailfolio

Many wallet apps only price well-known tokens, so the rest of your wallet shows up as unpriced or missing. Tailfolio prices every SPL and Token-2022 token it can find in CoinGecko's on-chain data, then helps you discover what is moving beyond the top 100. It is built to be understood without crypto jargon: clear numbers, plain-language states, and one-tap actions.

## Features

**Know what you hold**
- **Portfolio**: connect any Solana wallet, or preview any address read-only. See SPL and Token-2022 balances (including tokenized stocks) priced live, with total value, 24h change, an allocation chart, 7D and 30D performance, search, sorting and a shareable image card.
- **Portfolio health**: a collapsible daily snapshot. A short factual brief, what you hold (core assets, stablecoins, stocks, other tokens), how concentrated you are, today's best and weakest movers, and a risk check on your largest other tokens. An Ask AI button explains it in plain language.
- **Stocks in your wallet**: tokenized stocks you hold are labelled, with a Crypto | Stocks split and an All, Crypto, Stocks filter.

**Find what is next**
- **Long Tail Radar**: Trending, New pools and Top volume feeds with filters for market cap, volume, liquidity, age and 24h change, plus a dedicated long-tail mode, and one-tap Quick picks (Deeper liquidity, Fresh with liquidity, Momentum, Big volume). It refreshes every 60 seconds.
- **Search anywhere**: press Ctrl/Cmd+K (or `/`, or tap the search button) to find any Solana token or tokenized stock by name, ticker or mint address, with recent searches and full keyboard navigation.
- **Pre-IPO tokens and one-company-many-issuers**: a third Radar option, Crypto | Stocks | Pre-IPO, lists private companies such as OpenAI, SpaceX and Anthropic that are tokenized on Solana. Each company opens an asset page that groups every issuer's token with price, liquidity, volume, a risk check and the price gap between issuers, plus a one-tap comparison chart. Pre-IPO and stock tokens held in a wallet show as "Real-world assets" in the Portfolio.
- **Profit and loss**: all-time realized and unrealized PnL for a wallet, with the best and weakest trades and the average buy price and gain or loss on each holding. It comes from CoinGecko's onchain wallet PnL data.
- **Holders**: a Holders tab in every token terminal shows the top 10 wallets with their share of supply, how concentrated ownership is, and how the holder count changed over 30 days.
- **Installable**: add Tailfolio to a phone's home screen for a full-screen app experience with shortcuts to Radar, Compare and Watchlist.
- **Loud vs real and share cards**: every token page shows 24h volume against pool liquidity (for example, 42x) with a plain-language read, and can turn it into a shareable image. The Radar can also generate a "top launches" image of the tokens currently leading the New pools, Trending or Top volume feed. Both images are built from CoinGecko data on the server and include the CoinGecko credit.
- **Compare tokens**: put up to four Solana tokens or tokenized stocks side by side with one normalized price-change chart (24H, 7D, 30D) and a table of price, liquidity, volume, market cap, age and risk check. The link is shareable and previews as a card with the actual chart on X and Telegram. A Share card button also saves the comparison as a premium image. You can start a comparison from any token page or from your watchlist.
- **Tokenized stocks**: a Crypto | Stocks switch at the top of Radar lists stocks and ETFs that trade on Solana (such as xStocks) with price, 24h and 7d change, market cap and volume. Each opens the full token page.
- **Watchlist and alerts**: save tokens with one tap (with Undo) and see live prices. Tap the bell on any token, stock or watchlist card to set a price alert above or below a level, a liquidity-drop alert, or a one-tap alert for a 5%, 10% or 25% move either way. Fired alerts appear in a header notification center with an unread count, and as device notifications if you allow them. Alerts are checked every minute while Tailfolio is open.

**Understand a token before you act**
- **Risk check**: every Solana token page opens with a plain-language verdict (lower, medium or high risk) built from liquidity, token age, trading activity, buyers vs sellers, holder concentration, creator controls (mint and freeze authority), the honeypot flag and the GeckoTerminal score, each explained in one sentence. Radar cards warn about thin liquidity, brand-new pools and hype volume. It never says a token is safe.
- **In-app terminal**: a candlestick or line chart with volume (1m to 1d) and infinite history scroll, a pool selector, buy/sell pressure and activity stats, a live trades feed with filters, and a list of pools. Your chart settings and chosen pool are remembered.

**Ask and share**
- **AI assistant**: ask about your portfolio, the Radar, tokenized stocks or any token. Answers come from live CoinGecko tool results, state whether live data was used, and admit when there is not enough data.
- **Shareable**: every token page has its own social preview card (logo, price, 24h change, risk level and a mini chart), so a link posted on X or Telegram shows the live picture. The portfolio also has a share image.

## Tailfolio on Elysium (EVM)

The same app also has an EVM side at `/elysium` on Elysium mainnet, built for the Elysium Precompiles Hackathon. It is isolated from the Solana app (separate routes, wallet, API routes and code under `src/lib/elysium` and `src/components/elysium`) and is read-only: it never asks a wallet to sign.

- **Portfolio:** connect any EVM wallet (or paste an address) to see every token on Elysium with CoinGecko prices, plus HyperCore withdrawable USDC and perp positions.
- **Radar:** low-cap and newly listed tokens on Elysium and HyperEVM from CoinGecko on-chain pools, with market cap, liquidity, volume and age filters and quick risk flags.
- **HyperCore:** mark, oracle and best bid and offer read from Elysium's EL1Read precompile (and HyperEVM's L1Read), shown against CoinGecko's price with the gap in basis points. EL1Read is live on Elysium testnet and not yet on mainnet, so the app labels each source and switches to the native precompile automatically once it answers on mainnet.
- **Depth and health:** pin age and epoch from `status()`, and order book depth with slippage for a given order size from EL1Read's `l2Book` extension (live on testnet).
- **Hackathon docs:** the plan, the Tailfolio Guard contract spec, the submission write-up draft, the checklist and the pre-existing work baseline are in [`docs/`](docs/) (`elysium-hackathon-plan.md`, `elysium-guard-spec.md`, `elysium-submission.md`, `elysium-checklist.md`, `pre-existing-work.md`).
- **Performance, alerts and sharing:** an estimated performance chart (24H, 7D, 30D), price and liquidity alerts with a notification bell, and a shareable portfolio card that hides the balance by default.
- Full write-up, the precompile addresses and the CoinGecko endpoint table: [docs/elysium.md](docs/elysium.md).

## How CoinGecko API is used

CoinGecko data is the core of the product: every price, chart, ranking, pool and trade in the app comes from it. All requests are made server-side with the Pro API (`x-cg-pro-api-key`) in `tailfolio/src/lib/coingecko.ts`, so the API key never reaches the browser. Responses are cached with short revalidation windows, and rate limits (HTTP 429) are surfaced as friendly retry messages.

| Endpoint | Used for |
| --- | --- |
| `/simple/price` | SOL price and 24h change |
| `/onchain/simple/networks/solana/token_price/{mints}` | Live price and 24h change for every held token |
| `/onchain/networks/solana/tokens/multi/{mints}` | Token names and logos, live watchlist refresh |
| `/onchain/networks/solana/trending_pools`, `/new_pools`, `/pools` | Radar feeds: Trending, New pools, Top volume |
| `/onchain/search/pools` | Token search (Radar and assistant) |
| `/onchain/networks/solana/tokens/{mint}`, `/info`, `/pools` | Token page stats, description, pool list and per-window activity, plus the risk check (holders, creator controls, honeypot flag, GeckoTerminal score) |
| `/onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}` | Terminal candles, portfolio performance history |
| `/onchain/networks/solana/pools/{pool}/trades` | Live trades feed |
| `/coins/{id}`, `/coins/markets`, `/coins/{id}/market_chart` | Token pages by CoinGecko id, market comparisons, history for established coins |
| `/coins/markets?category=tokenized-stock` (falls back to `xstocks-ecosystem`) and `/coins/{id}` | Tokenized stocks feed: market data plus each token's Solana mint |
| `/rwas/list`, `/rwas/{id}` (with `tokens`, `tokenized_market_data` and `perps_market_data`) | Pre-IPO companies, their tokens and issuers on Solana, aggregated price and perps data |
| `/onchain/wallets/{address}/pnl` | Profit and loss, average buy price per holding |
| `/onchain/networks/solana/tokens/{mint}/top_holders`, `/holders_chart` | Holders tab: top wallets, concentration and 30-day holder trend |

## How Solana is used

- **Wallets**: `@solana/wallet-adapter` with Wallet Standard auto-detection (Phantom, Solflare, Backpack and others). Connecting is read-only: Tailfolio never requests signatures or transactions.
- **Onchain balances**: Solana JSON-RPC (`getBalance`, `getTokenAccountsByOwner` with `jsonParsed` for both the Token and Token-2022 programs), so every SPL balance and tokenized stock is found without an indexer.
- **Onchain market data**: DEX pools, liquidity, candles and trades for Solana tokens come from CoinGecko's on-chain endpoints.
- **Explorer links**: transactions and wallets in the trades feed link to Solscan.

## Built during the hackathon

Tailfolio was built during the hackathon window (1 to 15 December 2026). The repository history starts on 2 December 2026, and every feature listed above was built in this window.

The AI assistant uses Google Gemini with function calling over the same CoinGecko-backed tools the app uses (portfolio, Radar, token search, market data, tokenized stocks, token risk). It is instructed to answer only from tool results, to say so plainly when data is missing, and never to give buy or sell instructions.

## Tech stack

Next.js 15 (App Router) and React 19, TypeScript, Tailwind CSS 4, Recharts, TradingView Lightweight Charts, Framer Motion, Solana wallet adapter and web3.js, Google Generative AI SDK. Deployed on Vercel.

## Getting started

Prerequisites: Node 20+ and [pnpm](https://pnpm.io).

```bash
cd tailfolio
pnpm install
cp .env.example .env.local   # then fill in your keys
pnpm dev                     # http://localhost:3000
```

Other scripts: `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm start`.

### Environment variables

All variables are server-only and none use the `NEXT_PUBLIC_` prefix. Never commit `.env.local`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `COINGECKO_API_KEY` | Yes | CoinGecko Pro or Analyst key (on-chain endpoints need a paid plan) |
| `COINGECKO_API_BASE` / `COINGECKO_API_HEADER` | No | Override the host and header (defaults to the Pro host and `x-cg-pro-api-key`) |
| `SOLANA_RPC_URL` | Recommended | Dedicated mainnet RPC (Helius, Triton, etc.). The public endpoint is rate-limited |
| `GEMINI_API_KEY` | For the assistant | Google Gemini key. Get one free at https://aistudio.google.com/apikey |
| `GEMINI_MODEL` | No | Model override (defaults to `gemini-3.5-flash-lite`) |
| `SITE_URL` | No | Public URL used for social share images. On Vercel it falls back to the production domain |

### Deploy

Import the repository into Vercel, set **Root Directory** to `tailfolio`, add the environment variables above, and deploy.

## Project structure

```
tailfolio/
  docs/screenshots/   screenshots used in this README
  src/
    app/              routes: portfolio (/), radar, watchlist, assistant, token/[id]
      api/            portfolio, tokens, stocks, risk, chat, share, terminal (ohlcv, trades, pools)
    components/       portfolio, radar, token, terminal, watchlist, tokens, alerts, share, assistant, brand
    lib/              coingecko.ts (server-only API client), portfolio, risk, assistant-tools, hooks and stores
```

## Known limitations

- Portfolio performance history is estimated from current balances and historical prices (top 8 holdings). It is not transaction-accurate.
- Watchlist, alerts, chart settings and chat history live in the browser. Alerts only fire while a tab is open.
- The chat rate limiter is in-memory per server instance. Use Upstash or Redis for multi-instance deployments.
- Trades cover roughly the last 24 hours, and the terminal uses polling (a few seconds) rather than a live stream.
- The risk check uses public onchain signals and cannot catch every scam. A lower risk read is not a safe one.

## Data attribution

Market data is powered by [CoinGecko API](https://www.coingecko.com/en/api) and on-chain data by [GeckoTerminal](https://www.geckoterminal.com). The official CoinGecko API and GeckoTerminal logos, each linked to its source with "Powered by CoinGecko API" and "On-chain data provided by GeckoTerminal" wording, appear in the site footer on every page and directly under the token chart; the AI assistant links its live-data note, and the share image carries the credit as text. Tailfolio is an independent project and is not endorsed by or affiliated with CoinGecko. Tailfolio is for information only and is not financial advice.
