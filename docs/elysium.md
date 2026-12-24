# Tailfolio on Elysium

The EVM side of Tailfolio, built for the Elysium Precompiles Hackathon and the CoinGecko bounty. It lives at `/elysium` and is isolated from the Solana app: separate routes, wallet, API routes and code (`src/lib/elysium`, `src/components/elysium`, `src/app/api/elysium`). The only shared pieces are generic helpers (formatters, data credit, the polling hook).

## What it does

| Tab | What you see | Data |
| --- | --- | --- |
| Portfolio | Every token on an Elysium address with value, 24h change and total, plus HyperCore withdrawable USDC and perp positions | CoinGecko wallet balances, HyperCore precompiles |
| Radar | Low-cap and newly listed tokens on Elysium and HyperEVM with market cap, liquidity, volume and age filters, a trending long-tail view and quick risk flags | CoinGecko on-chain pools |
| HyperCore | Mark, oracle, best bid and offer and block height for HYPE, BTC, ETH and SOL, with the gap to CoinGecko in basis points | Precompiles and CoinGecko |

Also on the Elysium side:

- **Performance chart** (Portfolio tab): estimated value of today's holdings over 24H, 7D or 30D, priced with CoinGecko history. It says how much of the value it covers.
- **Price alerts:** a bell on every Radar token and portfolio row. Alert on price above or below a level, on liquidity falling below a level, or on a 5%, 10% or 25% move either way. A notification bell lists fired and waiting alerts, and device notifications work if allowed. Alerts are checked every minute while the Elysium page is open and are stored in the browser.
- **Share card:** a 1200x630 image of the Elysium portfolio with allocation and 24h change. The balance is hidden unless you switch it on.

The app only reads. It never asks a wallet to sign and no contract is deployed.

## Networks

| Network | Chain id | RPC | Role |
| --- | --- | --- | --- |
| Elysium mainnet | 99901 | `https://rpc.elysium.kinetiq.xyz` | The network the app targets (wallet connect and switch, balances) |
| HyperEVM mainnet | 999 | `https://rpc.hyperliquid.xyz/evm` | Reference source for the same HyperCore reads (same precompile addresses and ABI) |
| Elysium testnet | 99801 | `https://testnet-rpc.elysium.kinetiq.xyz` | Developer proof only, behind a disclosure in the HyperCore tab |

## Elysium precompile integration

Elysium's HyperCore read precompile (EL1Read) keeps the HyperEVM L1Read address layout, `0x…0800` to `0x…08ff`. Tailfolio calls these with `eth_call`:

| Address | Call | Used for |
| --- | --- | --- |
| `0x…0806` | `markPx(uint32 perp)` | Mark price |
| `0x…0807` | `oraclePx(uint32 perp)` | Oracle price |
| `0x…080e` | `bbo(uint32 asset)` | Best bid and offer, spread |
| `0x…080a` | `perpAssetInfo(uint32 perp)` | Coin name and `szDecimals` (also verifies the perp index) |
| `0x…0809` | `l1BlockNumber()` | HyperCore block height, and the "is it switched on" probe |
| `0x…0800` | `position(address, uint16)` | Account perp positions |
| `0x…0803` | `withdrawable(address)` | Account withdrawable USDC |

Prices are integers scaled by `10^(6 - szDecimals)`. Perp indices differ between chains, so they are looked up by coin name and verified against `perpAssetInfo` on every read, never trusted from a hint.

### Honest status (checked 24 Dec 2026)

- **Elysium testnet:** EL1Read answers. Mark, oracle, best bid and offer, metadata and block height all return data.
- **Elysium mainnet:** the precompile addresses have no code yet (Kinetiq ships them in an ArbOS upgrade). `l1BlockNumber` returns empty data. Tailfolio detects this and shows "not active on mainnet yet" instead of an error.
- **Automatic switch:** each load probes Elysium mainnet first. When EL1Read starts answering there, the app uses it as the primary source with no code change. Until then the same HyperCore data is read through HyperEVM's L1Read, labelled as such.
- **Source labels:** every precompile number carries a badge: Elysium EL1Read or HyperEVM L1Read. CoinGecko numbers carry a CoinGecko badge. The two are never blended.

### How the precompile data improves the app

1. **Pricing check:** CoinGecko is an index price. HyperCore mark and oracle are what the venue quotes. The gap in basis points flags drift between them.
2. **Book health:** the best bid and offer spread flags a thin book ("Thin book" above 300 bps) before a number is trusted.
3. **Exposure:** HyperCore perp positions are valued at the precompile mark instead of a delayed index.
4. **Account state without bridging:** `position` and `withdrawable` read the user's HyperCore account directly from the EVM.
5. **Freshness:** the response carries the HyperCore block height, so a stale feed is visible.

## CoinGecko API usage

| Endpoint | Where it is used | Product decision it powers |
| --- | --- | --- |
| `GET /simple/price` | Valuation reference for HYPE, BTC, ETH, SOL | The market reference every precompile price is compared against |
| `GET /onchain/wallets/{address}/balances?networks=elysium` | Portfolio tab | Full holdings with price, value and 24h change, no hand-made token list (Analyst plan and above) |
| `GET /onchain/networks/{elysium\|hyperevm}/trending_pools` | Radar, Trending | Trending long-tail tokens |
| `GET /onchain/networks/{elysium\|hyperevm}/new_pools` | Radar, New pools | Newly listed tokens and pool age |
| `GET /onchain/networks/{elysium\|hyperevm}/pools` (sorted by 24h volume) | Radar, Top volume | Where real trading is happening |
| `GET /onchain/networks/{elysium\|hyperevm}/tokens/multi/{addresses}` | Alert checks | Current price and pool liquidity for tokens with alerts |
| `GET /coins/{id}/market_chart` | Performance chart | Historical prices for holdings that have a CoinGecko coin id |

Radar filters (market cap, liquidity, volume, age) and the quick risk flags (thin liquidity, new pool, hype volume) run on that data. Elysium's network id is `elysium` in CoinGecko's on-chain network list; the Radar offers HyperEVM next to it because Elysium has few indexed pools while it is new.

The key stays on the server: the browser calls Tailfolio's own API routes, never CoinGecko directly.

## Architecture

```
Browser (Next.js, mobile first)
  /elysium  -> Portfolio | Radar | HyperCore tabs
      |
      |  /api/elysium/portfolio   -> CoinGecko wallet balances
      |  /api/elysium/radar       -> CoinGecko on-chain pools
      |  /api/elysium/prices      -> CoinGecko simple price
      |  /api/elysium/hypercore   -> precompile reads (Elysium EL1Read, HyperEVM L1Read)
      |  /api/elysium/account     -> position and withdrawable precompile reads
      v
CoinGecko data   <---- kept separate ---->   Precompile data
```

Wallet connection is in the browser (EIP-1193 and EIP-6963). It offers to add Elysium mainnet and only reads the connected address. A "preview any address" box works without a wallet.

## Verify it yourself

```
cast call 0x0000000000000000000000000000000000000809 --rpc-url https://testnet-rpc.elysium.kinetiq.xyz
cast call 0x0000000000000000000000000000000000000809 --rpc-url https://rpc.elysium.kinetiq.xyz
```

The first returns the HyperCore block height (EL1Read is live on testnet). The second returns empty data until the mainnet upgrade ships.

## Limits and next steps

- The native EL1Read interface is unpublished, so Tailfolio relies on the L1Read-compatible layout. If Kinetiq publishes different signatures, only `src/lib/elysium/hypercore.ts` changes.
- Order book depth beyond the best bid and offer is not read yet.
- The performance chart is an estimate (today's balances with past prices) and covers only holdings that have a CoinGecko coin id.
- Alerts are checked only while the Elysium page is open. Background push would need a server and scheduler.
- Mainnet is read-only in this app. Anything that moves funds would be a separate, audited step.

## Navigation and assistant (Elysium side)

- The header on `/elysium` mirrors the Solana one: logo, notification bell, and a **Connect wallet** button for any EVM wallet (EIP-1193 / EIP-6963). Wallet state lives in one shared store, so the header and the Portfolio tab always agree.
- On phones a bottom bar switches between Portfolio, Radar, HyperCore and Alerts. Desktop uses the in-page tabs.
- The floating AI button opens an Elysium assistant (`/api/elysium/chat`) with its own tools: `get_elysium_portfolio`, `get_hypercore_prices` and `get_elysium_radar`. Every answer is grounded in CoinGecko or the HyperCore precompile reads, and it names which one.
