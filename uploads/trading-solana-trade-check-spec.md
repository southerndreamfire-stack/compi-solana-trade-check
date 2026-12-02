# Solana trade check and compare

Status: spec only. Not built, not deployed, not submitted.  
Approved: Max, 2 Dec 2026, Australia/Brisbane ("spec them both lets go for those two").  
Revised: Max, 3 Dec 2026, Australia/Brisbane ("do BOTH tracks; build the checks so we can easily reuse them for ALL venues"; "create the specs for both submission items and we go from there").  
Track: Trading and Financial Markets with Coingecko Data (Long Tail: A Solana Hackathon).  
Deadline: 15 Dec 2026 23:59 UTC (16 Dec 2026 9:59am Australia/Brisbane). Results: 22 Dec 2026.

This is a separate project from the Solana long tail scout entry. One project, one track. Do not submit this work in any other track. See "How the two entries stay separate" below.

## 1. One-line pitch

A venue-neutral pre-trade check, first wired to Solana via CoinGecko, that compares a quote with a reference price, estimates slippage from liquidity, flags thin books and risky token settings, applies the user's compi limits, and then allows a paper trade or blocks it with the reason.

## 2. Track and why it fits

Enter **Trading and Financial Markets** only.

The track lens is: are the numbers right, and is the risk handled? This build is a trading tool: it sizes risk before a fill, shows a slippage estimate, and either allows a paper trade or blocks it. The Trading FAQ says mainnet or devnet is fine, paper trading is fine, and the entry does not need to show profits.

It is not an AI Agents entry. The scout (research and monitoring, no trades) is the other project. A judge should see numbers, risk, and a paper allow or a clear block, not a research memo.

The live demo is Solana. The check core is built so Hyperliquid, Aster and Lighter (and Solana as a compi venue) can plug in later. Those later adapters are interfaces and fixture tests only in this entry. Do not claim live use on those venues.

## 3. User story and 3-minute demo

User: a trader or an agent that is about to trade a Solana token, and wants a price check, a slippage estimate, and compi's own limits applied before anything is booked.

### Demo video beats (up to 3 minutes)

1. **0:00 to 0:20.** State the problem: a quoted Solana price can be off the market, a thin pool can move a lot, and a token can still have mint or freeze authority. This tool checks those, then applies compi limits.
2. **0:20 to 1:10.** Call `compi_solana_trade_check` (or `compi_trade_check` with `venue=solana`) with a token, a side, a size, and a quoted price. Show CoinGecko market price, the gap versus the quote, the slippage estimate, liquidity, and mint or freeze flags. Point to the `source` on the market price and the reserve used for the estimate. Show attribution.
3. **1:10 to 1:40.** Show a compare card for an asset that also trades on Hyperliquid, Aster or Lighter: Solana (CoinGecko) next to those venues. If a venue has no honest match, say so. Do not invent a market. Do not claim that the pre-trade check is live on those venues.
4. **1:40 to 2:20.** Allow a paper trade when the check and the limits pass. Show the paper fill and that no live Solana (or other venue) order was sent.
5. **2:20 to 2:50.** Repeat with a failing case: thin liquidity, a wide quote gap (`CHECK_PRICE_GAP`), slippage estimate above the cap (`CHECK_SLIPPAGE_EST`), mint or freeze authority present (`CHECK_TOKEN_AUTHORITY`), max order size exceeded (`RULE_MAX_ORDER_SIZE`), or the kill switch on (`RULE_KILL_SWITCH`). Show the block and the reason code.
6. **2:50 to 3:00.** Close: new from 1 Dec 2026, paper only, the check core is reusable for other venues later, judges can run it from the README.

Do not show profits, live Solana trading, user counts, or audits. Do not show a real API key. Do not show a live pre-trade check against Hyperliquid, Aster or Lighter.

## 4. Scope for 15 Dec

### Must have

- A venue-neutral pre-trade module (`compi-checks`) with the interface in "Reusable core" below.
- A live Solana adapter, using CoinGecko onchain data, as the only live adapter in this entry.
- Hyperliquid, Aster and Lighter adapters as interfaces plus fixture tests only, wired in the tests to mark or oracle price and book depth shapes from existing compi data. Never claim live use.
- `compi_trade_check` (required `venue`; for 15 Dec the live value is `solana`) and a thin alias `compi_solana_trade_check`. Given a token (address, or a disambiguated name or symbol), side, size, and a quoted price, return:
  - Reference (CoinGecko) market price and the gap versus the quote.
  - A slippage estimate from pool liquidity, clearly labelled as an estimate, not a venue quote.
  - Flags for thin liquidity and risky token settings (mint authority, freeze authority).
  - A limits pass: kill switch, max order size, and the other existing compi rule checks that apply to a paper order of that notional.
  - Outcome: `allow` a paper trade, or `block` with a reason code, the `venue` in the payload, and a short sentence.
- Paper trade only. A passed check may book a paper fill on a Solana paper venue. It must not send a live order to Solana, Hyperliquid, Aster or Lighter.
- `compi_solana_compare`: a compare card with a Solana (CoinGecko) row and, where the same asset honestly matches, rows from Hyperliquid, Aster and Lighter via existing compi data tools. That card is a display comparison, not a claim that the check adapters are live on those venues.
- Attribution on the check, the compare card, and any UI.
- A standalone public GitHub repo a judge can run from the README, with `.env.example`, a local paper ledger, and no real keys.
- Automated tests for price gap, slippage labelling, flags, allow/block reasons, compare-card matching, generic-core tests on HL/Aster/Lighter fixtures, and "no key in the repo".
- A 3-minute demo video, recorded against the public repo.

### Will not have

- Live Solana swaps, a Solana wallet connect, or any withdraw or transfer.
- Routing a Solana token order onto Hyperliquid, Aster or Lighter.
- Live `compi_trade_check` calls against Hyperliquid, Aster or Lighter in the demo or README.
- CoinGecko webhooks (not part of hackathon access).
- A requirement to show profits or a live track record.
- `checks=no_honeypot` on Solana (not supported, per megafilter docs).
- Opening private compi repos, committing secrets, or pasting the Analyst key into chat, docs, tests or screenshots.
- A shared public package or third repo that this submission depends on. See "How the two entries stay separate".
- Claims of live users, volume, audits, or a CoinGecko partnership.

## Reusable core (generic vs Solana-specific)

The public repo ships `compi-checks` plus a live Solana adapter. Hyperliquid, Aster and Lighter are adapter interfaces with fixture tests. compi is adding Solana as a venue soon; this module is the guardrail we keep and reuse for every venue.

**Generic interface.** `checkTrade` takes:

- `venueId`: `solana`, `hyperliquid`, `aster`, or `lighter`.
- `asset`: a venue-neutral identity (`symbol`, optional `marketId`, optional `address`).
- `side`: `buy` or `sell`.
- `size`: base size and/or `notionalUsd`.
- `quotedPrice`.
- `limits`: at least `killSwitch`, `maxOrderUsd`, `maxPriceGapBps`, `maxSlippageBps`, `minLiquidityUsd`, plus any other compi limits already present.
- Providers (injected by the venue adapter):
  - `referencePrice`: `getPrice(asset)` returns `{ price, source }`.
  - `liquidity`: `getLiquidity(asset, side, size)` returns `{ liquidityUsd, slippageEstimateBps?, method?, source }` and any book or reserve details used.
  - `tokenRisk` (optional per venue): `getTokenRisk(asset)` returns authority or risk flags and a `source`, or a not-applicable result.

It returns `{ outcome: "allow" | "block", reasons[], figures[], venue }`. Each reason has a code, a short sentence, and `venue` in the payload. Each figure is source-tagged.

**Generic logic (not venue-specific):**

- Price gap: `gapBps = abs(quotedPrice - referencePrice) / referencePrice * 10000`. If above `maxPriceGapBps`, block with `CHECK_PRICE_GAP`.
- Slippage: if the provider's estimate is above `maxSlippageBps`, block with `CHECK_SLIPPAGE_EST`. This is separate from the price gap. Do not use `CHECK_PRICE_GAP` for slippage, and do not use a slippage code for the quote gap.
- Thin liquidity: if reported liquidity is below `minLiquidityUsd`, block with `CHECK_THIN_LIQUIDITY`.
- Token risk, when the adapter supplies it: block with `CHECK_TOKEN_AUTHORITY` or `CHECK_TOKEN_AUTHORITY_UNKNOWN`.
- User limits: kill switch blocks with `RULE_KILL_SWITCH`. Notional above max order size blocks with `RULE_MAX_ORDER_SIZE`. Other existing compi limit codes may also apply when those limits are present.
- Ambiguous asset identity: do not allow. Return candidates.
- `RULE_MAX_SLIPPAGE` stays reserved for a later official venue slippage quote, if a venue publishes one. The hackathon Solana path uses `CHECK_SLIPPAGE_EST` only, because CoinGecko does not document a swap-simulation endpoint.

**Solana-specific (the live adapter):**

- CoinGecko onchain calls in section 5, always with network id `solana`.
- `referencePrice` from `token_prices.{address}` (fallback `price_usd`).
- `liquidity` from the chosen pool's `reserve_in_usd`, with a constant-product slippage estimate from `base_token_liquidity_usd` and `quote_token_liquidity_usd` when composition is present. Label it as an estimate, and name the pool and the method. If composition is missing, or the pool looks like an unfinished bonding-curve launchpad, say so and either refuse an estimate or mark it as low confidence.
- `tokenRisk` from `mint_authority` and `freeze_authority`. Treat `no` as off, any other non-null value as authority present, `null` as unknown.
- Paper fills book on venue label `solana-paper` only.

**Hyperliquid, Aster and Lighter (interfaces and fixtures only for 15 Dec):**

- `referencePrice`: mark, mid, or oracle from existing compi data shapes (`compi_data_ticker` / `compi_data_compare`).
- `liquidity`: a book-depth fill estimate from existing order-book shapes, not CoinGecko pool reserves.
- `tokenRisk`: omit, or return not-applicable. Do not invent mint or freeze flags for these venues.
- Tests run against recorded fixtures only. README and demo must say these adapters are not live.

## 5. CoinGecko endpoints used (verified)

Base URL: `https://pro-api.coingecko.com/api/v3`.  
Auth: header `x-cg-pro-api-key`, value from the env var `COINGECKO_PRO_API_KEY` only. Never commit the key, never print it, never put it in `.env.example`.

The complimentary Analyst key is free until 31 Dec 2026. Top holders are documented as Analyst plan and above. Other endpoints below had no Analyst-only badge on the docs pages checked on 2 Dec 2026.

Use only these paths. If an implementation needs another path, verify it on docs.coingecko.com first and update this spec. CoinGecko does not document a swap-simulation or official slippage endpoint. Slippage in this tool is our estimate from pool reserves, labelled as such.

| Use in the check or card | Path | Fields or params we use | Notes |
| --- | --- | --- | --- |
| Resolve a name, symbol, or address | `GET /onchain/search/pools` | Query: `query`, `network=solana`, `include=base_token,quote_token,dex`. Token `address`, `symbol`, `name`, `coingecko_coin_id`; pool `address`. | If several tokens match, return candidates. Do not guess. |
| Market price for the gap check | `GET /onchain/simple/networks/{network}/token_price/{addresses}` with `{network}=solana` | `data.attributes.token_prices.{address}`. Optional query: `include_24hr_vol=true`, `include_total_reserve_in_usd=true`, then `h24_volume_usd.{address}` and `total_reserve_in_usd.{address}`. | Prices are in USD. Docs say GeckoTerminal picks the best pool by liquidity and activity. Prefer this as the market price used in the gap. |
| Token snapshot (fallback or extra context) | `GET /onchain/networks/{network}/tokens/{address}` with `{network}=solana` | `attributes.price_usd`, `attributes.volume_usd.h24`, `attributes.total_reserve_in_usd`, `attributes.coingecko_coin_id`. Optional `include=top_pools`. | Use `price_usd` if the simple price call omits the address. |
| Pool liquidity and composition for the slippage estimate | `GET /onchain/networks/{network}/pools/{address}` with `{network}=solana` and `include_composition=true` | `attributes.reserve_in_usd`, `attributes.base_token_price_usd`, `attributes.base_token_balance`, `attributes.base_token_liquidity_usd`, `attributes.quote_token_balance`, `attributes.quote_token_liquidity_usd`, `attributes.pool_created_at`, `attributes.volume_usd.h24`. Optional `include=base_token,quote_token,dex`. | This is the pool used for the estimate. If the caller does not pass a pool, pick the token's top pool by `reserve_in_usd` from the token pools call below, and say which pool was used. |
| Token's top pools, if no pool was passed | `GET /onchain/networks/{network}/tokens/{token_address}/pools` with `{network}=solana` | `attributes.address`, `attributes.reserve_in_usd`, `attributes.volume_usd.h24`, `attributes.pool_created_at`, `attributes.base_token_price_usd`. | Ranked by liquidity and 24h volume, per the docs. |
| Risky token settings | `GET /onchain/networks/{network}/tokens/{address}/info` with `{network}=solana` | `attributes.mint_authority`, `attributes.freeze_authority`, `attributes.holders.distribution_percentage.top_10`, `attributes.gt_score`, `attributes.gt_verified`, `attributes.is_honeypot`. | `mint_authority` and `freeze_authority` are nullable strings. Treat `no` as off, any other non-null value as authority present, `null` as unknown. Holder data is Beta. Metadata is unvetted unless `gt_verified` is true. |
| Optional holder concentration flag | `GET /onchain/networks/{network}/tokens/{address}/top_holders` with `{network}=solana` | `attributes.holders[].percentage`, `rank`, `address`, `label`. Solana max `holders` is 40. | Analyst plan and above. Optional for 15 Dec. If used, a high top-holder share is a flag, not a silent fail, unless the user set a hard cap. |
| Listed-coin reference price, when `coingecko_coin_id` is present | `GET /simple/price` | Query: `ids={coingecko_coin_id}`, `vs_currencies=usd`. Field: `{id}.usd`. | Extra row on the compare card, labelled as the CoinGecko listed price. Not a substitute for the Solana onchain price. |

Compare-card rows for Hyperliquid, Aster and Lighter come from existing compi data tools (`compi_data_ticker` and `compi_data_compare`), not from invented CoinGecko exchange ids. Do not call CoinGecko derivatives endpoints unless a later revision names a verified path and a verified exchange id.

Every market figure includes a `source` object with `provider`, `path` and `field`. The slippage estimate includes `method` and the pool address used. Missing data is `null` with a reason. Never invent a number.

## 6. How Solana is used

Solana onchain data from CoinGecko, with network id `solana` on every onchain call. That meets the hackathon Solana rule. The demo does not connect a Solana wallet, does not sign a Solana transaction, and does not call a Solana program. Paper trades are recorded in compi (or in the public repo's paper ledger), not sent on chain.

## 7. How it plugs into compi MCP, and what is new from 1 Dec

Existing pattern (already on the box):

- Trading MCP: `https://mcp.compi.ai/mcp`. Tools include `compi_propose`, `compi_precheck`, `compi_limits`, `compi_status`, `compi_compare`, and `compi_set_mode`. Practice (paper) mode is first-class. Kill switch and max order size already block with `RULE_KILL_SWITCH` and `RULE_MAX_ORDER_SIZE` (see `docs/tool-result-codes.md`).
- Data MCP: `https://mcp.compi.ai/data/mcp`. Read-only `compi_data_*` tools for Hyperliquid, Aster and Lighter, forwarded onto `/mcp` by `compi-relay/data-forward.ts`. No user keys on compi-data.
- compi never stores user keys on the relay, THICC, or any other server. Agents never withdraw.

Product path for this feature (after the hackathon, in private compi):

- Put the CoinGecko reads (price, pool, token info) in compi-data as read-only helpers, with `COINGECKO_PRO_API_KEY` only as a compi-data Worker secret. The relay must never receive or log the key.
- Keep `compi-checks` as the shared pre-trade module. Solana is the first live adapter. Later, wire Hyperliquid, Aster and Lighter adapters to existing compi data (mark or oracle, book depth) and use the same reason codes.
- Advertise a read-only compare helper on compi-data and forward it like other `compi_data_*` tools.
- Advertise `compi_trade_check` (and the Solana alias) on the trading MCP. It calls the data helper, then applies the same limits path as other paper orders.
- A passing check may book a paper fill on a clearly named Solana paper venue. It must not call live venue adapters. `compi_propose` must not be used to open a Hyperliquid, Aster or Lighter position for a Solana-only token.
- Walletless agents: the compare card can be read-only and ungated, like `compi_data_*`. The paper-trade step follows existing trading-tool rules. If the agent is not connected, the check can still return the CoinGecko figures and flags, and must not book a paper fill.

New from 1 Dec 2026 (this is the existing-project test the README must describe):

- The venue-neutral `compi-checks` module and reason codes.
- The Solana pre-trade price gap, slippage estimate, and token-setting flags, all sourced from CoinGecko.
- A compare card that adds a Solana (CoinGecko) row beside existing venue rows.
- A paper-only allow or block that reuses compi limits.

Hackathon submission path:

- A separate public repo, not a compi private repo made public.
- Judges run a standalone MCP or CLI with the same tool names, a local paper ledger, and documented mock limits (kill switch and max order size at least).
- Production wiring into mcp.compi.ai can follow once the public demo works.

## 8. Paper-trade and rules behaviour

Default thresholds (overridable per call, documented in the README): `maxPriceGapBps` 100, `maxSlippageBps` 100, `minLiquidityUsd` 10000.

Reason codes (payload always includes `venue`):

| Code | When | Notes |
| --- | --- | --- |
| `CHECK_PRICE_GAP` | Quote versus reference price is above `maxPriceGapBps`. | Name the quote, the reference price, the gap, and the source. Not a slippage failure. |
| `CHECK_SLIPPAGE_EST` | Estimated slippage is above `maxSlippageBps`. | Name the estimate, the method, the pool or book used, and the cap. Not a price-gap failure. |
| `CHECK_THIN_LIQUIDITY` | Reported liquidity is below `minLiquidityUsd`. | For Solana, name `reserve_in_usd` and the threshold. Do not reuse a limits code for a depth failure. |
| `CHECK_TOKEN_AUTHORITY` | Token-risk adapter reports an authority or similar risk as present. | For Solana, mint or freeze is any non-null value other than `no`. Name which authority. |
| `CHECK_TOKEN_AUTHORITY_UNKNOWN` | Token-risk is required for this venue and the field is `null` or the call failed. | Fail closed. Do not allow. |
| `RULE_KILL_SWITCH` | Kill switch is on. | Existing compi code. Do not book a paper fill. |
| `RULE_MAX_ORDER_SIZE` | Notional is above the user's max order size. | Existing compi code. |
| Other existing `RULE_*` codes | Daily notional, daily loss, allowed markets, open trades, and similar, when those limits are present. | The public demo must implement kill switch and max order size at minimum. |

`RULE_MAX_SLIPPAGE` is not used on the Solana estimate path. It stays reserved for a later official venue slippage quote.

Allow: if no block fired, book a paper fill only (side, size, quoted price, reference price, gap, estimated slippage, liquidity source, and `asOf`). For the Solana live path, label the venue `solana-paper`. State clearly that no on-chain or live-venue order was sent.

Agents never withdraw. The paper path must not call withdraw or transfer.

## 9. Public repo and README

Suggested public repo name: `compi-solana-trade-check`. Keep it public, small, and free of compi private code and secrets.

Required contents:

- The `compi-checks` core, the live Solana adapter, and Hyperliquid, Aster and Lighter adapter interfaces with fixture tests, all in this repo. Do not depend on the scout repo.
- Runnable server or CLI, install and run steps that work on a clean machine.
- `.env.example` with `COINGECKO_PRO_API_KEY=` and no real value. Comment: header is `x-cg-pro-api-key`, base URL is `https://pro-api.coingecko.com/api/v3`.
- A local paper ledger and configurable mock limits (kill switch, max order size, max price gap, max slippage, min liquidity).
- Tests and a short fixture set (recorded CoinGecko-shaped responses, plus HL/Aster/Lighter check fixtures, no secrets).
- 2 to 4 screenshots or GIFs of a passing check, a blocked check with a reason, a compare card, and attribution.
- CoinGecko and GeckoTerminal logos from the official brand kit, not from attribution sample images.
- `LICENSE` and a security note: never commit keys; leaked keys take the entry out of the running.

Required README sections (hackathon submission wording):

- Setup steps, including how to put the key in the env var only.
- **How Coingecko API is used**: the table in section 5, in short form, including that slippage is an estimate from pool reserves, not a CoinGecko quote.
- **How Solana is used**: Solana onchain data, network id `solana`. Paper trading only, no Solana wallet and no on-chain order.
- **What was built from 1 Dec 2026 onwards**: the reusable `compi-checks` module, the Solana adapter, the paper-only path, and the reuse of compi-style limits. State clearly that HL/Aster/Lighter check adapters are interfaces and fixtures only.
- Attribution, with a link to https://brand.coingecko.com/resources/attribution-guide.
- Link to the demo video once it exists.

On-chain figures should use a line such as "On-chain data provided by GeckoTerminal" or "Powered by Coingecko API", close to the data. Listed-coin prices from `/simple/price` should use "Price data by Coingecko". Do not claim a partnership or endorsement.

## 10. Acceptance checks

1. A judge with only the public repo, an Analyst (or other eligible) key in `COINGECKO_PRO_API_KEY`, and the README can start the tools and run a trade check on a known Solana address.
2. The check returns CoinGecko market price, quote gap, a slippage estimate labelled as an estimate, pool liquidity, and mint or freeze flags, each market figure with a `source.path` and `source.field` that match section 5.
3. Those CoinGecko figures match the live response for the same path and field, or the test fixtures when run offline.
4. A quote whose gap is above the max is blocked with `CHECK_PRICE_GAP` (not a slippage code), and the reason names the quote, the reference price, the gap, and `venue`.
5. An estimate above `maxSlippageBps` is blocked with `CHECK_SLIPPAGE_EST` (not `CHECK_PRICE_GAP`).
6. A pool below the minimum `reserve_in_usd` is blocked with `CHECK_THIN_LIQUIDITY`, with `venue` in the payload.
7. A token whose mint or freeze authority is not `no` is blocked with `CHECK_TOKEN_AUTHORITY`. A missing authority field is blocked with `CHECK_TOKEN_AUTHORITY_UNKNOWN`.
8. With the kill switch on, the paper trade is blocked with `RULE_KILL_SWITCH`. With a notional above max order size, it is blocked with `RULE_MAX_ORDER_SIZE`.
9. A passing check books a paper fill only, labelled `solana-paper`, and does not send a live order.
10. Fixture tests run `checkTrade` through Hyperliquid, Aster and Lighter stub adapters without live venue calls, and without claiming those adapters are live. The compare card shows a Solana (CoinGecko) row and, where a verified match exists, other venue rows; unmatched venues are omitted or marked as no match, never fabricated.
11. `git grep` (or equivalent) on the public repo finds no value starting with the CoinGecko key prefix, no `.env` secret file, and no key in screenshots. Attribution is visible. The README describes what was built from 1 Dec 2026 and how CoinGecko and Solana are used.

## 11. What we keep after the hackathon

- The `compi-checks` module, reusable for every venue: Solana first, then Hyperliquid, Aster and Lighter, and Solana as a live compi venue when that ships.
- The Solana CoinGecko adapter: price-gap check, slippage estimate, and token-setting flags.
- The compare card that places a Solana (CoinGecko) market next to Hyperliquid, Aster and Lighter when the asset matches.
- The paper allow or block path, which can later sit in front of a real Solana venue if one is added. That venue work is out of this entry and would still need its own approval.

The complimentary Analyst key ends 31 Dec 2026. The tools stay. After that date, Analyst-only calls (top holders, if used) and any other plan-gated calls need a paid CoinGecko plan, or the tools must fail clearly with `UPSTREAM_UNAVAILABLE` and a sentence that the data plan has ended. Core price, pool and token-info checks should keep working on a paid plan with the same env var. Do not silently drop fields or switch to guessed numbers. A prize plan, if won, would be applied to a CoinGecko account by 15 Jan 2027.

## 12. Risks

- Time: build, tests, public repo, README and a 3-minute video must be done by 16 Dec 2026 9:59am Australia/Brisbane.
- Slippage is an estimate. If it is presented as a guaranteed quote, the numbers are wrong and the track lens fails.
- Constant-product is a poor fit for some Solana pool types (including concentrated or launchpad curves). If composition is missing, or the pool looks like a bonding-curve launchpad (`launchpad_details` present and not completed), say so and either refuse an estimate or mark it as low confidence.
- Holder data is Beta. Token metadata can be unvetted unless `gt_verified` is true.
- Symbol collisions: trading the wrong token would be a serious failure. Ambiguous input must not allow a paper fill.
- Matching the same asset on Hyperliquid, Aster or Lighter can be wrong if it is done by ticker alone. Match on `coingecko_coin_id` or another verified identity; otherwise return candidates or no match.
- Fixture adapters must not be described as live. That would be a fabricated result.
- Rate limits and call budget (hackathon Analyst access is documented as 500k calls and 500 RPM).
- A leaked key, fabricated venue rows, or one project entered in two tracks takes the entry out of the running.
- The public repo must stay separate from private compi repos, and from the scout submission.
- After 31 Dec 2026, without a paid plan, Analyst-only fields stop. The check must still fail safely.

## How the two entries stay separate

The hackathon rule is one project, one track. These two submissions must stay clearly different projects:

- Separate public repos, separate READMEs, separate demo videos, and separate Superteam submissions. Neither repo is a track of the other.
- This repo is the Trading entry: pre-trade check, compare card, and paper allow or block. It must not include the scout or new-pools demo as a submission feature.
- The other repo is the AI Agents entry: research and monitoring only, no trades.
- Do not publish a third public "shared" repo that both entries depend on. That would blur the one-project rule and add setup for judges.
- Recommended, simplest compliant option: **duplicate** any small shared types (for example the sourced-figure shape) inside this repo. Do not depend on the scout repo, and do not ask that repo to depend on this one.
- After the deadline, private compi can merge both into one product (`compi-checks` beside `compi-briefs`) and delete the duplicated copies. That merge is not part of either submission.

## Build plan

Owner: a cloud coding agent on Composer 2.5 standard. Run checks locally only. No CI reruns, and no GitHub Actions spend beyond a single deploy later if Max approves one (not needed for this public-repo demo). Times below are Australia/Brisbane.

- **3 Dec.** Spec locked. Repo skeleton, `.env.example`, no keys.
- **4 to 5 Dec.** `compi-checks` core, reason codes, limits, and fixture tests, including Hyperliquid, Aster and Lighter stub adapters.
- **6 to 8 Dec.** Solana/CoinGecko adapter, `compi_trade_check` / `compi_solana_trade_check`, paper ledger.
- **9 to 10 Dec.** Compare card, remaining tests, attribution, 2 to 4 screenshots.
- **11 to 12 Dec.** README with the required hackathon sections, polish.
- **13 Dec.** Record the 3-minute demo video against the public repo.
- **14 Dec.** Buffer and a final local check.
- **15 Dec, before 23:59 UTC (16 Dec 9:59am).** Submit the Trading entry only.

## Open questions (do not block the build)

- Exact default thresholds (gap bps, slippage bps, minimum liquidity) can be tuned during implementation, as long as they are documented and overridable.
- Whether a passing public-repo demo books the paper fill inside `compi_trade_check` or as a follow-up paper-fill tool. Either is fine if the video and tests show a paper-only book and the block path never books.
- Whether the demo leads with `compi_solana_trade_check` or with `compi_trade_check` plus `venue=solana`. Either is fine if both names resolve to the same check.
