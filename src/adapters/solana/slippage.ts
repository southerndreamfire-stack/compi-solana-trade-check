/**
 * Constant-product slippage estimate in bps from pool composition (estimate only).
 */
import type { MintPoolLeg } from "./mintInPool.js";
import { liquidityLegUsdForTrade } from "./mintInPool.js";

export function estimateSlippageBpsFromComposition(input: {
  side: "buy" | "sell";
  notionalUsd: number;
  baseTokenLiquidityUsd: number | null;
  quoteTokenLiquidityUsd: number | null;
  reserveInUsd: number | null;
  mintLeg?: MintPoolLeg;
}): { bps: number | null; method: string } {
  const quote = input.quoteTokenLiquidityUsd;
  const base = input.baseTokenLiquidityUsd;
  const mintLeg = input.mintLeg ?? "base";
  const targeted = liquidityLegUsdForTrade(input.side, mintLeg, base, quote);
  if (targeted != null && targeted > 0) {
    const bps = (input.notionalUsd / targeted) * 10_000;
    return {
      bps,
      method:
        mintLeg === "quote"
          ? "constant_product_mint_quote_leg_estimate"
          : "constant_product_mint_base_leg_estimate",
    };
  }
  if (quote != null && quote > 0 && input.side === "buy") {
    const bps = (input.notionalUsd / quote) * 10_000;
    return { bps, method: "constant_product_quote_leg_estimate" };
  }
  if (base != null && base > 0 && input.side === "sell") {
    const bps = (input.notionalUsd / base) * 10_000;
    return { bps, method: "constant_product_base_leg_estimate" };
  }
  if (input.reserveInUsd != null && input.reserveInUsd > 0) {
    const bps = (input.notionalUsd / (2 * input.reserveInUsd)) * 10_000;
    return { bps, method: "constant_product_reserve_fallback_estimate" };
  }
  return { bps: null, method: "constant_product_unavailable" };
}