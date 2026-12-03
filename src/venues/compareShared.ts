import type { DataSource } from "../core/source.js";
import type { Figure } from "../core/types.js";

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
  status?: string;
  attribution?: string;
  priceDivergenceFlag?: boolean;
  /** True when row is from recorded example data in fixture mode only. */
  exampleFixtureData?: boolean;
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
  mode: "live" | "fixture";
  rows: CompareCardRow[];
  figures: Figure[];
  disclaimer: string;
  listedOnchainDivergence?: ListedOnchainDivergence | null;
}

export function divergenceBps(onchain: number, listed: number): number {
  if (listed <= 0) return 0;
  return (Math.abs(onchain - listed) / listed) * 10_000;
}

export function computeListedDivergence(
  onchainPriceUsd: number | null,
  listedPriceUsd: number | null,
  thresholdBps: number,
): ListedOnchainDivergence | null {
  if (onchainPriceUsd == null || listedPriceUsd == null || listedPriceUsd <= 0) return null;
  const divBps = divergenceBps(onchainPriceUsd, listedPriceUsd);
  const flagged = divBps > thresholdBps;
  return {
    divergenceBps: divBps,
    thresholdBps,
    flagged,
    message: flagged
      ? `On-chain price diverges from CoinGecko listed price by ${divBps.toFixed(0)} bps (threshold ${thresholdBps} bps). Do not treat both as equivalent.`
      : `On-chain vs listed within ${thresholdBps} bps (${divBps.toFixed(0)} bps).`,
    onchainPriceUsd,
    listedPriceUsd,
  };
}

export function figuresFromRows(rows: CompareCardRow[]): Figure[] {
  return rows
    .filter((r) => r.priceUsd != null && r.source)
    .map((r) => ({
      kind: `${r.venue}PriceUsd`,
      value: r.priceUsd,
      source: r.source!,
      unit: "usd",
    }));
}