import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type {
  LiquidityProvider,
  ReferencePriceProvider,
  TokenRiskProvider,
} from "../../core/types.js";
import type {
  OnchainSimplePriceResponse,
  TokenDataResponse,
  TokenInfoResponse,
} from "../../coingecko/types.js";

const FIXTURE_ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../../tests/fixtures/coingecko");

function loadJson<T>(name: string): T {
  return JSON.parse(readFileSync(join(FIXTURE_ROOT, name), "utf8")) as T;
}

export function createFixtureSolanaProviders(tokenMint: string): {
  referencePrice: ReferencePriceProvider;
  liquidity: LiquidityProvider;
  tokenRisk: TokenRiskProvider;
} {
  const simple = loadJson<OnchainSimplePriceResponse>("simple_token_price.json");
  const tokenData = loadJson<TokenDataResponse>("token_data_top_pools.json");
  const tokenInfo = loadJson<TokenInfoResponse>("token_info_safe.json");
  const tokenInfoRisky = loadJson<TokenInfoResponse>("token_info_risky.json");
  const tokenInfoUnknown = loadJson<TokenInfoResponse>("token_info_unknown_authority.json");

  const infoByMint: Record<string, TokenInfoResponse> = {
    [tokenMint]: tokenInfo,
    RiskyMint111111111111111111111111111111111: tokenInfoRisky,
    UnknownMint222222222222222222222222222222222: tokenInfoUnknown,
  };

  return {
    referencePrice: {
      async getReferencePrice(mint) {
        const price = simple.data.attributes.token_prices[mint];
        return {
          tokenMint: mint,
          referencePriceUsd: price ? Number(price) : null,
          source: "fixture:coingecko:onchain.simple.token_price",
          fetchedAt: "2026-12-02T00:00:00.000Z",
          missingReason: price ? undefined : "token_not_in_fixture",
        };
      },
    },
    liquidity: {
      async getLiquidity(mint) {
        const total = simple.data.attributes.total_reserve_in_usd?.[mint];
        const attr = tokenData.data.attributes.total_reserve_in_usd;
        const pool = tokenData.included?.[0]?.attributes?.reserve_in_usd;
        const totalReserveInUsd = total ? Number(total) : attr ? Number(attr) : null;
        const topPoolReserveInUsd =
          mint.endsWith("_thin") && totalReserveInUsd != null
            ? totalReserveInUsd
            : pool
              ? Number(pool)
              : null;
        return {
          tokenMint: mint,
          totalReserveInUsd,
          topPoolReserveInUsd,
          source: "fixture:coingecko:onchain.token_data",
          fetchedAt: "2026-12-02T00:00:00.000Z",
        };
      },
      async estimateSlippage(mint, _side, sizeUsd) {
        const pool = tokenData.included?.[0]?.attributes?.reserve_in_usd;
        const reserve = pool ? Number(pool) : null;
        if (!reserve || reserve <= 0) {
          return {
            slippageEstPct: null,
            method: "constant_product_estimate",
            poolReserveUsdUsed: null,
            label: "estimate",
            missingReason: "no_pool_reserve",
          };
        }
        return {
          slippageEstPct: (sizeUsd / (2 * reserve)) * 100,
          method: "constant_product_estimate",
          poolReserveUsdUsed: reserve,
          label: "estimate",
        };
      },
    },
    tokenRisk: {
      async getTokenRisk(mint) {
        const info = infoByMint[mint] ?? tokenInfoUnknown;
        return {
          tokenMint: mint,
          mintAuthority: info.data.attributes.mint_authority ?? null,
          freezeAuthority: info.data.attributes.freeze_authority ?? null,
          source: "fixture:coingecko:onchain.tokens.info",
          fetchedAt: "2026-12-02T00:00:00.000Z",
        };
      },
    },
  };
}