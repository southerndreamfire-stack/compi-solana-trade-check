import type { PoolDataResponse } from "../../coingecko/types.js";

export type MintPoolLeg = "base" | "quote" | "none";

export interface MintPoolMatch {
  leg: MintPoolLeg;
  mintInPool: boolean;
  baseAddress: string | null;
  quoteAddress: string | null;
}

function addressFromIncluded(pool: PoolDataResponse, relId: string | undefined): string | null {
  if (!relId) return null;
  const item = pool.included?.find((i) => i.id === relId && i.type === "token");
  return item?.attributes?.address ?? null;
}

/** Map requested mint to base or quote leg using pool relationships and included tokens. */
export function matchMintInPool(mint: string, pool: PoolDataResponse): MintPoolMatch {
  const baseId = pool.data.relationships?.base_token?.data?.id;
  const quoteId = pool.data.relationships?.quote_token?.data?.id;
  const baseAddress = addressFromIncluded(pool, baseId);
  const quoteAddress = addressFromIncluded(pool, quoteId);

  if (mint === baseAddress) {
    return { leg: "base", mintInPool: true, baseAddress, quoteAddress };
  }
  if (mint === quoteAddress) {
    return { leg: "quote", mintInPool: true, baseAddress, quoteAddress };
  }
  return { leg: "none", mintInPool: false, baseAddress, quoteAddress };
}

/** USD price for the mint from pool attributes only when the mint matches base or quote. */
export function poolPriceUsdForMint(
  mint: string,
  pool: PoolDataResponse,
): { price: number | null; field: string | null; leg: MintPoolLeg } {
  const match = matchMintInPool(mint, pool);
  if (!match.mintInPool) {
    return { price: null, field: null, leg: "none" };
  }
  const a = pool.data.attributes;
  if (match.leg === "base") {
    const raw = a.base_token_price_usd;
    const price = raw != null && raw !== "" ? Number(raw) : null;
    return {
      price: Number.isFinite(price) ? price : null,
      field: "attributes.base_token_price_usd",
      leg: "base",
    };
  }
  const raw = a.quote_token_price_usd;
  const price = raw != null && raw !== "" ? Number(raw) : null;
  return {
    price: Number.isFinite(price) ? price : null,
    field: "attributes.quote_token_price_usd",
    leg: "quote",
  };
}

/** Which liquidity leg is consumed for a trade in this mint (constant-product estimate). */
export function liquidityLegUsdForTrade(
  side: "buy" | "sell",
  mintLeg: MintPoolLeg,
  baseLiq: number | null,
  quoteLiq: number | null,
): number | null {
  if (mintLeg === "base") {
    return side === "buy" ? quoteLiq : baseLiq;
  }
  if (mintLeg === "quote") {
    return side === "buy" ? baseLiq : quoteLiq;
  }
  return null;
}