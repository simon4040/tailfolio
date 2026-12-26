# Pre-existing work (before the Elysium build window)

The Elysium Precompiles Hackathon judges "work completed during the build window" (21 Jan 2027 00:00 ET to 4 Feb 2027 23:59 ET) and asks teams to separate pre-existing work from build-window work. This file is the baseline.

## Baseline

- Tag the repository the day before the window opens: `git tag pre-elysium-window && git push origin pre-elysium-window` (or create the tag from GitHub on the last commit made on or before 20 Jan).
- Commits made after that tag are the build-window commits linked in the submission.
- Last baseline commit recorded while writing this file: `4a4d228` (24 Dec 2026), plus the working-tree changes listed below.

## What existed before the window

**Tailfolio for Solana** (built for a separate hackathon): portfolio, health card, PnL, Radar (crypto, stocks, pre-IPO), token pages with risk check and terminal, compare, watchlist, alerts, share cards, AI assistant. Not part of this submission.

**Tailfolio on Elysium, read-only foundation** (`/elysium`):

| Area | Files |
| --- | --- |
| Wallet and shell | `lib/elysium/use-evm-wallet.ts`, `components/elysium/evm-wallet-button.tsx`, `elysium-app.tsx`, `wallet-card.tsx` |
| HyperCore reads over RPC | `lib/elysium/chains.ts`, `lib/elysium/hypercore.ts`, `app/api/elysium/hypercore`, `account`, `depth`, `components/elysium/hypercore-panel.tsx` |
| CoinGecko data | `lib/elysium/prices.ts`, `portfolio.ts`, `history.ts`, `radar.ts`, `quotes.ts` and their routes |
| Portfolio, Radar, alerts, share card | `portfolio-card.tsx`, `elysium-radar.tsx`, `performance-chart.tsx`, `alert-*.tsx`, `notification-center.tsx`, `alerts-panel.tsx`, `app/api/share/elysium-portfolio` |
| Assistant | `lib/elysium/assistant-tools.ts`, `app/api/elysium/chat` |

What this foundation does today: reads HyperCore through the precompiles with an RPC (`eth_call`), values holdings with CoinGecko, discovers long-tail tokens, and shows pin health and order book depth on testnet. It has **no smart contract** and **no onchain transaction**.

## What is planned for the window (to be committed on or after 21 Jan)

- The Tailfolio Guard contract and its tests (see `docs/elysium-guard-spec.md`).
- Deployment to Elysium testnet and the example transactions.
- CoinGecko-driven limits that feed the guard, using the `elysium` network endpoints.
- Guard views in the app, the demo flow, the write-up and the video.

Anything not listed under "built during the window" in the final write-up is pre-existing.
