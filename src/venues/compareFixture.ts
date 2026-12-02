import { getListedPriceUsdFixture, loadCompiDataTickerFixture } from "./fixtureCompareData.js";
import type { VenueId } from "../core/types.js";
import {
  computeListedDivergence,
  DEFAULT_LISTED_ONCHAIN_DIVERGENCE_BPS,
  figuresFromRows,
  type CompareCardResult,
  type CompareCardRow,
} from "./compareShared.js";

export function buildCompareCardFixture(input: {
  solana: {
    symbol: string;
    coingeckoCoinId: string | null;
    priceUsd: number | null;
    liquidityUsd: number | null;
    source: CompareCardRow["source"];
  };
  venues: Array<Exclude<VenueId, "solana">>;
  listedOnchainDivergenceBps?: number;
}): CompareCardResult {
  const threshold = input.listedOnchainDivergenceBps ?? DEFAULT_LISTED_ONCHAIN_DIVERGENCE_BPS;
  const listed = getListedPriceUsdFixture(input.solana.coingeckoCoinId);
  const listedOnchainDivergence = computeListedDivergence(
    input.solana.priceUsd,
    listed.price,
    threshold,
  );

  const rows: CompareCardRow[] = [
    {
      venue: "solana",
      symbol: input.solana.symbol,
      priceUsd: input.solana.priceUsd,
      liquidityUsd: input.solana.liquidityUsd,
      verifiedMatch: true,
      coingeckoCoinId: input.solana.coingeckoCoinId,
      live: false,
      source: input.solana.source,
      attribution: "On-chain data provided by GeckoTerminal",
      priceDivergenceFlag: listedOnchainDivergence?.flagged ?? false,
      exampleFixtureData: true,
    },
  ];

  if (listed.price != null) {
    rows.push({
      venue: "coingecko_listed",
      symbol: input.solana.symbol,
      priceUsd: listed.price,
      liquidityUsd: null,
      verifiedMatch: true,
      coingeckoCoinId: input.solana.coingeckoCoinId,
      live: false,
      source: listed.source,
      attribution: listed.attribution,
      priceDivergenceFlag: listedOnchainDivergence?.flagged ?? false,
      exampleFixtureData: true,
    });
  }

  for (const v of input.venues) {
    const ticker = loadCompiDataTickerFixture(v);
    const verified = Boolean(
      input.solana.coingeckoCoinId &&
        ticker.coingeckoCoinId &&
        input.solana.coingeckoCoinId === ticker.coingeckoCoinId,
    );
    if (!verified) {
      rows.push({
        venue: v,
        symbol: null,
        priceUsd: null,
        liquidityUsd: null,
        verifiedMatch: false,
        coingeckoCoinId: input.solana.coingeckoCoinId,
        live: false,
        source: null,
        missingReason: "no_verified_match",
        exampleFixtureData: true,
      });
      continue;
    }
    rows.push({
      venue: v,
      symbol: ticker.symbol,
      priceUsd: ticker.markUsd,
      liquidityUsd: null,
      verifiedMatch: true,
      coingeckoCoinId: ticker.coingeckoCoinId,
      live: false,
      source: { provider: "compi_data_fixture", path: "compi_data_ticker", field: "markUsd" },
      status: "example_fixture_data",
      exampleFixtureData: true,
    });
  }

  return {
    mode: "fixture",
    rows,
    figures: figuresFromRows(rows),
    listedOnchainDivergence,
    disclaimer:
      "Example fixture data only (offline tests). Hyperliquid, Aster, and Lighter rows are not live.",
  };
}