import { CoinGeckoClient } from "../../coingecko/client.js";
import type {
  OnchainSimplePriceResponse,
  PoolDataResponse,
  TokenDataResponse,
  TokenInfoResponse,
  TokenPoolsResponse,
} from "../../coingecko/types.js";
import type {
  Asset,
  LiquidityProvider,
  LiquidityResult,
  ReferencePriceProvider,
  ReferencePriceResult,
  TokenRiskProvider,
  TokenRiskResult,
  TradeSide,
} from "../../core/types.js";
import { coingeckoSource } from "../../core/source.js";
import { estimateSlippageBpsFromComposition } from "./slippage.js";

const NETWORK = "solana";
const SIMPLE_PATH = `/onchain/simple/networks/${NETWORK}/token_price`;
const TOKEN_PATH = `/onchain/networks/${NETWORK}/tokens`;
const POOLS_PATH = `/onchain/networks/${NETWORK}/tokens`;

function nowIso(): string {
  return new Date().toISOString();
}

function parseUsd(s: string | undefined): number | null {
  if (s == null || s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function requireAddress(asset: Asset): string {
  if (!asset.address) throw new Error("asset.address required");
  return asset.address;
}

async function pickPoolAddress(
  client: CoinGeckoClient,
  tokenMint: string,
  poolAddress?: string,
): Promise<string | null> {
  if (poolAddress) return poolAddress;
  const pools = await client.getJson<TokenPoolsResponse>(
    `${POOLS_PATH}/${encodeURIComponent(tokenMint)}/pools`,
  );
  const sorted = [...pools.data].sort(
    (a, b) => (parseUsd(b.attributes?.reserve_in_usd) ?? 0) - (parseUsd(a.attributes?.reserve_in_usd) ?? 0),
  );
  return sorted[0]?.attributes?.address ?? null;
}

export function createSolanaCoinGeckoProviders(client: CoinGeckoClient): {
  referencePrice: ReferencePriceProvider;
  liquidity: LiquidityProvider;
  tokenRisk: TokenRiskProvider;
} {
  const referencePrice: ReferencePriceProvider = {
    async getPrice(asset: Asset): Promise<ReferencePriceResult> {
      const address = requireAddress(asset);
      const asOf = nowIso();
      const path = `${SIMPLE_PATH}/{addresses}`;
      try {
        const body = await client.getJson<OnchainSimplePriceResponse>(
          `${SIMPLE_PATH}/${encodeURIComponent(address)}`,
          { include_24hr_vol: true, include_total_reserve_in_usd: true },
        );
        let price = parseUsd(body.data.attributes.token_prices[address]);
        let field = `data.attributes.token_prices.${address}`;
        if (price == null) {
          const tokenData = await client.getJson<TokenDataResponse>(
            `${TOKEN_PATH}/${encodeURIComponent(address)}`,
          );
          price = parseUsd(tokenData.data.attributes.price_usd);
          field = "data.attributes.price_usd";
          return {
            price,
            source: coingeckoSource(`${TOKEN_PATH}/{address}`, field),
            asOf,
            missingReason: price == null ? "price_usd_missing" : undefined,
          };
        }
        return {
          price,
          source: coingeckoSource(path, field),
          asOf,
        };
      } catch (e) {
        return {
          price: null,
          source: coingeckoSource(path, `data.attributes.token_prices.${address}`),
          asOf,
          missingReason: e instanceof Error ? e.message : "fetch_failed",
        };
      }
    },
  };

  const liquidity: LiquidityProvider = {
    async getLiquidity(
      asset: Asset,
      side: TradeSide,
      notionalUsd: number,
      poolAddress?: string,
    ): Promise<LiquidityResult> {
      const address = requireAddress(asset);
      const asOf = nowIso();
      const poolPath = `/onchain/networks/${NETWORK}/pools/{address}`;
      try {
        const chosenPool = await pickPoolAddress(client, address, poolAddress);
        if (!chosenPool) {
          return {
            liquidityUsd: null,
            reserveInUsd: null,
            slippageEstimateBps: null,
            method: null,
            poolAddress: null,
            confidence: "refused",
            source: coingeckoSource(`${POOLS_PATH}/{token_address}/pools`, "attributes.address"),
            asOf,
            missingReason: "no_pool",
          };
        }

        const pool = await client.getJson<PoolDataResponse>(
          `/onchain/networks/${NETWORK}/pools/${encodeURIComponent(chosenPool)}`,
          { include_composition: true },
        );
        const a = pool.data.attributes;
        const reserveInUsd = parseUsd(a.reserve_in_usd);
        const baseLiq = parseUsd(a.base_token_liquidity_usd);
        const quoteLiq = parseUsd(a.quote_token_liquidity_usd);
        const launchpad = a.launchpad_details;
        const lowConfidence = Boolean(launchpad && launchpad.completed === false);

        let confidence: "high" | "low" | "refused" = "high";
        if (baseLiq == null || quoteLiq == null) {
          confidence = "low";
        }
        if (lowConfidence) {
          confidence = "low";
        }

        const { bps, method } = estimateSlippageBpsFromComposition({
          side,
          notionalUsd,
          baseTokenLiquidityUsd: baseLiq,
          quoteTokenLiquidityUsd: quoteLiq,
          reserveInUsd,
        });

        return {
          liquidityUsd: reserveInUsd,
          reserveInUsd,
          slippageEstimateBps: bps,
          method,
          poolAddress: chosenPool,
          confidence,
          source: coingeckoSource(poolPath, "attributes.reserve_in_usd"),
          asOf,
          missingReason:
            bps == null
              ? "composition_missing_or_zero"
              : lowConfidence
                ? "bonding_curve_launchpad_incomplete"
                : undefined,
        };
      } catch (e) {
        return {
          liquidityUsd: null,
          reserveInUsd: null,
          slippageEstimateBps: null,
          method: null,
          poolAddress: null,
          confidence: "refused",
          source: coingeckoSource(poolPath, "attributes.reserve_in_usd"),
          asOf,
          missingReason: e instanceof Error ? e.message : "fetch_failed",
        };
      }
    },
  };

  const tokenRisk: TokenRiskProvider = {
    async getTokenRisk(asset: Asset): Promise<TokenRiskResult> {
      const address = requireAddress(asset);
      const asOf = nowIso();
      const path = `${TOKEN_PATH}/{address}/info`;
      try {
        const info = await client.getJson<TokenInfoResponse>(`${TOKEN_PATH}/${encodeURIComponent(address)}/info`);
        const att = info.data.attributes;
        return {
          mintAuthority: att.mint_authority ?? null,
          freezeAuthority: att.freeze_authority ?? null,
          source: coingeckoSource(path, "attributes.mint_authority"),
          asOf,
        };
      } catch (e) {
        return {
          mintAuthority: null,
          freezeAuthority: null,
          source: coingeckoSource(path, "attributes.mint_authority"),
          asOf,
          missingReason: e instanceof Error ? e.message : "fetch_failed",
        };
      }
    },
  };

  return { referencePrice, liquidity, tokenRisk };
}