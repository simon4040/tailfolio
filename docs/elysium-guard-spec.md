# Tailfolio Guard: contract and test spec

Status: design only. Implementation, tests and deployment are build-window work (from 21 Jan 2027). Verify every interface against Elysium's docs before coding.

## Purpose

A pre-trade and pre-action guard other Elysium contracts and users can call. It enforces a policy against live HyperCore data read through EL1Read, using limits that Tailfolio derives from CoinGecko data. It custodies no funds.

- **CoinGecko decides the limits** (offchain, by a keeper): a reference price from `/simple/price`, and a maximum notional from Elysium pool liquidity and depth.
- **EL1Read enforces them** (onchain, in the same transaction as the action): pin health, mark, oracle, best bid and ask, and book depth.

## Verified facts (26 Dec 2026)

| Item | Value |
| --- | --- |
| Testnet | chain 99801, `https://testnet-rpc.elysium.kinetiq.xyz`. `status()` answers, pin age about 250 ms. |
| Mainnet | chain 99901, `https://rpc.elysium.kinetiq.xyz`. `status()` returns empty, so EL1Read is not active yet. |
| Health and clock | `0xE15`: `status()` selector `0x200d2ed2` returns `(state, reason, since, coreHeight, coreTimeMs, blocksSincePin, coreAgeMs, epoch)`. `requireLive(maxCoreAgeMs)`, `readCost(target, inLen, outLen)`, `blockTimeMs()`. |
| Reads (selectorless, ABI args only) | `0x806` markPx(uint32), `0x807` oraclePx(uint32), `0x80E` bbo(uint32), `0x80A` perpAssetInfo(uint32), `0x8F0` l2Book(uint32,uint8,uint64) pages of 20 levels, `0x8F1` l2BookInfo(uint32) |
| Units | perp prices are integers scaled by `10^(6 - szDecimals)`. Book prices and sizes use `l2BookInfo` decimals. |
| Transactions | A signed transaction must declare each read in an EIP-2930 access list (exact address and calldata). `eth_createAccessList` discovers them. `0x809` and `0xE15` need no declaration. `eth_call` needs none. |
| Gas | `gas = 1000 + 33 * (inputBytes + max(32, outputBytes))` at default rates; `readCost` quotes the live price. Forward the quoted cap in `staticcall`. |
| Probed on testnet | `l2Book` returns 20 levels per page; BTC buy of $10K walks to about 1.1 bps slippage in the live book. |

## Design sketch

```solidity
interface IElysiumCore {
    function status() external view returns (
        uint8 state, uint8 reason, uint64 since, uint64 coreHeight,
        uint64 coreTimeMs, uint64 blocksSincePin, uint64 coreAgeMs, uint64 epoch);
    function readCost(address target, uint64 inputLen, uint64 outputLen) external view returns (uint64 gasCost, uint64 calldataGas);
}

contract TailfolioGuard {
    struct Policy {
        uint32 perp;            // HyperCore perp index
        uint64 refPriceRaw;     // CoinGecko reference price in the market's raw units, set by the keeper
        uint64 refUpdatedAt;    // block.timestamp of the last keeper update
        uint32 maxDeviationBps; // mark vs reference
        uint32 maxSpreadBps;    // best bid and ask
        uint64 maxNotionalUsd;  // sized from CoinGecko pool liquidity
        uint64 maxPinAgeMs;     // freshness
    }

    enum Verdict { Ok, StalePin, StaleReference, Deviation, WideSpread, TooLarge, Unavailable }

    function check(uint32 perp, uint64 sizeUsd, uint64 expectedEpoch) external view returns (Verdict, uint64 mark);
    function setPolicy(Policy calldata p) external; // keeper role, emits PolicyUpdated
    event PolicyUpdated(uint32 indexed perp, uint64 refPriceRaw, uint64 maxNotionalUsd);
    event Checked(address indexed caller, uint32 indexed perp, Verdict verdict, uint64 mark, uint64 coreHeight);
}
```

Rules to keep: check `status()` in the same transaction as the protected action, bind `expectedEpoch` and a deadline to the authorization, use `readCost` for gas caps, never trust a missing or old pin, and treat a revert or empty result as `Unavailable`.

## Roles and safety

- Owner (multisig on mainnet), keeper (updates policy from CoinGecko), no pause needed because the guard is read-only and cannot move funds.
- A stale reference (older than a set window) returns `StaleReference`, never `Ok`.
- Immutable core addresses (`0xE15`, `0x806`, `0x807`, `0x80E`, `0x8F0`, `0x8F1`).

## Tests (Foundry)

1. Unit: each verdict path with a mock core that returns controlled `status()`, mark, oracle, bbo and book pages.
2. Boundary: deviation and spread exactly at the limit; zero price; empty book.
3. Stale: pin age above the limit, non-zero state, epoch changed, reference older than the window.
4. Access: only keeper sets policy; owner rotates keeper.
5. Fork test on Elysium testnet (pinned block): real `status()`, `markPx`, `l2Book` through the guard.
6. Gas snapshot for `check`.

## Demo evidence to capture

| Case | Input | Expected | Evidence |
| --- | --- | --- | --- |
| Normal | $10K BTC, fresh pin, small gap | Ok | tx hash, `Checked` event |
| Thin market | $1M ETH, depth below size | TooLarge | tx hash, depth screenshot |
| Price drift | reference moved 2% | Deviation | tx hash |
| Stale | pin age over limit (or simulated) | StalePin | test output |

## Deployment (testnet, by the team with its own key)

```sh
export RPC=https://testnet-rpc.elysium.kinetiq.xyz   # chain 99801
cast chain-id --rpc-url $RPC                          # expect 99801
forge create src/TailfolioGuard.sol:TailfolioGuard --rpc-url $RPC --private-key $PRIVATE_KEY --broadcast
```

Use a testnet-only key from the faucet. Never commit keys. Mainnet deployment waits until EL1Read is active there and needs the team's own review and audit.
