import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  matchMintInPool,
  poolPriceUsdForMint,
  liquidityLegUsdForTrade,
} from "../src/adapters/solana/mintInPool.js";
import type { PoolDataResponse } from "../src/coingecko/types.js";
import { createFixtureSolanaProviders, JUP } from "../src/adapters/solana/fixtureProviders.js";
import { buildCompareCard, DEFAULT_LISTED_ONCHAIN_DIVERGENCE_BPS } from "../src/venues/compare.js";
import { coingeckoSource } from "../src/core/source.js";
import { compiSolanaCompare } from "../src/service/tradeCheckService.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "fixtures/coingecko");

function loadPool(name: string): PoolDataResponse {
  return JSON.parse(readFileSync(join(root, name), "utf8")) as PoolDataResponse;
}

describe("mint in pool pricing", () => {
  it("uses quote_token_price_usd when mint is the quote leg (not base_token_price_usd)", () => {
    const pool = loadPool("pool_data_jup_as_quote.json");
    const match = matchMintInPool(JUP, pool);
    expect(match.leg).toBe("quote");
    const price = poolPriceUsdForMint(JUP, pool);
    expect(price.price).toBe(0.888);
    expect(price.price).not.toBe(Number(pool.data.attributes.base_token_price_usd));
  });

  it("buy slippage for quote mint uses base leg liquidity", () => {
    const pool = loadPool("pool_data_jup_as_quote.json");
    const match = matchMintInPool(JUP, pool);
    const leg = liquidityLegUsdForTrade("buy", match.leg, 25_000_000, 25_000_000);
    expect(leg).toBe(25_000_000);
  });

  it("fixture reference price uses simple token_price, not wrong pool base price", async () => {
    process.env.COMPI_TRADE_CHECK_MODE = "fixture";
    const providers = createFixtureSolanaProviders();
    const ref = await providers.referencePrice.getPrice({ address: JUP });
    expect(ref.price).toBe(0.888);
    const pool = loadPool("pool_data_jup_as_quote.json");
    expect(Number(pool.data.attributes.base_token_price_usd)).toBe(0.2322);
    expect(ref.price).not.toBe(0.2322);
  });

  it("compare card flags listed vs on-chain divergence above threshold", async () => {
    process.env.COMPI_TRADE_CHECK_MODE = "fixture";
    const card = await compiSolanaCompare({
      tokenAddress: JUP,
      symbol: "JUP",
      coingeckoCoinId: "jupiter-exchange-solana",
    });
    expect(card.listedOnchainDivergence?.flagged).toBe(false);

    const divergent = buildCompareCard({
      solana: {
        symbol: "JUP",
        coingeckoCoinId: "jupiter-exchange-solana",
        priceUsd: 0.2322,
        liquidityUsd: 1e8,
        source: coingeckoSource(
          "/onchain/simple/networks/solana/token_price/{addresses}",
          "data.attributes.token_prices",
        ),
      },
      venues: ["hyperliquid", "aster", "lighter"],
      listedOnchainDivergenceBps: DEFAULT_LISTED_ONCHAIN_DIVERGENCE_BPS,
    });
    expect(divergent.listedOnchainDivergence?.flagged).toBe(true);
    expect(divergent.rows.find((r) => r.venue === "solana")?.priceDivergenceFlag).toBe(true);
    expect(divergent.listedOnchainDivergence?.message).toContain("diverges");
  });
});