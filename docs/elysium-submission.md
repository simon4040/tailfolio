# Elysium Precompiles Hackathon: submission write-up (draft)

Fill the bracketed parts during the build window. Remove this line before submitting.

## Entries

- Main track: **yes** (precompile used, deployed on Elysium testnet)
- Bounty: **Coingecko, Best DeFi Protocol Powered by the Coingecko API**
- Lead: [name, TAIKAI profile link]. Contributors and roles: [list]

## The user and the problem

Elysium and HyperCore traders, LPs and protocol teams act on prices and liquidity they cannot independently check. A stale HyperCore snapshot, a drifting mark, a wide spread or a thin book can turn a normal action into a loss, and most apps cannot see any of these before they act.

## What we built

**Tailfolio Guard**: an onchain guard other Elysium contracts and users can call, plus a dashboard. [One paragraph, filled in from what is actually deployed.]

## How the precompile changes the app

[Name the precompiles used (`0xE15` status, `0x806`, `0x807`, `0x80E`, `0x8F0`/`0x8F1`), the decision that depends on them, and a before/after: without EL1Read the contract would have to trust an oracle push or an offchain price.] Link the deployment and example transactions in the evidence table.

## What each integration contributes

| Integration | Contribution | Shown separately in the demo by |
| --- | --- | --- |
| CoinGecko API | Reference price and maximum safe size (from pool liquidity and depth) | Changing pool liquidity moves the limit |
| EL1Read | Live pin health, mark, spread and book depth enforced in the same transaction | A thin market flips the verdict |

## CoinGecko endpoints and the decision each powers

| Endpoint | Decision or feature |
| --- | --- |
| `/simple/price` | Reference price for the guard's deviation check; valuation |
| `/onchain/networks/elysium/tokens/{address}/pools` | Pool selection; depth for the maximum safe trade |
| `/onchain/networks/elysium/pools/{address}/ohlcv/{timeframe}` | Volatility band for the slippage limit; charts |
| `/onchain/networks/elysium/pools/{address}/trades` | Early-trading and buyer-concentration flags |
| `/onchain/networks/elysium/tokens/{address}/info` | Launch risk score (GT score, honeypot, holders, authorities) |
| `/onchain/wallets/{address}/balances?networks=elysium` | Portfolio and per-holding checks |
| `/onchain/networks/{network}/trending_pools`, `/new_pools` | Radar discovery |
| `/coins/{id}/market_chart` | Performance chart |

Mark each row "pre-existing" or "built in the window" in the final version. Data by Coingecko API is shown wherever the data appears.

## Evidence

| Item | Link |
| --- | --- |
| Network | Elysium testnet (99801) |
| Contract address and explorer link | [ ] |
| Example transaction: normal case | [ ] |
| Example transaction: thin market | [ ] |
| Demo (try one complete action) | [ ] |
| Video (3 minutes or less) | [ ] |
| Repository and build-window commits | [ ] |

## Pre-existing versus build-window work

Pre-existing: see `docs/pre-existing-work.md` (tag `pre-elysium-window`). Built in the window: [list from the commit log].

## Go to market

Open-source guard contract and an integration guide for Elysium DEXes and lending protocols; the dashboard scores any Elysium pool so users see the verdict before they trade; distribute through Elysium and HyperCore builder channels and CoinGecko's featured-team spots. [Add concrete first users and partners.]

## Three-minute video outline

1. 0:00 to 0:20. The problem: acting on a price you cannot check.
2. 0:20 to 1:10. Live demo, normal case: a guarded action passes; show the CoinGecko inputs and the EL1Read reads on screen, then the transaction on the explorer.
3. 1:10 to 2:00. Thin market: the same action is blocked or resized; show which input changed the verdict.
4. 2:00 to 2:30. How the precompile changes what the app can do, in one sentence and one diagram.
5. 2:30 to 3:00. Who uses it, how it reaches them, and what comes next.
