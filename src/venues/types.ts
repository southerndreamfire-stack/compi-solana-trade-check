export type VenueId = "solana" | "hyperliquid" | "aster" | "lighter";

export interface VenueMarketRow {
  venue: VenueId;
  symbol: string;
  /** Verified match key shared with Solana token info coingecko_coin_id when present. */
  coingeckoCoinId: string | null;
  priceUsd: number | null;
  liquidityUsd: number | null;
  live: boolean;
  missingReason?: string;
}

export interface VenueQuoteProvider {
  readonly venue: VenueId;
  readonly live: boolean;
  getMarketByCoinId(coingeckoCoinId: string): Promise<VenueMarketRow | null>;
}