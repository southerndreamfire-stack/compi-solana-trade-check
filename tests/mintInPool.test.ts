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
import { buildCompareCardFixture } from "../src/venues/compareFixture.js";
import { DEFAULT_LISTED_ONCHAIN_DIVERGENCE_BPS } from "../src/venues/compareShared.js";
import { coingeckoSource } from "../src/core/source.js";
import { compiSolanaCompare } from "../src/service/tradeCheckService.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "fixtures/coingecko");
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

function loadPool(name: string): PoolDataResponse {
  return JSON.parse(readFileSync(join(root, name), "utf8")) as PoolDataResponse;
}

describe("mint in pool pricing", () => {
  it("JUP as base uses base_token_price_usd (recorded JUP/SOL shape)", () => {
    const pool = loadPool("pool_data_composition.json");
    const match = matchMintInPool(JUP, pool);
    expect(match.leg).toBe("base");
    const price = poolPriceUsdForMint(JUP, pool);
    expect(price.price).toBe(0.2322);
    expect(price.field).toBe("attributes.base_token_price_usd");
  });

  it("synthetic fixture: mint as quote uses quote_token_price_usd not base", () => {
    const pool = loadPool("pool_data_synthetic_jup_as_quote.json");
    const match = matchMintInPool(JUP, pool);
    expect(match.leg).toBe("quote");
    const price = poolPriceUsdForMint(JUP, pool);
    expect(price.price).toBe(0.233119);
    expect(price.price).not.toBe(Number(pool.data.attributes.base_token_price_usd));
  });

  it("buy slippage for quote mint uses base leg liquidity (synthetic)", () => {
    const pool = loadPool("pool_data_synthetic_jup_as_quote.json");
    const match = matchMintInPool(JUP, pool);
    const leg = liquidityLegUsdForTrade("buy", match.leg, 25_000_000, 25_000_000);
    expect(leg).toBe(25_000_000);
  });

  it("fixture reference price uses simple token_price", async () => {
    process.env.COMPI_TRADE_CHECK_MODE = "fixture";
    const providers = createFixtureSolanaProviders();
    const ref = await providers.referencePrice.getPrice({ address: JUP });
    expect(ref.price).toBe(0.233119);
  });

  it("fixture compare marks example data and can flag divergence", async () => {
    process.env.COMPI_TRADE_CHECK_MODE = "fixture";
    const card = await compiSolanaCompare({
      tokenAddress: JUP,
      symbol: "JUP",
      coingeckoCoinId: "jupiter-exchange-solana",
    });
    expect(card.mode).toBe("fixture");
    expect(card.rows.every((r) => r.exampleFixtureData)).toBe(true);

    const divergent = buildCompareCardFixture({
      solana: {
        symbol: "JUP",
        coingeckoCoinId: "jupiter-exchange-solana",
        priceUsd: 0.5,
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
  });
});

describe("live compare must not read tests/fixtures", () => {
  const liveModules = [
    "src/venues/compareLive.ts",
    "src/coingecko/listedPrice.ts",
    "src/adapters/solana/coingeckoProviders.ts",
  ];

  for (const rel of liveModules) {
    it(`${rel} has no tests/fixtures path`, () => {
      const text = readFileSync(join(repoRoot, rel), "utf8");
      expect(text).not.toMatch(/tests\/fixtures/);
    });
  }

  it("tradeCheckService live compare path avoids static fixture compare data", () => {
    const text = readFileSync(join(repoRoot, "src/service/tradeCheckService.ts"), "utf8");
    expect(text).not.toMatch(/fixtureCompareData/);
    expect(text).not.toMatch(/getListedPriceUsdFixture/);
    expect(text).not.toMatch(/loadCompiDataTickerFixture/);
  });
});