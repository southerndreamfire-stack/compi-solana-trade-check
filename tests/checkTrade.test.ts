import { describe, expect, it } from "vitest";
import { checkTrade } from "../src/core/checkTrade.js";
import { REASON } from "../src/core/reasonCodes.js";
import { DEFAULT_LIMITS, type UserLimits } from "../src/core/types.js";
import { createFixtureSolanaProviders } from "../src/adapters/solana/fixtureProviders.js";
import { PaperLedger, PAPER_VENUE } from "../src/ledger/paperLedger.js";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { buildCompareCardFixture } from "../src/venues/compareFixture.js";
import { buildCompareCardLive } from "../src/venues/compareLive.js";
import { coingeckoSource } from "../src/core/source.js";

const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const THIN = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN_thin";
const RISKY = "RiskyMint111111111111111111111111111111111";
const UNKNOWN = "UnknownMint222222222222222222222222222222222";

function providers() {
  return createFixtureSolanaProviders();
}

describe("checkTrade reason codes (Solana fixtures)", () => {
  const JUP_PRICE = 0.233119;

  it("RULE_KILL_SWITCH blocks", async () => {
    const limits: UserLimits = { ...DEFAULT_LIMITS, killSwitch: true };
    const result = await checkTrade(
      { venueId: "solana", asset: { address: JUP }, side: "buy", notionalUsd: 100, quotedPrice: JUP_PRICE },
      limits,
      providers(),
    );
    expect(result.outcome).toBe("block");
    expect(result.reasons.some((c) => c.code === REASON.RULE_KILL_SWITCH)).toBe(true);
  });

  it("RULE_MAX_ORDER_SIZE blocks", async () => {
    const limits: UserLimits = { ...DEFAULT_LIMITS, maxOrderUsd: 50 };
    const result = await checkTrade(
      { venueId: "solana", asset: { address: JUP }, side: "buy", notionalUsd: 100, quotedPrice: JUP_PRICE },
      limits,
      providers(),
    );
    expect(result.reasons.some((c) => c.code === REASON.RULE_MAX_ORDER_SIZE)).toBe(true);
  });

  it("CHECK_PRICE_GAP blocks wide quote (not slippage)", async () => {
    const result = await checkTrade(
      {
        venueId: "solana",
        asset: { address: JUP },
        side: "buy",
        notionalUsd: 100,
        quotedPrice: 0.5,
      },
      DEFAULT_LIMITS,
      providers(),
    );
    expect(result.reasons.some((c) => c.code === REASON.CHECK_PRICE_GAP)).toBe(true);
    expect(result.reasons.some((c) => c.code === REASON.CHECK_SLIPPAGE_EST)).toBe(false);
  });

  it("CHECK_THIN_LIQUIDITY blocks thin reserve_in_usd", async () => {
    const result = await checkTrade(
      { venueId: "solana", asset: { address: THIN }, side: "buy", notionalUsd: 100, quotedPrice: 0.01 },
      DEFAULT_LIMITS,
      providers(),
    );
    expect(result.reasons.find((c) => c.code === REASON.CHECK_THIN_LIQUIDITY)?.payload?.venue).toBe("solana");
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
        quotedPrice: JUP_PRICE,
      },
      limits,
      providers(),
    );
    expect(result.reasons.find((c) => c.code === REASON.CHECK_SLIPPAGE_EST)?.payload?.label).toBe("estimate");
    expect(result.outcome).toBe("block");
  });

  it("CHECK_TOKEN_AUTHORITY blocks active mint", async () => {
    const result = await checkTrade(
      { venueId: "solana", asset: { address: RISKY }, side: "buy", notionalUsd: 10, quotedPrice: 0.05 },
      DEFAULT_LIMITS,
      providers(),
    );
    expect(result.reasons.some((c) => c.code === REASON.CHECK_TOKEN_AUTHORITY)).toBe(true);
  });

  it("CHECK_TOKEN_AUTHORITY_UNKNOWN fail closed", async () => {
    const result = await checkTrade(
      { venueId: "solana", asset: { address: UNKNOWN }, side: "buy", notionalUsd: 10, quotedPrice: 0.02 },
      DEFAULT_LIMITS,
      providers(),
    );
    expect(result.reasons.some((c) => c.code === REASON.CHECK_TOKEN_AUTHORITY_UNKNOWN)).toBe(true);
    expect(result.outcome).toBe("block");
  });

  it("allows clean JUP check with source-tagged figures", async () => {
    const result = await checkTrade(
      {
        venueId: "solana",
        asset: { address: JUP },
        side: "buy",
        notionalUsd: 100,
        quotedPrice: JUP_PRICE,
      },
      DEFAULT_LIMITS,
      providers(),
    );
    expect(result.outcome).toBe("allow");
    expect(result.figures.find((f) => f.kind === "referencePriceUsd")?.source.path).toContain("token_price");
  });
});

describe("venue fixture checkTrade (HL / Aster / Lighter)", () => {
  it("runs hyperliquid fixture without tokenRisk", async () => {
    const { createHyperliquidFixtureCheck } = await import("../src/adapters/hyperliquid/fixtureCheck.js");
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
    const { createAsterFixtureCheck } = await import("../src/adapters/aster/fixtureCheck.js");
    const { createLighterFixtureCheck } = await import("../src/adapters/lighter/fixtureCheck.js");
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
  it("fixture compare uses verified coingecko_coin_id", () => {
    const card = buildCompareCardFixture({
      solana: {
        symbol: "JUP",
        coingeckoCoinId: "jupiter-exchange-solana",
        priceUsd: 0.233119,
        liquidityUsd: 1.25e8,
        source: coingeckoSource("/onchain/simple/networks/solana/token_price/{addresses}", "token_prices"),
      },
      venues: ["hyperliquid", "aster", "lighter"],
    });
    const hl = card.rows.find((o) => o.venue === "hyperliquid");
    const lighter = card.rows.find((o) => o.venue === "lighter");
    expect(hl?.verifiedMatch).toBe(true);
    expect(hl?.exampleFixtureData).toBe(true);
    expect(lighter?.verifiedMatch).toBe(false);
    expect(lighter?.priceUsd).toBeNull();
  });

  it("live compare card omits fixture venue prices", () => {
    const card = buildCompareCardLive({
      solana: {
        symbol: "JUP",
        coingeckoCoinId: "jupiter-exchange-solana",
        priceUsd: 0.233119,
        liquidityUsd: 1e8,
        source: coingeckoSource("/onchain/simple/networks/solana/token_price/{addresses}", "x"),
      },
      listed: {
        price: 0.233042,
        source: coingeckoSource("/simple/price", "jupiter-exchange-solana.usd"),
        attribution: "Price data by Coingecko",
      },
    });
    expect(card.mode).toBe("live");
    const hl = card.rows.find((r) => r.venue === "hyperliquid");
    expect(hl?.priceUsd).toBeNull();
    expect(hl?.status).toBe("no live adapter");
  });

  it("records fills on venue solana-paper", () => {
    const path = join(tmpdir(), `ledger-${randomUUID()}.json`);
    const ledger = new PaperLedger(path);
    const fill = ledger.bookFill({
      tokenAddress: JUP,
      side: "buy",
      notionalUsd: 25,
      quotedPrice: 0.233,
      referencePrice: 0.233119,
      gapBps: 0,
      slippageEstimateBps: 0,
      liquiditySource: null,
      asOf: new Date().toISOString(),
    });
    expect(fill.venue).toBe(PAPER_VENUE);
    expect(ledger.getState().fills).toHaveLength(1);
  });
});