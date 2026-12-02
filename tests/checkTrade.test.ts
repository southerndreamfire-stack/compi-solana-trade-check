import { describe, expect, it, beforeEach } from "vitest";
import { checkTrade } from "../src/core/checkTrade.js";
import { REASON } from "../src/core/reasonCodes.js";
import { DEFAULT_LIMITS, type UserLimits } from "../src/core/types.js";
import { createFixtureSolanaProviders } from "../src/adapters/solana/fixtureProviders.js";
import { PaperLedger, PAPER_VENUE } from "../src/ledger/paperLedger.js";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { compareVerifiedVenues } from "../src/venues/compare.js";
import { createFixtureVenueProvider } from "../src/venues/fixtureQuotes.js";

const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const THIN = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN_thin";
const RISKY = "RiskyMint111111111111111111111111111111111";
const UNKNOWN = "UnknownMint222222222222222222222222222222222";

function providers(mint: string) {
  return createFixtureSolanaProviders(mint);
}

describe("checkTrade reason codes", () => {
  it("RULE_KILL_SWITCH blocks", async () => {
    const p = providers(JUP);
    const limits: UserLimits = { ...DEFAULT_LIMITS, killSwitch: true };
    const result = await checkTrade(
      { venue: "solana", tokenMint: JUP, side: "buy", sizeUsd: 100 },
      limits,
      { ...p },
    );
    expect(result.outcome).toBe("block");
    expect(result.checks.some((c) => c.code === REASON.RULE_KILL_SWITCH)).toBe(true);
  });

  it("RULE_MAX_ORDER_SIZE blocks", async () => {
    const p = providers(JUP);
    const limits: UserLimits = { ...DEFAULT_LIMITS, maxOrderSizeUsd: 50 };
    const result = await checkTrade(
      { venue: "solana", tokenMint: JUP, side: "buy", sizeUsd: 100 },
      limits,
      { ...p },
    );
    expect(result.checks.some((c) => c.code === REASON.RULE_MAX_ORDER_SIZE)).toBe(true);
  });

  it("CHECK_PRICE_GAP blocks wide limit", async () => {
    const p = providers(JUP);
    const result = await checkTrade(
      {
        venue: "solana",
        tokenMint: JUP,
        side: "buy",
        sizeUsd: 100,
        limitPriceUsd: 1.5,
      },
      DEFAULT_LIMITS,
      { ...p },
    );
    expect(result.checks.some((c) => c.code === REASON.CHECK_PRICE_GAP)).toBe(true);
  });

  it("CHECK_THIN_LIQUIDITY blocks thin token", async () => {
    const p = providers(THIN);
    const result = await checkTrade(
      { venue: "solana", tokenMint: THIN, side: "buy", sizeUsd: 100 },
      DEFAULT_LIMITS,
      { ...p },
    );
    expect(result.checks.some((c) => c.code === REASON.CHECK_THIN_LIQUIDITY)).toBe(true);
  });

  it("CHECK_SLIPPAGE_EST blocks large order slippage estimate", async () => {
    const p = providers(JUP);
    const limits: UserLimits = { ...DEFAULT_LIMITS, maxSlippageEstPct: 0.01 };
    const result = await checkTrade(
      { venue: "solana", tokenMint: JUP, side: "buy", sizeUsd: 500_000 },
      limits,
      { ...p },
    );
    const slip = result.checks.find((c) => c.code === REASON.CHECK_SLIPPAGE_EST);
    expect(slip).toBeDefined();
    expect(slip?.payload?.label).toBe("estimate");
    expect(result.outcome).toBe("block");
  });

  it("CHECK_TOKEN_AUTHORITY blocks active mint", async () => {
    const p = providers(RISKY);
    const result = await checkTrade(
      { venue: "solana", tokenMint: RISKY, side: "buy", sizeUsd: 10 },
      DEFAULT_LIMITS,
      { ...p },
    );
    const auth = result.checks.find((c) => c.code === REASON.CHECK_TOKEN_AUTHORITY);
    expect(auth?.payload?.venue).toBe("solana");
    expect(result.outcome).toBe("block");
  });

  it("CHECK_TOKEN_AUTHORITY_UNKNOWN warns on unknown authority", async () => {
    const p = providers(UNKNOWN);
    const result = await checkTrade(
      { venue: "solana", tokenMint: UNKNOWN, side: "buy", sizeUsd: 10 },
      DEFAULT_LIMITS,
      { ...p },
    );
    expect(result.checks.some((c) => c.code === REASON.CHECK_TOKEN_AUTHORITY_UNKNOWN)).toBe(true);
    expect(
      result.checks
        .filter((c) => c.code === REASON.CHECK_TOKEN_AUTHORITY_UNKNOWN)
        .every((c) => c.payload?.venue === "solana"),
    ).toBe(true);
  });
});

describe("paper ledger", () => {
  it("records fills on venue solana-paper", () => {
    const path = join(tmpdir(), `ledger-${randomUUID()}.json`);
    const ledger = new PaperLedger(path);
    const fill = ledger.recordFill({
      tokenMint: JUP,
      side: "buy",
      sizeUsd: 25,
      referencePriceUsd: 0.89,
    });
    expect(fill.venue).toBe(PAPER_VENUE);
    expect(ledger.getState().fills).toHaveLength(1);
  });
});

describe("venue compare verified matches", () => {
  it("includes hyperliquid only on verified coingecko_coin_id", async () => {
    const compared = await compareVerifiedVenues({
      solanaRow: {
        venue: "solana",
        symbol: "JUP",
        coingeckoCoinId: "jupiter-exchange-solana",
        priceUsd: 0.89,
        liquidityUsd: 125000000,
        live: true,
      },
      otherProviders: [
        createFixtureVenueProvider("hyperliquid"),
        createFixtureVenueProvider("aster"),
        createFixtureVenueProvider("lighter"),
      ],
    });
    const hl = compared.others.find((o) => o.venue === "hyperliquid");
    const ast = compared.others.find((o) => o.venue === "aster");
    const lig = compared.others.find((o) => o.venue === "lighter");
    expect(hl?.verifiedMatch).toBe(true);
    expect(hl?.priceUsd).toBe(0.885);
    expect(ast?.verifiedMatch).toBe(false);
    expect(ast?.priceUsd).toBeNull();
    expect(lig?.verifiedMatch).toBe(false);
  });
});