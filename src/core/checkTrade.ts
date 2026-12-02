import { REASON, type CheckItem } from "./reasonCodes.js";
import type {
  CheckTradeResult,
  LiquidityProvider,
  ReferencePriceProvider,
  TokenRiskProvider,
  TradeIntent,
  UserLimits,
} from "./types.js";

function authorityIsSafe(value: string | null): boolean | "unknown" {
  if (value === null || value === undefined) return "unknown";
  const v = value.trim().toLowerCase();
  if (v === "no" || v === "none" || v === "disabled") return true;
  if (v === "unknown" || v === "") return "unknown";
  return false;
}

export async function checkTrade(
  trade: TradeIntent,
  limits: UserLimits,
  deps: {
    referencePrice: ReferencePriceProvider;
    liquidity: LiquidityProvider;
    tokenRisk?: TokenRiskProvider;
  },
): Promise<CheckTradeResult> {
  const checks: CheckItem[] = [];

  if (limits.killSwitch) {
    checks.push({
      code: REASON.RULE_KILL_SWITCH,
      severity: "block",
      message: "Kill switch is enabled; paper trades are blocked.",
    });
  }

  if (trade.sizeUsd > limits.maxOrderSizeUsd) {
    checks.push({
      code: REASON.RULE_MAX_ORDER_SIZE,
      severity: "block",
      message: `Order size ${trade.sizeUsd} USD exceeds max ${limits.maxOrderSizeUsd} USD.`,
      payload: { sizeUsd: trade.sizeUsd, maxOrderSizeUsd: limits.maxOrderSizeUsd },
    });
  }

  const [referencePrice, liquidity, slippageEstimate, tokenRisk] = await Promise.all([
    deps.referencePrice.getReferencePrice(trade.tokenMint),
    deps.liquidity.getLiquidity(trade.tokenMint),
    deps.liquidity.estimateSlippage(trade.tokenMint, trade.side, trade.sizeUsd),
    deps.tokenRisk?.getTokenRisk(trade.tokenMint) ?? Promise.resolve(null),
  ]);

  const ref = referencePrice.referencePriceUsd;
  if (trade.limitPriceUsd != null && ref != null && ref > 0) {
    const gapPct = (Math.abs(trade.limitPriceUsd - ref) / ref) * 100;
    if (gapPct > limits.maxPriceGapPct) {
      checks.push({
        code: REASON.CHECK_PRICE_GAP,
        severity: "block",
        message: `Limit price gap ${gapPct.toFixed(2)}% exceeds max ${limits.maxPriceGapPct}%.`,
        payload: {
          limitPriceUsd: trade.limitPriceUsd,
          referencePriceUsd: ref,
          gapPct,
          maxPriceGapPct: limits.maxPriceGapPct,
        },
      });
    }
  } else if (trade.limitPriceUsd != null && ref == null) {
    checks.push({
      code: REASON.CHECK_PRICE_GAP,
      severity: "warn",
      message: "Limit price set but reference price is missing; gap check skipped.",
      payload: { missingReason: referencePrice.missingReason ?? "no_reference_price" },
    });
  }

  const liq = liquidity.totalReserveInUsd ?? liquidity.topPoolReserveInUsd;
  if (liq != null && liq < limits.minLiquidityUsd) {
    checks.push({
      code: REASON.CHECK_THIN_LIQUIDITY,
      severity: "block",
      message: `Liquidity ${liq} USD is below minimum ${limits.minLiquidityUsd} USD.`,
      payload: {
        totalReserveInUsd: liquidity.totalReserveInUsd,
        topPoolReserveInUsd: liquidity.topPoolReserveInUsd,
        minLiquidityUsd: limits.minLiquidityUsd,
      },
    });
  } else if (liq == null) {
    checks.push({
      code: REASON.CHECK_THIN_LIQUIDITY,
      severity: "warn",
      message: "Liquidity data missing; thin liquidity check inconclusive.",
      payload: { missingReason: liquidity.missingReason ?? "no_liquidity_data" },
    });
  }

  if (slippageEstimate.slippageEstPct != null) {
    if (slippageEstimate.slippageEstPct > limits.maxSlippageEstPct) {
      checks.push({
        code: REASON.CHECK_SLIPPAGE_EST,
        severity: "block",
        message: `Slippage estimate ${slippageEstimate.slippageEstPct.toFixed(2)}% exceeds max ${limits.maxSlippageEstPct}% (estimate only).`,
        payload: {
          slippageEstPct: slippageEstimate.slippageEstPct,
          maxSlippageEstPct: limits.maxSlippageEstPct,
          label: slippageEstimate.label,
          method: slippageEstimate.method,
        },
      });
    }
  } else {
    checks.push({
      code: REASON.CHECK_SLIPPAGE_EST,
      severity: "warn",
      message: "Slippage estimate unavailable.",
      payload: {
        label: "estimate",
        missingReason: slippageEstimate.missingReason ?? "no_pool_reserve",
      },
    });
  }

  if (tokenRisk && deps.tokenRisk) {
    const venue = trade.venue;
    if (limits.rejectActiveMintAuthority) {
      const mint = authorityIsSafe(tokenRisk.mintAuthority);
      if (mint === false) {
        checks.push({
          code: REASON.CHECK_TOKEN_AUTHORITY,
          severity: "block",
          message: "Mint authority is active on this token.",
          payload: { field: "mint_authority", value: tokenRisk.mintAuthority, venue },
        });
      } else if (mint === "unknown") {
        checks.push({
          code: REASON.CHECK_TOKEN_AUTHORITY_UNKNOWN,
          severity: "warn",
          message: "Mint authority status unknown.",
          payload: { field: "mint_authority", venue },
        });
      }
    }
    if (limits.rejectActiveFreezeAuthority) {
      const freeze = authorityIsSafe(tokenRisk.freezeAuthority);
      if (freeze === false) {
        checks.push({
          code: REASON.CHECK_TOKEN_AUTHORITY,
          severity: "block",
          message: "Freeze authority is active on this token.",
          payload: { field: "freeze_authority", value: tokenRisk.freezeAuthority, venue },
        });
      } else if (freeze === "unknown") {
        checks.push({
          code: REASON.CHECK_TOKEN_AUTHORITY_UNKNOWN,
          severity: "warn",
          message: "Freeze authority status unknown.",
          payload: { field: "freeze_authority", venue },
        });
      }
    }
  }

  const hasBlock = checks.some((c) => c.severity === "block");
  const hasWarn = checks.some((c) => c.severity === "warn");
  const outcome = hasBlock ? "block" : hasWarn ? "warn" : "allow";

  return {
    outcome,
    checks,
    referencePrice,
    liquidity,
    slippageEstimate,
    tokenRisk,
    trade,
  };
}