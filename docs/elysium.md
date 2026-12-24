# Tailfolio on Elysium

Tailfolio's EVM side for the Elysium Precompiles Hackathon. It lives under `/elysium` in the same Next.js app as the Solana app and shares none of its wallet or data code, so the Solana experience is untouched.

Status: first working slice. Wallet connect, a portfolio, and live HyperCore reads through Elysium's EL1Read precompile are built and running. Radar, alerts and share cards for Elysium are the next steps (see Roadmap).

## What a judge can try in one minute

1. Open `/elysium`.
2. Watch the **HyperCore block** and the four market cards (HYPE, BTC, ETH, SOL) update every 5 seconds. Each card shows the same market from three places: CoinGecko, Elysium's precompile and HyperEVM's L1Read.
3. Connect any EVM wallet (the app offers to add Elysium Testnet), or paste any `0x` address to preview it read-only.
4. Open "Verify these reads yourself" and run the `cast call` command against the public Elysium testnet RPC.

## Architecture

```
Browser (Next.js, mobile-first)
  /elysium
   |-- useEvmWallet (EIP-1193 / EIP-6963)   native HYPE balance via viem -> Elysium testnet RPC
   |-- polls /api/elysium/hypercore  (5s)
   |-- polls /api/elysium/prices     (30s)
   |-- polls /api/elysium/account    (15s)

Server routes (no keys in the browser)
  /api/elysium/hypercore  -> viem eth_call to precompiles on
        1. Elysium testnet (99801)     native EL1Read          https://testnet-rpc.elysium.kinetiq.xyz
        2. HyperEVM (999)              L1Read, same ABI        https://rpc.hyperliquid.xyz/evm
  /api/elysium/account    -> position (0x800) and withdrawable (0x803) for the address
  /api/elysium/prices     -> CoinGecko /simple/price
```

Separation of data, enforced in code and in the UI:

| Folder | Data | Badge in the UI |
| --- | --- | --- |
| `src/lib/elysium/prices.ts` | CoinGecko only | `COINGECKO API` |
| `src/lib/elysium/hypercore.ts` | Precompile reads only | `ELYSIUM EL1READ`, `HYPEREVM L1READ` |

The two are joined only in the UI, where the gap between them is shown (in basis points) and labeled.

## Elysium precompile integration

Elysium's EL1Read keeps the HyperEVM L1Read address layout (`0x…0800` to `0x…08ff`), so one ABI works on both chains. Calls used:

| Precompile | Address | Input | Used for |
| --- | --- | --- | --- |
| `l1BlockNumber` | `0x…0809` | none | HyperCore block height shown in the header |
| `perpAssetInfo` | `0x…080a` | `uint32 perp` | Verifies each coin's index and reads `szDecimals` |
| `markPx` | `0x…0806` | `uint32 perp` | Mark price |
| `oraclePx` | `0x…0807` | `uint32 perp` | Oracle price (mark vs oracle sanity) |
| `bbo` | `0x…080e` | `uint32 perp` | Best bid and offer, spread in basis points |
| `position` | `0x…0800` | `address, uint16 perp` | The connected account's perp positions |
| `withdrawable` | `0x…0803` | `address` | The account's withdrawable USDC |

Decoding: prices are integers scaled by `10^(6 - szDecimals)`. `perpAssetInfo` returns a dynamic struct, decoded as a tuple.

Perp indices differ between HyperCore testnet and mainnet (for example SOL is 0 on Elysium testnet and 5 on mainnet). The app keeps a hint per chain but never trusts it: every read first calls `perpAssetInfo(index)` and checks the returned coin name, and falls back to the HyperCore `meta` universe if the hint is stale.

### How the precompile improves the app

- **Venue quote vs market price.** For each asset the app shows CoinGecko's price next to the HyperCore mark and the gap in basis points, labeled In line, Drifting or Large gap.
- **Thin-book warning.** The bid and ask spread from `bbo` flags markets whose book is too thin to trust (a mark can look fine while the spread is thousands of basis points; the testnet HYPE market shows this today).
- **Exposure at the venue's mark.** HyperCore positions are valued at the precompile mark, not at an index price.
- **Freshness you can show.** Every response carries the HyperCore block height, and a failing or stale read is shown as unavailable instead of being silently replaced.

### Verify yourself

```
cast call 0x0000000000000000000000000000000000000806 \
  $(cast abi-encode "f(uint32)" 3) \
  --rpc-url https://testnet-rpc.elysium.kinetiq.xyz
```

## CoinGecko API

Every endpoint, and the product decision it powers.

| Endpoint | Status | Product decision it powers |
| --- | --- | --- |
| `GET /simple/price` (`hyperliquid`, `bitcoin`, `ethereum`, `solana`, `include_24hr_change`) | Built | Portfolio valuation, 24h change, and the market reference for the precompile gap check |
| `GET /coins/markets?category=hyperliquid-ecosystem` | Planned | Long Tail Radar: low-cap screener with market cap and volume filters |
| `GET /onchain/networks/{hyperevm \| elysium}/new_pools` and `/trending_pools` | Planned | Newly listed and trending long-tail tokens, with pool age and liquidity |
| `GET /onchain/simple/networks/{network}/token_price/{addresses}` | Planned | Valuing ERC-20 holdings by contract address |
| `GET /coins/{id}/market_chart` | Planned | Portfolio performance chart |

CoinGecko's on-chain network list includes `hyperevm`, `hyperliquid` and `elysium`. Pool coverage for `elysium` is empty in the public list today, so Radar starts on `hyperevm` and will include `elysium` as soon as it is indexed.

## Honest status and limits

- The native EL1Read precompile answers on Elysium testnet today (checked against the public RPC on 24 Dec 2026). Kinetiq has not published its final interface, so the app uses the HyperEVM L1Read layout that the chain mirrors. If the interface changes, only `src/lib/elysium/hypercore.ts` and `chains.ts` change.
- Testnet HYPE has no market value. The portfolio values it at CoinGecko's live mainnet price and says so.
- Elysium mainnet (chain 99901) is not configured yet. Adding it is a small change in `chains.ts`, but transactions on mainnet involve real funds, so it needs an explicit go-ahead first.
- The app reads only. It never asks the wallet to sign a transaction, and no contract needs to be deployed.

## Roadmap

1. Long Tail Radar on CoinGecko on-chain data (filters: market cap, volume, liquidity, age) plus a trending long-tail section.
2. ERC-20 holdings valued by contract address, and a portfolio performance chart.
3. Price alerts and shareable portfolio cards, reusing Tailfolio's existing alert and card code.
4. Elysium mainnet config once confirmed.
