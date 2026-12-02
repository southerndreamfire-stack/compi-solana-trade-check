import { CoinGeckoClient } from "../../coingecko/client.js";
import type {
  OnchainSimplePriceResponse,
  TokenDataResponse,
  TokenInfoResponse,
  TokenPoolsResponse,
} from "../../coingecko/types.js";
import type {
  LiquidityProvider,
  LiquiditySnapshot,
  ReferencePriceProvider,
  ReferencePriceSnapshot,
  SlippageEstimate,
  TokenRiskProvider,
  TokenRiskSnapshot,
  TradeSide,
} from "../../core/types.js";

const NETWORK = "solana";

function nowIso(): string {
  return new Date().toISOString();
}

function parseUsd(s: string | undefined): number | null {
  if (s == null || s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function createSolanaCoinGeckoProviders(client: CoinGeckoClient): {
  referencePrice: ReferencePriceProvider;
  liquidity: LiquidityProvider;
  tokenRisk: TokenRiskProvider;
} {
  const referencePrice: ReferencePriceProvider = {
    async getReferencePrice(tokenMint: string): Promise<ReferencePriceSnapshot> {
      const fetchedAt = nowIso();
      try {
        const body = await client.getJson<OnchainSimplePriceResponse>(
          `/onchain/simple/networks/${NETWORK}/token_price/${encodeURIComponent(tokenMint)}`,
          {
            include_total_reserve_in_usd: true,
            include_24hr_vol: true,
          },
        );
        const raw = body.data.attributes.token_prices[tokenMint];
        const price = parseUsd(raw);
        return {
          tokenMint,
          referencePriceUsd: price,
          source: "coingecko:onchain.simple.token_price",
          fetchedAt,
          missingReason: price == null ? "token_not_in_response" : undefined,
        };
      } catch (e) {
        return {
          tokenMint,
          referencePriceUsd: null,
          source: "coingecko:onchain.simple.token_price",
          fetchedAt,
          missingReason: e instanceof Error ? e.message : "fetch_failed",
        };
      }
    },
  };

  async function topPoolReserve(tokenMint: string): Promise<number | null> {
    try {
      const pools = await client.getJson<TokenPoolsResponse>(
        `/onchain/networks/${NETWORK}/tokens/${encodeURIComponent(tokenMint)}/pools`,
      );
      const first = pools.data[0];
      return parseUsd(first?.attributes?.reserve_in_usd);
    } catch {
      return null;
    }
  }

  const liquidity: LiquidityProvider = {
    async getLiquidity(tokenMint: string): Promise<LiquiditySnapshot> {
      const fetchedAt = nowIso();
      try {
        const simple = await client.getJson<OnchainSimplePriceResponse>(
          `/onchain/simple/networks/${NETWORK}/token_price/${encodeURIComponent(tokenMint)}`,
          { include_total_reserve_in_usd: true },
        );
        const total = parseUsd(simple.data.attributes.total_reserve_in_usd?.[tokenMint]);

        const tokenData = await client.getJson<TokenDataResponse>(
          `/onchain/networks/${NETWORK}/tokens/${encodeURIComponent(tokenMint)}`,
          { include: "top_pools" },
        );
        const attrReserve = parseUsd(tokenData.data.attributes.total_reserve_in_usd);
        const included = tokenData.included?.find((i) => i.type === "pool");
        const topPool = parseUsd(included?.attributes?.reserve_in_usd);
        const fallbackTop = topPool ?? (await topPoolReserve(tokenMint));

        const totalReserveInUsd = total ?? attrReserve;
        return {
          tokenMint,
          totalReserveInUsd,
          topPoolReserveInUsd: fallbackTop,
          source: "coingecko:onchain.token_data_and_simple_price",
          fetchedAt,
          missingReason: totalReserveInUsd == null && fallbackTop == null ? "no_reserve_fields" : undefined,
        };
      } catch (e) {
        return {
          tokenMint,
          totalReserveInUsd: null,
          topPoolReserveInUsd: null,
          source: "coingecko:onchain.token_data_and_simple_price",
          fetchedAt,
          missingReason: e instanceof Error ? e.message : "fetch_failed",
        };
      }
    },

    async estimateSlippage(
      tokenMint: string,
      _side: TradeSide,
      sizeUsd: number,
    ): Promise<SlippageEstimate> {
      const liq = await liquidity.getLiquidity(tokenMint);
      const poolReserveUsdUsed = liq.topPoolReserveInUsd ?? liq.totalReserveInUsd;
      if (poolReserveUsdUsed == null || poolReserveUsdUsed <= 0) {
        return {
          slippageEstPct: null,
          method: "constant_product_estimate",
          poolReserveUsdUsed: null,
          label: "estimate",
          missingReason: "no_pool_reserve",
        };
      }
      const slippageEstPct = (sizeUsd / (2 * poolReserveUsdUsed)) * 100;
      return {
        slippageEstPct,
        method: "constant_product_estimate",
        poolReserveUsdUsed,
        label: "estimate",
      };
    },
  };

  const tokenRisk: TokenRiskProvider = {
    async getTokenRisk(tokenMint: string): Promise<TokenRiskSnapshot> {
      const fetchedAt = nowIso();
      try {
        const info = await client.getJson<TokenInfoResponse>(
          `/onchain/networks/${NETWORK}/tokens/${encodeURIComponent(tokenMint)}/info`,
        );
        const a = info.data.attributes;
        return {
          tokenMint,
          mintAuthority: a.mint_authority ?? null,
          freezeAuthority: a.freeze_authority ?? null,
          source: "coingecko:onchain.tokens.info",
          fetchedAt,
        };
      } catch (e) {
        return {
          tokenMint,
          mintAuthority: null,
          freezeAuthority: null,
          source: "coingecko:onchain.tokens.info",
          fetchedAt,
          missingReason: e instanceof Error ? e.message : "fetch_failed",
        };
      }
    },
  };

  return { referencePrice, liquidity, tokenRisk };
}