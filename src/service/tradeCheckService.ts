import { checkTrade } from "../core/checkTrade.js";
import { coingeckoSource } from "../core/source.js";
import {
  DEFAULT_LIMITS,
  type Asset,
  type CheckTradeInput,
  type CheckTradeResult,
  type UserLimits,
  type VenueId,
} from "../core/types.js";
import { CoinGeckoClient } from "../coingecko/client.js";
import { createSolanaCoinGeckoProviders } from "../adapters/solana/coingeckoProviders.js";
import { createFixtureSolanaProviders } from "../adapters/solana/fixtureProviders.js";
import { resolveSolanaAsset, resolveSolanaAssetFixture } from "../adapters/solana/resolveAsset.js";
import { PaperLedger } from "../ledger/paperLedger.js";
import { buildCompareCard } from "../venues/compare.js";
import { loadJsonFixtureTokenInfo } from "./fixtureTokenMeta.js";

export type RunMode = "fixture" | "live";

export function resolveMode(): RunMode {
  const forced = process.env.COMPI_TRADE_CHECK_MODE;
  if (forced === "fixture" || forced === "live") return forced;
  const key = process.env.COINGECKO_PRO_API_KEY;
  return key && key.length > 0 ? "live" : "fixture";
}

export interface TradeCheckParams {
  venue: VenueId;
  asset: Asset;
  side: "buy" | "sell";
  notionalUsd: number;
  quotedPrice: number;
  poolAddress?: string;
  limits?: Partial<UserLimits>;
  bookPaperFill?: boolean;
}

function providersForVenue(venue: VenueId, mode: RunMode) {
  if (venue !== "solana") {
    throw new Error(`Live ${venue} check adapter is not available in this entry (fixtures only in tests).`);
  }
  return mode === "live"
    ? createSolanaCoinGeckoProviders(new CoinGeckoClient())
    : createFixtureSolanaProviders();
}

export async function compiTradeCheck(params: TradeCheckParams): Promise<CheckTradeResult> {
  const limits: UserLimits = { ...DEFAULT_LIMITS, ...params.limits };
  const mode = resolveMode();

  if (params.venue !== "solana") {
    return {
      outcome: "block",
      venue: params.venue,
      reasons: [
        {
          code: "CHECK_PRICE_GAP",
          message: `Live compi_trade_check for ${params.venue} is not available in this public entry (fixture adapter tests only).`,
          venue: params.venue,
          payload: { venue: params.venue, live: false },
        },
      ],
      figures: [],
      gapBps: null,
      paperFill: null,
      attribution: "On-chain data provided by GeckoTerminal",
    };
  }

  const resolved =
    mode === "live"
      ? await resolveSolanaAsset(new CoinGeckoClient(), params.asset)
      : await resolveSolanaAssetFixture(params.asset);

  if (resolved.status === "ambiguous") {
    return {
      outcome: "block",
      venue: "solana",
      reasons: [
        {
          code: "CHECK_PRICE_GAP",
          message: "Ambiguous asset identity; choose one candidate address before trading.",
          venue: "solana",
        },
      ],
      figures: [],
      gapBps: null,
      paperFill: null,
      candidates: resolved.candidates,
      attribution: "On-chain data provided by GeckoTerminal",
    };
  }

  if (resolved.status === "not_found" || !resolved.asset.address) {
    return {
      outcome: "block",
      venue: "solana",
      reasons: [
        {
          code: "CHECK_PRICE_GAP",
          message: "Asset not found on Solana via CoinGecko search.",
          venue: "solana",
        },
      ],
      figures: [],
      gapBps: null,
      paperFill: null,
      attribution: "On-chain data provided by GeckoTerminal",
    };
  }

  const asset = resolved.asset;
  const deps = providersForVenue("solana", mode);
  const input: CheckTradeInput = {
    venueId: "solana",
    asset,
    side: params.side,
    notionalUsd: params.notionalUsd,
    quotedPrice: params.quotedPrice,
    poolAddress: params.poolAddress,
  };

  const ledger = params.bookPaperFill ? new PaperLedger() : undefined;
  return checkTrade(input, limits, deps, {
    bookPaperFill: ledger
      ? (fill) => ledger.bookFill(fill)
      : undefined,
  });
}

export async function compiSolanaTradeCheck(
  params: Omit<TradeCheckParams, "venue">,
): Promise<CheckTradeResult> {
  return compiTradeCheck({ ...params, venue: "solana" });
}

export async function compiSolanaCompare(params: {
  tokenAddress: string;
  symbol: string;
  coingeckoCoinId?: string | null;
  onchainPriceUsd?: number | null;
  liquidityUsd?: number | null;
}) {
  const mode = resolveMode();
  const meta = loadJsonFixtureTokenInfo(params.tokenAddress);
  const coinId = params.coingeckoCoinId ?? meta?.coingecko_coin_id ?? null;

  let priceUsd = params.onchainPriceUsd ?? null;
  let liquidityUsd = params.liquidityUsd ?? null;
  const priceSource = coingeckoSource(
    "/onchain/simple/networks/solana/token_price/{addresses}",
    `data.attributes.token_prices.${params.tokenAddress}`,
  );

  if (mode === "live" && priceUsd == null) {
    const client = new CoinGeckoClient();
    const providers = createSolanaCoinGeckoProviders(client);
    const [ref, liq] = await Promise.all([
      providers.referencePrice.getPrice({ address: params.tokenAddress }),
      providers.liquidity.getLiquidity({ address: params.tokenAddress }, "buy", 1),
    ]);
    priceUsd = ref.price;
    liquidityUsd = liq.reserveInUsd;
  }

  if (mode === "fixture" && priceUsd == null) {
    const providers = createFixtureSolanaProviders();
    const [ref, liq] = await Promise.all([
      providers.referencePrice.getPrice({ address: params.tokenAddress }),
      providers.liquidity.getLiquidity({ address: params.tokenAddress }, "buy", 1),
    ]);
    priceUsd = ref.price;
    liquidityUsd = liq.reserveInUsd;
  }

  return buildCompareCard({
    solana: {
      symbol: params.symbol,
      coingeckoCoinId: coinId,
      priceUsd,
      liquidityUsd,
      source: priceSource,
    },
    venues: ["hyperliquid", "aster", "lighter"],
  });
}