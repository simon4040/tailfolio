# Elysium Precompiles Hackathon: plan for Tailfolio

Facts below were checked on 26 Dec 2026 against the TAIKAI pages, the AI Builder Guide, the CoinGecko bounty brief and Elysium's docs. Anything not verified is marked.

## 1. What gets scored

**Main track** (judges score 1 to 10 per criterion; ties go to the higher Delivery score)

| Criterion | Weight | What it rewards |
| --- | --- | --- |
| Delivery | 40% | A clear, persuasive pitch of problem, solution and value. The demo video is the pitch. |
| Design Rationale | 25% | Why this design, and where to innovate versus use established approaches. |
| Usefulness | 25% | Who needs it, and a go-to-market plan (extra weight). |
| Intuitiveness | 10% | A first-time judge can use the core flow without help. |

**CoinGecko bounty** (judged by CoinGecko plus Elysium)

| Criterion | Weight | What it rewards |
| --- | --- | --- |
| Integration depth | 40% | CoinGecko data shapes a core action (pricing, limits, routing, alerts). "A standalone ticker scores poorly." |
| Product value and value accrual | 30% | A named user, the opportunity, and how the protocol captures value. |
| Elysium onchain data | 20% | Uses the `elysium` network endpoints (pools, trades, candles, token data). |
| Execution and demo | 10% | Works end to end and is explained clearly. |

Prizes: main track $50K / $30K / $20K (half cash, half KNTQ) plus partner credits. CoinGecko bounty: top 3 get a year of Analyst.

## 2. Rules that shape what we do and when

- Building runs **21 Jan 00:00 ET to 4 Feb 23:59 ET**. Judges "evaluate work completed during the build window". Pre-existing work is allowed but must be listed separately from build-window work, with **build-window commits** linked.
- Main track needs: a precompile used, deployed on Elysium testnet or mainnet, a demo video of at most 3 minutes, a write-up of how the precompile changes the app, deployment link and an **example transaction**, repo plus build-window commits.
- Every project must enter at least one bounty. One project per builder.
- Bounty write-up must list **every CoinGecko endpoint and the feature or decision it powers**, name the bounty, and show "Data by Coingecko API". Never commit keys.
- Recipes CoinGecko published (LP allocator, Montra launch screener) are examples. "A recipe with a new skin won't be considered."
- Before 21 Jan: register on TAIKAI, submit the team lead form, and claim the free Analyst key through the access form (free until 15 Feb).
- No code changes after submission closes; broken links can be repaired until 6 Feb 23:59 ET.

## 3. Where Tailfolio stands

Strengths: a working Solana app, an Elysium module (wallet, CoinGecko balances, Radar, HyperCore reads, alerts, share card, assistant), clear source badges, docs.

Honest gaps against the rubric:
1. **No onchain component.** Today's precompile use is `eth_call` through an RPC from a server. The checklist asks for an app "deployed on Elysium" with a transaction that shows a precompile changing behavior. A contract that reads EL1Read and enforces a rule is the strongest evidence.
2. **CoinGecko is mostly display.** The bounty wants data that drives a decision. Radar and portfolio values are useful but are not yet gating an action.
3. **Elysium onchain data is thin.** Radar relies on `elysium` pools returning rows. The bounty wants pools, trades and candles from the Elysium network.
4. **Mainnet precompile is not active yet.** On 26 Dec, `0xE15` `status()` returns empty on mainnet and answers on testnet (status 0, pin age about 260 ms). A contract that depends on EL1Read can only be demonstrated on testnet until Kinetiq enables mainnet.
5. **Stale-data handling (now added to the foundation).** The guide asks to check pin height and time and test stale or unavailable data. The app now reads `status()` at `0xE15`, shows pin age and epoch, and marks readings stale beyond 2 seconds. The contract-level check is still to build in the window.
6. **Pre-existing work.** Everything built before 21 Jan counts as pre-existing and must be disclosed.

## 3b. Verified on testnet on 26 Dec

- `status()` at `0xE15` answers (state 0, pin age about 250 ms).
- `l2Book` (`0x8F0`) returns 20 price levels per side and `l2BookInfo` (`0x8F1`) the book decimals and level counts. HyperEVM's L1Read has no book read, so order book depth is an Elysium-only capability. The app shows slippage for $1K, $10K and $100K orders from it.
- Mainnet `0xE15` still returns empty.

Supporting docs: `docs/elysium-guard-spec.md`, `docs/elysium-submission.md`, `docs/elysium-checklist.md`, `docs/pre-existing-work.md`.

## 4. Proposed centerpiece: Tailfolio Guard

One idea, both bounties: **a price and liquidity guard that other Elysium contracts and users can rely on.**

- **Onchain (testnet first):** a small contract that, in the same transaction as a protected action, checks `status()` at `0xE15` (live, pin age, epoch), reads HyperCore mark, oracle and best bid/ask through EL1Read, and rejects when the mark drifts from a caller-bound reference price, the spread is too wide, or data is stale. No funds are custodied.
- **CoinGecko decides the limits:** pool liquidity and depth from `/onchain/networks/elysium/...` set a safe maximum size and a slippage band. A CoinGecko `/simple/price` reference is the independent price check. The decision is shown with its inputs, so a judge sees what changes when liquidity or price changes.
- **Normal case versus thin market demo** (the guide's own example): same action, two inputs, two outcomes, each integration's contribution shown separately.
- **Optional stretch:** a one-click hedge through EL1Write (testnet first), only if time allows and only after the guard works.
- **Usefulness story:** users are Elysium and HyperCore traders, LPs and protocol teams. Distribution: open-source guard contract plus a dashboard that scores any Elysium pool, then integrations with Elysium DEXes.

## 5. CoinGecko endpoint plan

| Endpoint | Decision it powers |
| --- | --- |
| `/simple/price` | Independent reference price for the guard's deviation check |
| `/onchain/networks/elysium/tokens/{address}/pools` | Which pool to size against; depth for the maximum safe trade |
| `/onchain/networks/elysium/pools/{address}/ohlcv/{timeframe}` | Volatility band for the slippage limit |
| `/onchain/networks/elysium/pools/{address}/trades` | Early-trading and buyer-concentration flags |
| `/onchain/networks/elysium/tokens/{address}/info` | Launch risk score: GT score, honeypot, holders, authorities |
| `/onchain/wallets/{address}/balances?networks=elysium` | Portfolio and per-holding guard checks |
| `/onchain/networks/{network}/trending_pools`, `/new_pools` | Radar discovery |

Verify every response shape against the Analyst key before relying on it.

## 6. Timeline

- **Now to 20 Jan (prep, allowed and counted as pre-existing):** register, team form, Analyst key, read EL1Read specs, probe testnet reads, write the contract spec and test plan, keep the Elysium foundation stable, record the pitch outline.
- **21 Jan to 4 Feb (build, judged):** guard contract and tests, deploy to testnet and record a transaction, wire CoinGecko limits, Elysium pool data views, demo flow, README write-up, video.
- **Last 48 hours:** freeze features, test every link signed out, record the video, submit a day early.

## 7. Delivery (40%) checklist

- A 3-minute video: problem in 20 seconds, live deployed flow, the thin-market versus normal comparison, the precompile transaction on the explorer, the CoinGecko endpoint list on screen.
- One complete action a judge can try without a wallet (preview address and a guarded check).
- A write-up with: user problem, what each integration contributes, pre-existing versus build-window work, deployment link, example transaction.

## 8. Risks

- Mainnet precompile may not be active during the window; keep a working testnet deployment and say so plainly.
- Elysium pools on CoinGecko may be few; use HyperEVM pools for comparison and clearly label networks.
- Scope: a contract plus data views is enough. Add a hedge only after the guard works.
