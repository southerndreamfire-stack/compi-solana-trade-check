import { checkTrade } from "../core/checkTrade.js";
import { DEFAULT_LIMITS, type TradeIntent, type UserLimits } from "../core/types.js";
import { CoinGeckoClient } from "../coingecko/client.js";
import { createSolanaCoinGeckoProviders } from "../adapters/solana/coingeckoProviders.js";
import { createFixtureSolanaProviders } from "../adapters/solana/fixtureProviders.js";
import { PaperLedger } from "../ledger/paperLedger.js";
import type { VenueMarketRow } from "../venues/types.js";
import { compareVerifiedVenues } from "../venues/compare.js";
import { createFixtureVenueProvider } from "../venues/fixtureQuotes.js";
import type { TokenInfoResponse } from "../coingecko/types.js";

export type RunMode = "fixture" | "live";

export function resolveMode(): RunMode {
  const forced = process.env.COMPI_TRADE_CHECK_MODE;
  if (forced === "fixture" || forced === "live") return forced;
  const key = process.env.COINGECKO_PRO_API_KEY;
  return key && key.length > 0 ? "live" : "fixture";
}

export async function runTradeCheck(trade: TradeIntent, limits?: Partial<UserLimits>) {
  const merged: UserLimits = { ...DEFAULT_LIMITS, ...limits };
  const mode = resolveMode();

  const providers =
    mode === "live"
      ? createSolanaCoinGeckoProviders(new CoinGeckoClient())
      : createFixtureSolanaProviders(trade.tokenMint);

  return checkTrade(
    { ...trade, venue: trade.venue || "solana" },
    merged,
    {
      referencePrice: providers.referencePrice,
      liquidity: providers.liquidity,
      tokenRisk: providers.tokenRisk,
    },
  );
}

export async function runPaperSubmit(
  trade: TradeIntent,
  limits?: Partial<UserLimits>,
  ledger?: PaperLedger,
) {
  const check = await runTradeCheck(trade, limits);
  if (check.outcome === "block") {
    return { ok: false as const, check, fill: null };
  }
  const book = ledger ?? new PaperLedger();
  const fill = book.recordFill({
    tokenMint: trade.tokenMint,
    side: trade.side,
    sizeUsd: trade.sizeUsd,
    referencePriceUsd: check.referencePrice?.referencePriceUsd ?? null,
  });
  return { ok: true as const, check, fill };
}

export async function runVenueCompare(tokenMint: string, symbol: string, coingeckoCoinId: string | null) {
  const mode = resolveMode();
  let solanaRow: VenueMarketRow;

  if (mode === "live") {
    const client = new CoinGeckoClient();
    const providers = createSolanaCoinGeckoProviders(client);
    const [ref, liq, info] = await Promise.all([
      providers.referencePrice.getReferencePrice(tokenMint),
      providers.liquidity.getLiquidity(tokenMint),
      client
        .getJson<TokenInfoResponse>(`/onchain/networks/solana/tokens/${encodeURIComponent(tokenMint)}/info`)
        .catch(() => null),
    ]);
    solanaRow = {
      venue: "solana",
      symbol,
      coingeckoCoinId: info?.data.attributes.coingecko_coin_id ?? coingeckoCoinId,
      priceUsd: ref.referencePriceUsd,
      liquidityUsd: liq.totalReserveInUsd ?? liq.topPoolReserveInUsd,
      live: true,
      missingReason: ref.referencePriceUsd == null ? ref.missingReason : undefined,
    };
  } else {
    const providers = createFixtureSolanaProviders(tokenMint);
    const [ref, liq] = await Promise.all([
      providers.referencePrice.getReferencePrice(tokenMint),
      providers.liquidity.getLiquidity(tokenMint),
    ]);
    solanaRow = {
      venue: "solana",
      symbol,
      coingeckoCoinId: coingeckoCoinId ?? "jupiter-exchange-solana",
      priceUsd: ref.referencePriceUsd,
      liquidityUsd: liq.totalReserveInUsd ?? liq.topPoolReserveInUsd,
      live: true,
    };
  }

  const others = [
    createFixtureVenueProvider("hyperliquid"),
    createFixtureVenueProvider("aster"),
    createFixtureVenueProvider("lighter"),
  ];

  return compareVerifiedVenues({ solanaRow, otherProviders: others });
}