import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type {
  Asset,
  LiquidityProvider,
  ReferencePriceProvider,
  TokenRiskProvider,
} from "../../core/types.js";
import type {
  OnchainSimplePriceResponse,
  PoolDataResponse,
  TokenDataResponse,
  TokenInfoResponse,
} from "../../coingecko/types.js";
import { coingeckoSource } from "../../core/source.js";
import { estimateSlippageBpsFromComposition } from "./slippage.js";

const FIXTURE_ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../../tests/fixtures/coingecko");

function loadJson<T>(name: string): T {
  return JSON.parse(readFileSync(join(FIXTURE_ROOT, name), "utf8")) as T;
}

const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const THIN = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN_thin";
const RISKY = "RiskyMint111111111111111111111111111111111";
const UNKNOWN = "UnknownMint222222222222222222222222222222222";

export function createFixtureSolanaProviders(): {
  referencePrice: ReferencePriceProvider;
  liquidity: LiquidityProvider;
  tokenRisk: TokenRiskProvider;
} {
  const simple = loadJson<OnchainSimplePriceResponse>("simple_token_price.json");
  const tokenData = loadJson<TokenDataResponse>("token_data_top_pools.json");
  const poolData = loadJson<PoolDataResponse>("pool_data_composition.json");
  const tokenInfoSafe = loadJson<TokenInfoResponse>("token_info_safe.json");
  const tokenInfoRisky = loadJson<TokenInfoResponse>("token_info_risky.json");
  const tokenInfoUnknown = loadJson<TokenInfoResponse>("token_info_unknown_authority.json");

  const infoByMint: Record<string, TokenInfoResponse> = {
    [JUP]: tokenInfoSafe,
    [THIN]: tokenInfoSafe,
    [RISKY]: tokenInfoRisky,
    [UNKNOWN]: tokenInfoUnknown,
  };

  function addr(asset: Asset): string {
    if (!asset.address) throw new Error("address required in fixture mode");
    return asset.address;
  }

  return {
    referencePrice: {
      async getPrice(asset) {
        const address = addr(asset);
        const price = simple.data.attributes.token_prices[address];
        return {
          price: price ? Number(price) : null,
          source: coingeckoSource(
            "/onchain/simple/networks/solana/token_price/{addresses}",
            `data.attributes.token_prices.${address}`,
          ),
          asOf: "2026-12-02T00:00:00.000Z",
          missingReason: price ? undefined : "token_not_in_fixture",
        };
      },
    },
    liquidity: {
      async getLiquidity(asset, side, notionalUsd) {
        const address = addr(asset);
        const total = simple.data.attributes.total_reserve_in_usd?.[address];
        const pool = address === THIN ? loadJson<PoolDataResponse>("pool_data_thin.json") : poolData;
        const a = pool.data.attributes;
        const reserveInUsd = total ? Number(total) : Number(a.reserve_in_usd ?? tokenData.included?.[0]?.attributes?.reserve_in_usd);
        const baseLiq = Number(a.base_token_liquidity_usd);
        const quoteLiq = Number(a.quote_token_liquidity_usd);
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
          poolAddress: a.address ?? "7XawhbbxtsRcQA8KTkHT9f9nc6d69UwqCDh6U5EEbEmX",
          confidence: address === THIN ? "high" : "high",
          source: coingeckoSource("/onchain/networks/solana/pools/{address}", "attributes.reserve_in_usd"),
          asOf: "2026-12-02T00:00:00.000Z",
        };
      },
    },
    tokenRisk: {
      async getTokenRisk(asset) {
        const address = addr(asset);
        const info = infoByMint[address] ?? tokenInfoUnknown;
        return {
          mintAuthority: info.data.attributes.mint_authority ?? null,
          freezeAuthority: info.data.attributes.freeze_authority ?? null,
          source: coingeckoSource("/onchain/networks/solana/tokens/{address}/info", "attributes.mint_authority"),
          asOf: "2026-12-02T00:00:00.000Z",
        };
      },
    },
  };
}