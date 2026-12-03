import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { LiquidityProvider, ReferencePriceProvider } from "../../core/types.js";

const fixture = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "../../../tests/fixtures/venues/lighter_check.json"),
    "utf8",
  ),
);

export function createLighterFixtureCheck(): {
  referencePrice: ReferencePriceProvider;
  liquidity: LiquidityProvider;
} {
  return {
    referencePrice: {
      async getPrice() {
        return {
          price: fixture.midUsd as number,
          source: { provider: "compi_data_fixture", path: "compi_data_ticker", field: "midUsd" },
          asOf: "2026-12-02T00:00:00.000Z",
        };
      },
    },
    liquidity: {
      async getLiquidity(_a, _s, notionalUsd) {
        const depthUsd = fixture.bookDepthUsd as number;
        return {
          liquidityUsd: depthUsd,
          reserveInUsd: depthUsd,
          slippageEstimateBps: (notionalUsd / depthUsd) * 10_000,
          method: "order_book_depth_estimate",
          poolAddress: null,
          confidence: "high",
          source: { provider: "compi_data_fixture", path: "compi_data_order_book", field: "depthUsd" },
          asOf: "2026-12-02T00:00:00.000Z",
        };
      },
    },
  };
}