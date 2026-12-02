import type { DataSource } from "../core/source.js";
import type { Figure } from "../core/types.js";
import { getListedPriceUsd, loadCompiDataTicker, type CompiDataTickerRow } from "./compiDataFixtures.js";

export const DEFAULT_LISTED_ONCHAIN_DIVERGENCE_BPS = 300;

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
  /** When listed vs on-chain diverges beyond threshold. */
  priceDivergenceFlag?: boolean;
}

export interface ListedOnchainDivergence {
  divergenceBps: number;
  thresholdBps: number;
  flagged: boolean;
  message: string;
  onchainPriceUsd: number;
  listedPriceUsd: number;
}

export interface CompareCardResult {
  rows: CompareCardRow[];
  figures: Figure[];
  disclaimer: string;
  listedOnchainDivergence?: ListedOnchainDivergence | null;
}

function divergenceBps(onchain: number, listed: number): number {
  if (listed <= 0) return 0;
  return (Math.abs(onchain - listed) / listed) * 10_000;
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
  listedOnchainDivergenceBps?: number;
}): CompareCardResult {
  const threshold = input.listedOnchainDivergenceBps ?? DEFAULT_LISTED_ONCHAIN_DIVERGENCE_BPS;
  const listed = getListedPriceUsd(input.solana.coingeckoCoinId);

  let listedOnchainDivergence: ListedOnchainDivergence | null = null;
  if (
    input.solana.priceUsd != null &&
    listed.price != null &&
    listed.price > 0
  ) {
    const divBps = divergenceBps(input.solana.priceUsd, listed.price);
    const flagged = divBps > threshold;
    listedOnchainDivergence = {
      divergenceBps: divBps,
      thresholdBps: threshold,
      flagged,
      message: flagged
        ? `On-chain price diverges from CoinGecko listed price by ${divBps.toFixed(0)} bps (threshold ${threshold} bps). Do not treat both as equivalent.`
        : `On-chain vs listed within ${threshold} bps (${divBps.toFixed(0)} bps).`,
      onchainPriceUsd: input.solana.priceUsd,
      listedPriceUsd: listed.price,
    };
  }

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
      priceDivergenceFlag: listedOnchainDivergence?.flagged ?? false,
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
      source: { provider: "compi_data_fixture", path: "compi_data_ticker", field: "markUsd" },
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
    listedOnchainDivergence,
    disclaimer:
      "Hyperliquid, Aster and Lighter rows use compi_data fixture shapes only; pre-trade check adapters are not live on those venues.",
  };
}