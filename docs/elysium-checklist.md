# Elysium Precompiles Hackathon: checklist

Dates are US Eastern. All January and February dates are 2027.

## Before 21 Jan

- [ ] Register on TAIKAI (every builder registers individually). Registration and team changes close 21 Jan 00:00 ET.
- [ ] Submit the team name and the lead's TAIKAI profile through the team lead form.
- [ ] Fill in the CoinGecko access form with your TAIKAI profile and claim the free Analyst key (free until 15 Feb). Keep it in `.env.local`, never in the repo.
- [ ] Claim the other offers you will use (Alchemy RPC credits, QuickNode, Codex). One claim per team.
- [ ] Create the `pre-elysium-window` tag on the last pre-window commit (see `docs/pre-existing-work.md`).
- [ ] Fund a testnet-only deployer wallet from the Elysium faucet.
- [ ] Re-check the Bounties page on 21 Jan for the full sponsor lineup.

## Build window (21 Jan to 4 Feb)

- [ ] Guard contract and tests committed (see `docs/elysium-guard-spec.md`).
- [ ] Deploy to Elysium testnet. Save the address, the explorer link and an example transaction for each demo case.
- [ ] CoinGecko limits feed the guard (reference price, maximum size); every endpoint documented with the decision it powers.
- [ ] Elysium onchain data in the app: pools, trades, candles and token info from the `elysium` network endpoints.
- [ ] Stale and unavailable data handled and shown (pin age, epoch, empty reads).
- [ ] Demo flow a judge can run without a wallet, with one complete action.
- [ ] "Data by Coingecko API" visible wherever data appears.

## Submission (due 4 Feb 23:59 ET)

- [ ] One project. Lead named, TAIKAI profile linked, each contributor's role listed.
- [ ] Main track entered, plus the CoinGecko bounty named.
- [ ] Write-up: user problem, what was built, what each integration contributes, **pre-existing versus build-window work**.
- [ ] Working demo link and steps to try one complete action.
- [ ] Video of at most 3 minutes.
- [ ] Network, deployment link, example transaction, and how the precompile changes the app's behavior.
- [ ] Source repository and build-window commits (grant read access to Elysium and judges if private).
- [ ] CoinGecko endpoint table (see `docs/elysium-submission.md`).
- [ ] Test every public link while signed out. Submit a day early.
- [ ] No code changes after submission closes. Link repairs are allowed until 6 Feb 23:59 ET.
