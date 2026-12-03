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
import { matchMintInPool, poolPriceUsdForMint } from "./mintInPool.js";
import { estimateSlippageBpsFromComposition } from "./slippage.js";

const NETWORK = "solana";
const SIMPLE_PATH = `/onchain/simple/networks/${NETWORK}/token_price`;
const TOKEN_PATH = `/onchain/networks/${NETWORK}/tokens`;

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

async function fetchPool(
  client: CoinGeckoClient,
  poolAddress: string,
): Promise<PoolDataResponse> {
  return client.getJson<PoolDataResponse>(`/onchain/networks/${NETWORK}/pools/${encodeURIComponent(poolAddress)}`, {
    include_composition: true,
    include: "base_token,quote_token,dex",
  });
}

async function pickPoolForMint(
  client: CoinGeckoClient,
  tokenMint: string,
  poolAddress?: string,
): Promise<{ pool: PoolDataResponse | null; poolAddress: string | null }> {
  if (poolAddress) {
    const pool = await fetchPool(client, poolAddress);
    if (matchMintInPool(tokenMint, pool).mintInPool) {
      return { pool, poolAddress };
    }
    return { pool: null, poolAddress: null };
  }

  const pools = await client.getJson<TokenPoolsResponse>(
    `${TOKEN_PATH}/${encodeURIComponent(tokenMint)}/pools`,
  );
  const sorted = [...pools.data].sort(
    (a, b) => (parseUsd(b.attributes?.reserve_in_usd) ?? 0) - (parseUsd(a.attributes?.reserve_in_usd) ?? 0),
  );
  for (const row of sorted) {
    const addr = row.attributes?.address;
    if (!addr) continue;
    const pool = await fetchPool(client, addr);
    if (matchMintInPool(tokenMint, pool).mintInPool) {
      return { pool, poolAddress: addr };
    }
  }
  return { pool: null, poolAddress: null };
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
      const simplePath = `${SIMPLE_PATH}/{addresses}`;
      try {
        const body = await client.getJson<OnchainSimplePriceResponse>(
          `${SIMPLE_PATH}/${encodeURIComponent(address)}`,
          { include_24hr_vol: true, include_total_reserve_in_usd: true },
        );
        const price = parseUsd(body.data.attributes.token_prices[address]);
        const field = `data.attributes.token_prices.${address}`;
        if (price != null) {
          return { price, source: coingeckoSource(simplePath, field), asOf };
        }

        const tokenData = await client.getJson<TokenDataResponse>(`${TOKEN_PATH}/${encodeURIComponent(address)}`);
        const tokenPrice = parseUsd(tokenData.data.attributes.price_usd);
        if (tokenPrice != null) {
          return {
            price: tokenPrice,
            source: coingeckoSource(`${TOKEN_PATH}/{address}`, "attributes.price_usd"),
            asOf,
          };
        }

        const { pool, poolAddress } = await pickPoolForMint(client, address);
        if (pool && poolAddress) {
          const mintPrice = poolPriceUsdForMint(address, pool);
          if (mintPrice.price != null && mintPrice.field) {
            return {
              price: mintPrice.price,
              source: coingeckoSource(`/onchain/networks/${NETWORK}/pools/{address}`, mintPrice.field),
              asOf,
            };
          }
        }

        return {
          price: null,
          source: coingeckoSource(simplePath, field),
          asOf,
          missingReason: "token_not_in_simple_price_or_mint_matched_pool",
        };
      } catch (e) {
        return {
          price: null,
          source: coingeckoSource(simplePath, `data.attributes.token_prices.${address}`),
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
        const { pool, poolAddress: chosen } = await pickPoolForMint(client, address, poolAddress);
        if (!pool || !chosen) {
          return {
            liquidityUsd: null,
            reserveInUsd: null,
            slippageEstimateBps: null,
            method: null,
            poolAddress: null,
            confidence: "refused",
            source: coingeckoSource(`${TOKEN_PATH}/{token_address}/pools`, "attributes.address"),
            asOf,
            missingReason: "no_pool_with_matching_mint",
          };
        }

        const mintMatch = matchMintInPool(address, pool);
        if (!mintMatch.mintInPool) {
          return {
            liquidityUsd: null,
            reserveInUsd: null,
            slippageEstimateBps: null,
            method: null,
            poolAddress: chosen,
            confidence: "refused",
            source: coingeckoSource(poolPath, "attributes.reserve_in_usd"),
            asOf,
            missingReason: "mint_not_in_pool_composition",
          };
        }

        const a = pool.data.attributes;
        const reserveInUsd = parseUsd(a.reserve_in_usd);
        const baseLiq = parseUsd(a.base_token_liquidity_usd);
        const quoteLiq = parseUsd(a.quote_token_liquidity_usd);
        const launchpad = a.launchpad_details;
        const lowConfidence = Boolean(launchpad && launchpad.completed === false);

        let confidence: "high" | "low" | "refused" = "high";
        if (baseLiq == null || quoteLiq == null) confidence = "low";
        if (lowConfidence) confidence = "low";

        const { bps, method } = estimateSlippageBpsFromComposition({
          side,
          notionalUsd,
          baseTokenLiquidityUsd: baseLiq,
          quoteTokenLiquidityUsd: quoteLiq,
          reserveInUsd,
          mintLeg: mintMatch.leg,
        });

        return {
          liquidityUsd: reserveInUsd,
          reserveInUsd,
          slippageEstimateBps: bps,
          method,
          poolAddress: chosen,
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