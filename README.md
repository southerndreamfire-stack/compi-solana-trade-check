# compi solana trade check

CoinGecko x Superteam Long Tail hackathon entry (Trading and Financial Markets track). Paper trading only: this repo never sends live orders, never calls withdraw or transfer, and does not use wallet connect.

Venue agnostic **compi checks** core (`checkTrade`) with injectable reference price, liquidity, and optional token risk providers plus user limits. **Solana via CoinGecko** is the only live market data adapter. **Hyperliquid**, **Aster**, and **Lighter** are TypeScript interfaces with offline fixture quotes for comparison tests; they are not claimed as live integrations.

Local paper fills use venue **`solana-paper`**.

## Setup

Requirements: Node.js 20+.

```bash
npm install
npm run build
npm test
```

Copy environment template (do not commit real keys):

```bash
cp .env.example .env
export COINGECKO_PRO_API_KEY=your_key_here
```

Without a key, the CLI and MCP server default to **fixture** mode (`COMPI_TRADE_CHECK_MODE=fixture` forces fixtures even if a key is set).

### CLI

```bash
npm run cli -- check --mint JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN --side buy --size-usd 100
npm run cli -- submit --mint JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN --side buy --size-usd 50
npm run cli -- ledger
npm run cli -- compare --mint JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN --symbol JUP --coin-id jupiter-exchange-solana
```

### MCP server (stdio)

```bash
npm run mcp
```

Configure Cursor or another MCP host to run `node dist/mcp/server.js` from this repo.

## MCP tools

| Tool | Purpose |
| --- | --- |
| `trade_check` | Run `checkTrade` for a Solana token (paper only) |
| `paper_submit` | Append a paper fill on `solana-paper` when checks pass |
| `paper_ledger` | Read local paper ledger JSON |
| `venue_compare` | Solana live or fixture row vs fixture Hyperliquid, Aster, Lighter (verified `coingecko_coin_id` only) |

## Check reason codes

| Code | Meaning |
| --- | --- |
| `CHECK_PRICE_GAP` | Limit price vs CoinGecko reference price gap over user max |
| `CHECK_SLIPPAGE_EST` | Estimated slippage over max (always labelled **estimate**) |
| `CHECK_THIN_LIQUIDITY` | `total_reserve_in_usd` / pool reserve below minimum |
| `CHECK_TOKEN_AUTHORITY` | Active mint or freeze authority from token info |
| `CHECK_TOKEN_AUTHORITY_UNKNOWN` | Authority status unknown (`venue` in payload) |
| `RULE_KILL_SWITCH` | User kill switch enabled |
| `RULE_MAX_ORDER_SIZE` | Order notional over user cap |

## How CoinGecko API is used

Pro base URL: `https://pro-api.coingecko.com/api/v3` with header `x-cg-pro-api-key` from **`COINGECKO_PRO_API_KEY` only** (never committed).

Endpoints and fields used (names match CoinGecko docs):

1. **Token Price by Token Addresses**  
   `GET /onchain/simple/networks/solana/token_price/{addresses}`  
   Fields: `attributes.token_prices`, `attributes.total_reserve_in_usd`, `attributes.h24_volume_usd`  
   Query: `include_total_reserve_in_usd`, `include_24hr_vol`

2. **Token Data by Token Address**  
   `GET /onchain/networks/solana/tokens/{address}`  
   Fields: `attributes.total_reserve_in_usd`, included pool `attributes.reserve_in_usd`  
   Query: `include=top_pools`

3. **Top Pools by Token Address**  
   `GET /onchain/networks/solana/tokens/{address}/pools`  
   Fields: `data[].attributes.reserve_in_usd`

4. **Token Info by Token Address**  
   `GET /onchain/networks/solana/tokens/{address}/info`  
   Fields: `attributes.mint_authority`, `attributes.freeze_authority`, `attributes.coingecko_coin_id`

Slippage in checks is a **constant product estimate** from top pool `reserve_in_usd` and order size; output is never presented as guaranteed execution quality.

## How Solana is used

Solana appears as the **network id** `solana` on CoinGecko onchain routes. Token contract addresses are Solana mint addresses. Token info mint and freeze authority strings drive token risk checks. No Solana RPC, no swaps, no wallet signing.

## What was built from 1 Dec 2026

- Venue agnostic `checkTrade` core with provider interfaces
- CoinGecko Solana adapter (live when key present)
- Recorded CoinGecko shaped JSON fixtures and offline tests
- Hyperliquid, Aster, Lighter quote interfaces (fixture only)
- Verified match venue compare (`coingecko_coin_id`)
- Local paper ledger (`solana-paper`)
- MCP server and CLI

## CoinGecko attribution

Market and onchain data provided by [CoinGecko](https://www.coingecko.com/). This project uses the [CoinGecko Pro API](https://docs.coingecko.com/) and GeckoTerminal compatible onchain endpoints. CoinGecko® trademarks belong to their respective owners.

## Demo assets

TODO: add README screenshot of MCP `trade_check` output in Cursor.

TODO: add README screenshot of CLI `check` JSON.

TODO: add demo video link.

## License

MIT