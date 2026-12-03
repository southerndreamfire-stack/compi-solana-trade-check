# compi solana trade check

CoinGecko x Superteam Long Tail hackathon entry (**Trading and Financial Markets** track only). Paper trading only: no live orders, no withdraw or transfer, no wallet connect.

Venue neutral **compi checks** (`checkTrade`) with a **live Solana adapter** (CoinGecko Pro onchain). Hyperliquid, Aster and Lighter adapters are **interfaces and fixture tests only** in this repo, not live.

Paper fills use venue **`solana-paper`** only.

**Screenshots:** [`docs/screenshots/`](docs/screenshots/)  
**Demo video:** [Watch the 3 minute demo](https://github.com/southerndreamfire-stack/compi-solana-trade-check/releases/download/demo-v1/compi-solana-trade-check-demo.mp4)

Full product spec: [uploads/trading-solana-trade-check-spec.md](uploads/trading-solana-trade-check-spec.md).

## Setup

Node.js 20+.

```bash
npm install
npm run build
npm test
```

```bash
cp .env.example .env
# Set COINGECKO_PRO_API_KEY in the environment only (never commit).
```

Defaults to **fixture** mode when the key is empty. Force with `COMPI_TRADE_CHECK_MODE=fixture` or `live`.

### CLI

```bash
npm run cli -- check --mint JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN --side buy --notional-usd 100 --quoted-price 0.89
npm run cli -- compare --mint JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN --symbol JUP --coin-id jupiter-exchange-solana
```

### MCP (stdio)

```bash
npm run mcp
```

| Tool | Purpose |
| --- | --- |
| `compi_trade_check` | Pre-trade check (`venue` required; live path is `solana`) |
| `compi_solana_trade_check` | Alias for `venue=solana` |
| `compi_solana_compare` | Compare card: live Solana + live `/simple/price`; HL/Aster/Lighter only as example rows in fixture mode |

Default limits (overridable per call): `maxPriceGapBps` 100, `maxSlippageBps` 100, `minLiquidityUsd` 10000.

Reason codes: `CHECK_PRICE_GAP`, `CHECK_SLIPPAGE_EST`, `CHECK_THIN_LIQUIDITY`, `CHECK_TOKEN_AUTHORITY`, `CHECK_TOKEN_AUTHORITY_UNKNOWN`, `RULE_KILL_SWITCH`, `RULE_MAX_ORDER_SIZE`. Payloads include `venue`. Slippage is always an **estimate**.

**Security:** never commit API keys or `.env`. No value starting with the CoinGecko key prefix in the repo.

## How CoinGecko API is used

Base: `https://pro-api.coingecko.com/api/v3`. Auth: header `x-cg-pro-api-key` from `COINGECKO_PRO_API_KEY` only.

| Use | Path | Fields / params |
| --- | --- | --- |
| Resolve name or symbol | `GET /onchain/search/pools` | `query`, `network=solana`, `include=base_token,quote_token,dex` |
| Market price (gap) | `GET /onchain/simple/networks/solana/token_price/{addresses}` | `data.attributes.token_prices.{address}`; optional `include_24hr_vol`, `include_total_reserve_in_usd` |
| Token snapshot fallback | `GET /onchain/networks/solana/tokens/{address}` | `attributes.price_usd`, `attributes.total_reserve_in_usd`, optional `include=top_pools` |
| Pool for slippage estimate | `GET /onchain/networks/solana/pools/{address}` | `include_composition=true`; `reserve_in_usd`, `base_token_liquidity_usd`, `quote_token_liquidity_usd`, … |
| Pick pool | `GET /onchain/networks/solana/tokens/{token_address}/pools` | `attributes.address`, `attributes.reserve_in_usd` |
| Token risk | `GET /onchain/networks/solana/tokens/{address}/info` | `mint_authority`, `freeze_authority` (`no` = off, other non-null = present, `null` = unknown) |
| Listed price on compare card | `GET /simple/price` | `ids={coingecko_coin_id}`, `{id}.usd` |

Slippage is a **constant product estimate** from pool composition when available, otherwise a labelled low-confidence fallback. It is not a CoinGecko swap quote.

## How Solana is used

Network id **`solana`** on all onchain calls. Token identifiers are Solana mint addresses. No Solana RPC, no signed transactions, no on-chain orders.

## What was built from 1 Dec 2026 onwards

- Venue neutral `compi-checks` module and shared reason codes.
- Solana pre-trade price gap, slippage estimate, thin liquidity, and mint/freeze flags from CoinGecko.
- `compi_trade_check`, `compi_solana_trade_check`, `compi_solana_compare` MCP tools and CLI.
- Compare card: in **live** mode, Solana on-chain plus live listed `/simple/price`; other venues show `no live adapter` (no fixture prices). In **fixture** mode, example rows from recorded JSON only.
- Paper only allow or block reusing compi-style limits (kill switch and max order size at minimum).
- Hyperliquid, Aster and Lighter **check and compare adapters are fixtures only**, documented as not live.

## Attribution

On-chain figures: **On-chain data provided by GeckoTerminal** (see [CoinGecko attribution guide](https://brand.coingecko.com/resources/attribution-guide)).

Listed coin row: **Price data by Coingecko**.

Official brand assets: use logos from the CoinGecko brand kit, not unofficial samples.

## Screenshots

Live Solana paper checks, captured on 3 Dec 2026. Paper trading only.

Allow, with a `solana-paper` fill:

![Allow with paper fill](docs/screenshots/allow-paper-fill.png)

Blocked checks with reason codes `CHECK_PRICE_GAP`, `CHECK_THIN_LIQUIDITY`, and `CHECK_TOKEN_AUTHORITY`:

![Blocked checks with reason codes](docs/screenshots/block-reason-codes.png)

Compare card: live Solana on-chain and CoinGecko listed price. Hyperliquid, Aster and Lighter have no live adapter in this entry:

![Compare card](docs/screenshots/compare-card.png)

**Demo video:** [Watch the 3 minute demo](https://github.com/southerndreamfire-stack/compi-solana-trade-check/releases/download/demo-v1/compi-solana-trade-check-demo.mp4)

## License

MIT