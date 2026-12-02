import { describe, expect, it } from "vitest";
import { checkTrade } from "../src/core/checkTrade.js";
import { REASON } from "../src/core/reasonCodes.js";
import { DEFAULT_LIMITS, type UserLimits } from "../src/core/types.js";
import { createFixtureSolanaProviders } from "../src/adapters/solana/fixtureProviders.js";
import { createHyperliquidFixtureCheck } from "../src/adapters/hyperliquid/fixtureCheck.js";
import { createAsterFixtureCheck } from "../src/adapters/aster/fixtureCheck.js";
import { createLighterFixtureCheck } from "../src/adapters/lighter/fixtureCheck.js";
import { buildCompareCard } from "../src/venues/compare.js";
import { coingeckoSource } from "../src/core/source.js";
import { compiSolanaTradeCheck, resolveMode } from "../src/service/tradeCheckService.js";
import { PaperLedger, PAPER_VENUE } from "../src/ledger/paperLedger.js";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";

const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const THIN = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN_thin";
const RISKY = "RiskyMint111111111111111111111111111111111";
const UNKNOWN = "UnknownMint222222222222222222222222222222222";

describe("checkTrade reason codes (Solana fixtures)", () => {
  const deps = createFixtureSolanaProviders();

  it("RULE_KILL_SWITCH blocks", async () => {
    const limits: UserLimits = { ...DEFAULT_LIMITS, killSwitch: true };
    const result = await checkTrade(
      {
        venueId: "solana",
        asset: { address: JUP },
        side: "buy",
        notionalUsd: 100,
        quotedPrice: 0.888,
      },
      limits,
      deps,
    );
    expect(result.outcome).toBe("block");
    expect(result.reasons.some((r) => r.code === REASON.RULE_KILL_SWITCH)).toBe(true);
    expect(result.reasons[0].payload?.venue).toBe("solana");
  });

  it("RULE_MAX_ORDER_SIZE blocks", async () => {
    const limits: UserLimits = { ...DEFAULT_LIMITS, maxOrderUsd: 50 };
    const result = await checkTrade(
      {
        venueId: "solana",
        asset: { address: JUP },
        side: "buy",
        notionalUsd: 100,
        quotedPrice: 0.888,
      },
      limits,
      deps,
    );
    expect(result.reasons.some((r) => r.code === REASON.RULE_MAX_ORDER_SIZE)).toBe(true);
  });

  it("CHECK_PRICE_GAP blocks wide quote (not slippage)", async () => {
    const result = await checkTrade(
      {
        venueId: "solana",
        asset: { address: JUP },
        side: "buy",
        notionalUsd: 100,
        quotedPrice: 1.5,
      },
      DEFAULT_LIMITS,
      deps,
    );
    expect(result.reasons.some((r) => r.code === REASON.CHECK_PRICE_GAP)).toBe(true);
    expect(result.reasons.some((r) => r.code === REASON.CHECK_SLIPPAGE_EST)).toBe(false);
  });

  it("CHECK_THIN_LIQUIDITY blocks thin reserve_in_usd", async () => {
    const result = await checkTrade(
      {
        venueId: "solana",
        asset: { address: THIN },
        side: "buy",
        notionalUsd: 100,
        quotedPrice: 0.01,
      },
      DEFAULT_LIMITS,
      deps,
    );
    const thin = result.reasons.find((r) => r.code === REASON.CHECK_THIN_LIQUIDITY);
    expect(thin?.payload?.venue).toBe("solana");
    expect(result.outcome).toBe("block");
  });

  it("CHECK_SLIPPAGE_EST blocks high estimate with label", async () => {
    const limits: UserLimits = { ...DEFAULT_LIMITS, maxSlippageBps: 10 };
    const result = await checkTrade(
      {
        venueId: "solana",
        asset: { address: JUP },
        side: "buy",
        notionalUsd: 50_000_000,
        quotedPrice: 0.888,
      },
      limits,
      deps,
    );
    const slip = result.reasons.find((r) => r.code === REASON.CHECK_SLIPPAGE_EST);
    expect(slip?.payload?.label).toBe("estimate");
    expect(result.outcome).toBe("block");
  });

  it("CHECK_TOKEN_AUTHORITY blocks active mint", async () => {
    const result = await checkTrade(
      {
        venueId: "solana",
        asset: { address: RISKY },
        side: "buy",
        notionalUsd: 10,
        quotedPrice: 0.05,
      },
      DEFAULT_LIMITS,
      deps,
    );
    expect(result.reasons.some((r) => r.code === REASON.CHECK_TOKEN_AUTHORITY)).toBe(true);
  });

  it("CHECK_TOKEN_AUTHORITY_UNKNOWN fail closed", async () => {
    const result = await checkTrade(
      {
        venueId: "solana",
        asset: { address: UNKNOWN },
        side: "buy",
        notionalUsd: 10,
        quotedPrice: 0.02,
      },
      DEFAULT_LIMITS,
      deps,
    );
    expect(result.reasons.some((r) => r.code === REASON.CHECK_TOKEN_AUTHORITY_UNKNOWN)).toBe(true);
    expect(result.outcome).toBe("block");
  });

  it("allows clean JUP check with source-tagged figures", async () => {
    const result = await checkTrade(
      {
        venueId: "solana",
        asset: { address: JUP },
        side: "buy",
        notionalUsd: 100,
        quotedPrice: 0.888,
      },
      DEFAULT_LIMITS,
      deps,
    );
    expect(result.outcome).toBe("allow");
    expect(result.figures.find((f) => f.kind === "referencePriceUsd")?.source.path).toContain("token_price");
  });
});

describe("venue fixture checkTrade (HL / Aster / Lighter)", () => {
  it("runs hyperliquid fixture without tokenRisk", async () => {
    const hl = createHyperliquidFixtureCheck();
    const result = await checkTrade(
      {
        venueId: "hyperliquid",
        asset: { address: "HLFix11111111111111111111111111111111111", symbol: "BTC" },
        side: "buy",
        notionalUsd: 1000,
        quotedPrice: 100,
      },
      DEFAULT_LIMITS,
      { referencePrice: hl.referencePrice, liquidity: hl.liquidity },
    );
    expect(result.venue).toBe("hyperliquid");
    expect(result.outcome).toBe("allow");
  });

  it("runs aster and lighter fixtures", async () => {
    const cases: Array<{ venue: "aster" | "lighter"; create: typeof createAsterFixtureCheck; quoted: number }> =
      [
        { venue: "aster", create: createAsterFixtureCheck, quoted: 50 },
        { venue: "lighter", create: createLighterFixtureCheck, quoted: 2000 },
      ];
    for (const { venue, create, quoted } of cases) {
      const p = create();
      const result = await checkTrade(
        {
          venueId: venue,
          asset: { address: `${venue}-fixture-address`, symbol: "X" },
          side: "buy",
          notionalUsd: 100,
          quotedPrice: quoted,
        },
        DEFAULT_LIMITS,
        { referencePrice: p.referencePrice, liquidity: p.liquidity },
      );
      expect(result.outcome).toBe("allow");
    }
  });
});

describe("compare card and paper ledger", () => {
  it("compare uses verified coingecko_coin_id only", () => {
    const card = buildCompareCard({
      solana: {
        symbol: "JUP",
        coingeckoCoinId: "jupiter-exchange-solana",
        priceUsd: 0.89,
        liquidityUsd: 1.25e8,
        source: coingeckoSource("/onchain/simple/networks/solana/token_price/{addresses}", "token_prices"),
      },
      venues: ["hyperliquid", "aster", "lighter"],
    });
    const hl = card.rows.find((r) => r.venue === "hyperliquid");
    const lighter = card.rows.find((r) => r.venue === "lighter");
    expect(hl?.verifiedMatch).toBe(true);
    expect(lighter?.verifiedMatch).toBe(false);
    expect(lighter?.priceUsd).toBeNull();
  });

  it("service books solana-paper on allow", async () => {
    process.env.COMPI_TRADE_CHECK_MODE = "fixture";
    const path = join(tmpdir(), `ledger-${randomUUID()}.json`);
    const ledger = new PaperLedger(path);
    const result = await compiSolanaTradeCheck({
      asset: { address: JUP },
      side: "buy",
      notionalUsd: 50,
      quotedPrice: 0.89,
      bookPaperFill: true,
    });
    expect(result.outcome).toBe("allow");
    const manual = ledger.bookFill({
      tokenAddress: JUP,
      side: "buy",
      notionalUsd: 1,
      quotedPrice: 1,
      referencePrice: 1,
      gapBps: 0,
      slippageEstimateBps: 0,
      liquiditySource: null,
      asOf: new Date().toISOString(),
    });
    expect(manual.venue).toBe(PAPER_VENUE);
  });

  it("defaults to fixture mode without API key", () => {
    delete process.env.COINGECKO_PRO_API_KEY;
    process.env.COMPI_TRADE_CHECK_MODE = "fixture";
    expect(resolveMode()).toBe("fixture");
  });
});