import type { CheckItem } from "./reasonCodes.js";

export type TradeSide = "buy" | "sell";

export interface TradeIntent {
  venue: string;
  tokenMint: string;
  side: TradeSide;
  /** Notional in USD for the proposed paper trade. */
  sizeUsd: number;
  /** Optional limit price in USD per token (Solana spot). */
  limitPriceUsd?: number | null;
}

export interface UserLimits {
  killSwitch: boolean;
  maxOrderSizeUsd: number;
  /** Max allowed gap between limit and reference price, percent. */
  maxPriceGapPct: number;
  /** Max acceptable slippage estimate percent (labelled estimate only). */
  maxSlippageEstPct: number;
  /** Minimum total_reserve_in_usd before CHECK_THIN_LIQUIDITY fires. */
  minLiquidityUsd: number;
  /** Reject when mint or freeze authority is active (not "no"). */
  rejectActiveMintAuthority: boolean;
  rejectActiveFreezeAuthority: boolean;
}

export const DEFAULT_LIMITS: UserLimits = {
  killSwitch: false,
  maxOrderSizeUsd: 25_000,
  maxPriceGapPct: 5,
  maxSlippageEstPct: 3,
  minLiquidityUsd: 50_000,
  rejectActiveMintAuthority: true,
  rejectActiveFreezeAuthority: true,
};

export interface ReferencePriceSnapshot {
  tokenMint: string;
  referencePriceUsd: number | null;
  source: string;
  fetchedAt: string;
  missingReason?: string;
}

export interface LiquiditySnapshot {
  tokenMint: string;
  totalReserveInUsd: number | null;
  topPoolReserveInUsd: number | null;
  source: string;
  fetchedAt: string;
  missingReason?: string;
}

/** Constant product slippage estimate — never presented as guaranteed fill quality. */
export interface SlippageEstimate {
  slippageEstPct: number | null;
  method: "constant_product_estimate";
  poolReserveUsdUsed: number | null;
  label: "estimate";
  missingReason?: string;
}

export interface TokenRiskSnapshot {
  tokenMint: string;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  source: string;
  fetchedAt: string;
  missingReason?: string;
}

export interface ReferencePriceProvider {
  getReferencePrice(tokenMint: string): Promise<ReferencePriceSnapshot>;
}

export interface LiquidityProvider {
  getLiquidity(tokenMint: string): Promise<LiquiditySnapshot>;
  estimateSlippage(
    tokenMint: string,
    side: TradeSide,
    sizeUsd: number,
  ): Promise<SlippageEstimate>;
}

export interface TokenRiskProvider {
  getTokenRisk(tokenMint: string): Promise<TokenRiskSnapshot>;
}

export type CheckOutcome = "allow" | "block" | "warn";

export interface CheckTradeResult {
  outcome: CheckOutcome;
  checks: CheckItem[];
  referencePrice: ReferencePriceSnapshot | null;
  liquidity: LiquiditySnapshot | null;
  slippageEstimate: SlippageEstimate | null;
  tokenRisk: TokenRiskSnapshot | null;
  trade: TradeIntent;
}