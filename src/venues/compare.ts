import type { DataSource } from "../core/source.js";
import type { Figure } from "../core/types.js";
import { getListedPriceUsd, loadCompiDataTicker, type CompiDataTickerRow } from "./compiDataFixtures.js";

export interface CompareCardRow {
  venue: string;
  symbol: string | null;
  priceUsd: number | null;
  liquidityUsd: number | null;
  verifiedMatch: boolean;
  coingeckoCoinId: string | null;
  live: boolean;
  source: DataSource | null;
  missingReason?: string;
  attribution?: string;
}

export interface CompareCardResult {
  rows: CompareCardRow[];
  figures: Figure[];
  disclaimer: string;
}

export function buildCompareCard(input: {
  solana: {
    symbol: string;
    coingeckoCoinId: string | null;
    priceUsd: number | null;
    liquidityUsd: number | null;
    source: DataSource;
  };
  venues: Array<Exclude<CompiDataTickerRow["venue"], "solana">>;
}): CompareCardResult {
  const rows: CompareCardRow[] = [
    {
      venue: "solana",
      symbol: input.solana.symbol,
      priceUsd: input.solana.priceUsd,
      liquidityUsd: input.solana.liquidityUsd,
      verifiedMatch: true,
      coingeckoCoinId: input.solana.coingeckoCoinId,
      live: true,
      source: input.solana.source,
      attribution: "On-chain data provided by GeckoTerminal",
    },
  ];

  const listed = getListedPriceUsd(input.solana.coingeckoCoinId);
  if (listed.price != null) {
    rows.push({
      venue: "coingecko_listed",
      symbol: input.solana.symbol,
      priceUsd: listed.price,
      liquidityUsd: null,
      verifiedMatch: true,
      coingeckoCoinId: input.solana.coingeckoCoinId,
      live: true,
      source: listed.source,
      attribution: listed.attribution,
    });
  }

  for (const v of input.venues) {
    const ticker = loadCompiDataTicker(v);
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
      source: { provider: "compi_data_fixture", path: `compi_data_ticker`, field: "markUsd" },
      missingReason: "fixture_only_not_live",
    });
  }

  const figures: Figure[] = rows
    .filter((r) => r.priceUsd != null && r.source)
    .map((r) => ({
      kind: `${r.venue}PriceUsd`,
      value: r.priceUsd,
      source: r.source!,
      unit: "usd",
    }));

  return {
    rows,
    figures,
    disclaimer:
      "Hyperliquid, Aster and Lighter rows use compi_data fixture shapes only; pre-trade check adapters are not live on those venues.",
  };
}