import type { VenueMarketRow, VenueQuoteProvider } from "./types.js";

export interface CompareRow {
  venue: string;
  symbol: string | null;
  priceUsd: number | null;
  liquidityUsd: number | null;
  verifiedMatch: boolean;
  coingeckoCoinId: string | null;
  live: boolean;
  missingReason?: string;
}

export interface CompareResult {
  solana: CompareRow;
  others: CompareRow[];
}

export async function compareVerifiedVenues(input: {
  solanaRow: VenueMarketRow;
  otherProviders: VenueQuoteProvider[];
}): Promise<CompareResult> {
  const solana: CompareRow = {
    venue: input.solanaRow.venue,
    symbol: input.solanaRow.symbol,
    priceUsd: input.solanaRow.priceUsd,
    liquidityUsd: input.solanaRow.liquidityUsd,
    verifiedMatch: true,
    coingeckoCoinId: input.solanaRow.coingeckoCoinId,
    live: input.solanaRow.live,
    missingReason: input.solanaRow.missingReason,
  };

  const coinId = input.solanaRow.coingeckoCoinId;
  const others: CompareRow[] = [];

  for (const provider of input.otherProviders) {
    if (!coinId) {
      others.push({
        venue: provider.venue,
        symbol: null,
        priceUsd: null,
        liquidityUsd: null,
        verifiedMatch: false,
        coingeckoCoinId: null,
        live: provider.live,
        missingReason: "no_verified_coingecko_coin_id_on_solana",
      });
      continue;
    }

    const row = await provider.getMarketByCoinId(coinId);
    if (!row) {
      others.push({
        venue: provider.venue,
        symbol: null,
        priceUsd: null,
        liquidityUsd: null,
        verifiedMatch: false,
        coingeckoCoinId: coinId,
        live: provider.live,
        missingReason: "no_verified_match",
      });
    } else {
      others.push({
        venue: row.venue,
        symbol: row.symbol,
        priceUsd: row.priceUsd,
        liquidityUsd: row.liquidityUsd,
        verifiedMatch: true,
        coingeckoCoinId: row.coingeckoCoinId,
        live: row.live,
        missingReason: row.missingReason,
      });
    }
  }

  return { solana, others };
}