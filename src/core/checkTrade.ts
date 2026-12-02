import { REASON, type ReasonCode } from "./reasonCodes.js";
import { coingeckoSource } from "./source.js";
import type {
  CheckTradeInput,
  CheckTradeResult,
  Figure,
  LiquidityProvider,
  PaperFillBooked,
  Reason,
  ReferencePriceProvider,
  TokenRiskProvider,
  UserLimits,
} from "./types.js";

const ATTRIBUTION_ONCHAIN = "On-chain data provided by GeckoTerminal";

function authorityState(value: string | null): "off" | "present" | "unknown" {
  if (value === null || value === undefined) return "unknown";
  const v = value.trim().toLowerCase();
  if (v === "no") return "off";
  return "present";
}

function makeReason(
  code: ReasonCode,
  message: string,
  venue: string,
  payload?: Record<string, unknown>,
): Reason {
  return { code, message, venue, payload: { ...payload, venue } };
}

function gapBps(quoted: number, reference: number): number {
  return (Math.abs(quoted - reference) / reference) * 10_000;
}

export async function checkTrade(
  input: CheckTradeInput,
  limits: UserLimits,
  deps: {
    referencePrice: ReferencePriceProvider;
    liquidity: LiquidityProvider;
    tokenRisk?: TokenRiskProvider;
  },
  options?: { bookPaperFill?: (fill: Omit<PaperFillBooked, "id" | "venue">) => PaperFillBooked | null },
): Promise<CheckTradeResult> {
  const venue = input.venueId;
  const reasons: Reason[] = [];
  const figures: Figure[] = [];

  if (limits.killSwitch) {
    reasons.push(
      makeReason(REASON.RULE_KILL_SWITCH, "Kill switch is on; no paper fill will be booked.", venue),
    );
  }

  if (input.notionalUsd > limits.maxOrderUsd) {
    reasons.push(
      makeReason(
        REASON.RULE_MAX_ORDER_SIZE,
        `Notional ${input.notionalUsd} USD exceeds max order size ${limits.maxOrderUsd} USD.`,
        venue,
        { notionalUsd: input.notionalUsd, maxOrderUsd: limits.maxOrderUsd },
      ),
    );
  }

  const address = input.asset.address;
  if (!address) {
    return {
      outcome: "block",
      venue,
      reasons: [
        makeReason(
          REASON.CHECK_PRICE_GAP,
          "Asset address is required after resolution; ambiguous identity cannot proceed.",
          venue,
        ),
      ],
      figures: [],
      gapBps: null,
      paperFill: null,
      attribution: ATTRIBUTION_ONCHAIN,
    };
  }

  const [ref, liq, risk] = await Promise.all([
    deps.referencePrice.getPrice(input.asset),
    deps.liquidity.getLiquidity(input.asset, input.side, input.notionalUsd, input.poolAddress),
    deps.tokenRisk?.getTokenRisk(input.asset) ??
      Promise.resolve({
        mintAuthority: null,
        freezeAuthority: null,
        source: coingeckoSource("/n/a", "n/a"),
        asOf: new Date().toISOString(),
        notApplicable: true,
      }),
  ]);

  figures.push({
    kind: "referencePriceUsd",
    value: ref.price,
    source: ref.source,
    unit: "usd",
  });
  figures.push({
    kind: "quotedPriceUsd",
    value: input.quotedPrice,
    source: { provider: "fixture", path: "user_input", field: "quotedPrice" },
    unit: "usd",
  });
  figures.push({
    kind: "liquidityUsd",
    value: liq.liquidityUsd,
    source: liq.source,
    unit: "usd",
  });
  figures.push({
    kind: "reserveInUsd",
    value: liq.reserveInUsd,
    source: liq.source,
    unit: "usd",
  });
  figures.push({
    kind: "slippageEstimateBps",
    value: liq.slippageEstimateBps,
    source: liq.source,
    label: "estimate",
    unit: "bps",
  });

  let computedGapBps: number | null = null;
  if (ref.price != null && ref.price > 0) {
    computedGapBps = gapBps(input.quotedPrice, ref.price);
    figures.push({
      kind: "priceGapBps",
      value: computedGapBps,
      source: ref.source,
      unit: "bps",
    });
    if (computedGapBps > limits.maxPriceGapBps) {
      reasons.push(
        makeReason(
          REASON.CHECK_PRICE_GAP,
          `Quote ${input.quotedPrice} USD vs reference ${ref.price} USD is a ${computedGapBps.toFixed(0)} bps gap, above max ${limits.maxPriceGapBps} bps.`,
          venue,
          {
            quotedPrice: input.quotedPrice,
            referencePrice: ref.price,
            gapBps: computedGapBps,
            maxPriceGapBps: limits.maxPriceGapBps,
            referenceSource: ref.source,
          },
        ),
      );
    }
  } else {
    reasons.push(
      makeReason(
        REASON.CHECK_PRICE_GAP,
        `Reference price is missing (${ref.missingReason ?? "unknown"}); cannot validate quote gap.`,
        venue,
        { missingReason: ref.missingReason },
      ),
    );
  }

  const reserve = liq.reserveInUsd ?? liq.liquidityUsd;
  if (reserve != null && reserve < limits.minLiquidityUsd) {
    reasons.push(
      makeReason(
        REASON.CHECK_THIN_LIQUIDITY,
        `Pool reserve_in_usd ${reserve} is below minimum ${limits.minLiquidityUsd} USD.`,
        venue,
        { reserveInUsd: reserve, minLiquidityUsd: limits.minLiquidityUsd, poolAddress: liq.poolAddress },
      ),
    );
  } else if (reserve == null) {
    reasons.push(
      makeReason(
        REASON.CHECK_THIN_LIQUIDITY,
        `Liquidity reserve_in_usd is missing (${liq.missingReason ?? "unknown"}).`,
        venue,
        { missingReason: liq.missingReason },
      ),
    );
  }

  if (liq.confidence === "refused") {
    reasons.push(
      makeReason(
        REASON.CHECK_SLIPPAGE_EST,
        `Slippage estimate refused: ${liq.missingReason ?? "pool composition unsuitable"}.`,
        venue,
        { method: liq.method, poolAddress: liq.poolAddress, label: "estimate" },
      ),
    );
  } else if (liq.slippageEstimateBps != null) {
    if (liq.slippageEstimateBps > limits.maxSlippageBps) {
      reasons.push(
        makeReason(
          REASON.CHECK_SLIPPAGE_EST,
          `Estimated slippage ${liq.slippageEstimateBps.toFixed(0)} bps exceeds cap ${limits.maxSlippageBps} bps (estimate only, method ${liq.method}).`,
          venue,
          {
            slippageEstimateBps: liq.slippageEstimateBps,
            maxSlippageBps: limits.maxSlippageBps,
            method: liq.method,
            poolAddress: liq.poolAddress,
            label: "estimate",
          },
        ),
      );
    }
  } else {
    reasons.push(
      makeReason(
        REASON.CHECK_SLIPPAGE_EST,
        `Slippage estimate unavailable (${liq.missingReason ?? "no composition"}).`,
        venue,
        { label: "estimate", method: liq.method, poolAddress: liq.poolAddress },
      ),
    );
  }

  if (deps.tokenRisk && !risk.notApplicable) {
    const mint = authorityState(risk.mintAuthority);
    const freeze = authorityState(risk.freezeAuthority);
    figures.push({
      kind: "mintAuthority",
      value: risk.mintAuthority,
      source: risk.source,
    });
    figures.push({
      kind: "freezeAuthority",
      value: risk.freezeAuthority,
      source: risk.source,
    });

    if (mint === "present") {
      reasons.push(
        makeReason(
          REASON.CHECK_TOKEN_AUTHORITY,
          `Mint authority is present (${risk.mintAuthority}).`,
          venue,
          { field: "mint_authority", value: risk.mintAuthority },
        ),
      );
    } else if (mint === "unknown") {
      reasons.push(
        makeReason(
          REASON.CHECK_TOKEN_AUTHORITY_UNKNOWN,
          "Mint authority is unknown (null); fail closed.",
          venue,
          { field: "mint_authority" },
        ),
      );
    }

    if (freeze === "present") {
      reasons.push(
        makeReason(
          REASON.CHECK_TOKEN_AUTHORITY,
          `Freeze authority is present (${risk.freezeAuthority}).`,
          venue,
          { field: "freeze_authority", value: risk.freezeAuthority },
        ),
      );
    } else if (freeze === "unknown") {
      reasons.push(
        makeReason(
          REASON.CHECK_TOKEN_AUTHORITY_UNKNOWN,
          "Freeze authority is unknown (null); fail closed.",
          venue,
          { field: "freeze_authority" },
        ),
      );
    }
  } else if (deps.tokenRisk && "missingReason" in risk && risk.missingReason) {
    reasons.push(
      makeReason(
        REASON.CHECK_TOKEN_AUTHORITY_UNKNOWN,
        `Token risk call failed: ${risk.missingReason}.`,
        venue,
      ),
    );
  }

  const outcome = reasons.length > 0 ? "block" : "allow";
  const asOf = new Date().toISOString();

  let paperFill: PaperFillBooked | null = null;
  if (outcome === "allow" && options?.bookPaperFill) {
    paperFill = options.bookPaperFill({
      side: input.side,
      notionalUsd: input.notionalUsd,
      quotedPrice: input.quotedPrice,
      referencePrice: ref.price,
      gapBps: computedGapBps,
      slippageEstimateBps: liq.slippageEstimateBps,
      liquiditySource: liq.source,
      asOf,
      tokenAddress: address,
    });
  }

  return {
    outcome,
    venue,
    reasons,
    figures,
    gapBps: computedGapBps,
    paperFill,
    attribution: ATTRIBUTION_ONCHAIN,
  };
}