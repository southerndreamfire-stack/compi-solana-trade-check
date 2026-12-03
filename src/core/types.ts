import type { DataSource } from "./source.js";
import type { ReasonCode } from "./reasonCodes.js";

export type VenueId = "solana" | "hyperliquid" | "aster" | "lighter";
export type TradeSide = "buy" | "sell";

export interface Asset {
  symbol?: string;
  marketId?: string;
  address?: string;
}

export interface UserLimits {
  killSwitch: boolean;
  maxOrderUsd: number;
  maxPriceGapBps: number;
  maxSlippageBps: number;
  minLiquidityUsd: number;
}

export const DEFAULT_LIMITS: UserLimits = {
  killSwitch: false,
  maxOrderUsd: 25_000,
  maxPriceGapBps: 100,
  maxSlippageBps: 100,
  minLiquidityUsd: 10_000,
};

export interface CheckTradeInput {
  venueId: VenueId;
  asset: Asset;
  side: TradeSide;
  notionalUsd: number;
  sizeBase?: number;
  quotedPrice: number;
  poolAddress?: string;
}

export interface Reason {
  code: ReasonCode;
  message: string;
  venue: string;
  payload?: Record<string, unknown>;
}

export interface Figure {
  kind: string;
  value: number | string | boolean | null;
  source: DataSource;
  unit?: string;
  label?: string;
}

export interface ReferencePriceResult {
  price: number | null;
  source: DataSource;
  asOf: string;
  missingReason?: string;
}

export interface LiquidityResult {
  liquidityUsd: number | null;
  reserveInUsd: number | null;
  slippageEstimateBps: number | null;
  method: string | null;
  poolAddress: string | null;
  confidence: "high" | "low" | "refused";
  source: DataSource;
  asOf: string;
  missingReason?: string;
}

export interface TokenRiskResult {
  mintAuthority: string | null;
  freezeAuthority: string | null;
  source: DataSource;
  asOf: string;
  missingReason?: string;
  notApplicable?: boolean;
}

export interface ReferencePriceProvider {
  getPrice(asset: Asset): Promise<ReferencePriceResult>;
}

export interface LiquidityProvider {
  getLiquidity(asset: Asset, side: TradeSide, notionalUsd: number, poolAddress?: string): Promise<LiquidityResult>;
}

export interface TokenRiskProvider {
  getTokenRisk(asset: Asset): Promise<TokenRiskResult>;
}

export interface PaperFillBooked {
  venue: "solana-paper";
  id: string;
  side: TradeSide;
  notionalUsd: number;
  quotedPrice: number;
  referencePrice: number | null;
  gapBps: number | null;
  slippageEstimateBps: number | null;
  liquiditySource: DataSource | null;
  asOf: string;
  tokenAddress: string;
}

export interface CheckTradeResult {
  outcome: "allow" | "block";
  venue: VenueId;
  reasons: Reason[];
  figures: Figure[];
  gapBps: number | null;
  paperFill: PaperFillBooked | null;
  candidates?: AssetCandidate[];
  attribution: string;
}

export interface AssetCandidate {
  address: string;
  symbol: string | null;
  name: string | null;
  coingeckoCoinId: string | null;
  poolAddress: string | null;
}