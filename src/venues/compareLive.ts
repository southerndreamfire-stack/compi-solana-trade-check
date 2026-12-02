import type { VenueId } from "../core/types.js";
import {
  computeListedDivergence,
  DEFAULT_LISTED_ONCHAIN_DIVERGENCE_BPS,
  figuresFromRows,
  type CompareCardResult,
  type CompareCardRow,
} from "./compareShared.js";

const NON_LIVE_VENUES: Array<Exclude<VenueId, "solana">> = ["hyperliquid", "aster", "lighter"];

export function buildCompareCardLive(input: {
  solana: {
    symbol: string;
    coingeckoCoinId: string | null;
    priceUsd: number | null;
    liquidityUsd: number | null;
    source: CompareCardRow["source"];
  };
  listed: {
    price: number | null;
    source: CompareCardRow["source"];
    attribution: string;
    missingReason?: string;
  } | null;
  listedOnchainDivergenceBps?: number;
}): CompareCardResult {
  const threshold = input.listedOnchainDivergenceBps ?? DEFAULT_LISTED_ONCHAIN_DIVERGENCE_BPS;
  const listedOnchainDivergence = computeListedDivergence(
    input.solana.priceUsd,
    input.listed?.price ?? null,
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
      live: true,
      source: input.solana.source,
      attribution: "On-chain data provided by GeckoTerminal",
      priceDivergenceFlag: listedOnchainDivergence?.flagged ?? false,
    },
  ];

  if (input.listed && input.listed.price != null) {
    rows.push({
      venue: "coingecko_listed",
      symbol: input.solana.symbol,
      priceUsd: input.listed.price,
      liquidityUsd: null,
      verifiedMatch: true,
      coingeckoCoinId: input.solana.coingeckoCoinId,
      live: true,
      source: input.listed.source,
      attribution: input.listed.attribution,
      priceDivergenceFlag: listedOnchainDivergence?.flagged ?? false,
    });
  } else if (input.solana.coingeckoCoinId) {
    rows.push({
      venue: "coingecko_listed",
      symbol: input.solana.symbol,
      priceUsd: null,
      liquidityUsd: null,
      verifiedMatch: true,
      coingeckoCoinId: input.solana.coingeckoCoinId,
      live: true,
      source: input.listed?.source ?? null,
      attribution: "Price data by Coingecko",
      missingReason: input.listed?.missingReason ?? "listed_price_unavailable",
    });
  }

  for (const v of NON_LIVE_VENUES) {
    rows.push({
      venue: v,
      symbol: null,
      priceUsd: null,
      liquidityUsd: null,
      verifiedMatch: false,
      coingeckoCoinId: input.solana.coingeckoCoinId,
      live: false,
      source: null,
      status: "no live adapter",
      missingReason: "no live adapter",
    });
  }

  return {
    mode: "live",
    rows,
    figures: figuresFromRows(rows),
    listedOnchainDivergence,
    disclaimer:
      "Solana and CoinGecko listed prices are live when COINGECKO_PRO_API_KEY is set. Hyperliquid, Aster, and Lighter have no live adapter in this entry.",
  };
}