import type { CoinGeckoClient } from "../../coingecko/client.js";
import type { SearchPoolsResponse } from "../../coingecko/types.js";
import type { Asset, AssetCandidate } from "../../core/types.js";

const NETWORK = "solana";

export type ResolveResult =
  | { status: "resolved"; asset: Asset }
  | { status: "ambiguous"; candidates: AssetCandidate[] }
  | { status: "not_found" };

export async function resolveSolanaAsset(
  client: CoinGeckoClient,
  asset: Asset,
): Promise<ResolveResult> {
  if (asset.address) {
    return { status: "resolved", asset: { ...asset, address: asset.address } };
  }
  const query = asset.symbol ?? asset.marketId;
  if (!query) return { status: "not_found" };

  const body = await client.getJson<SearchPoolsResponse>("/onchain/search/pools", {
    query,
    network: NETWORK,
    include: "base_token,quote_token,dex",
  });

  const tokens = (body.included ?? []).filter((i) => i.type === "token");
  const candidates: AssetCandidate[] = [];
  const seen = new Set<string>();
  for (const t of tokens) {
    const addr = t.attributes?.address;
    if (!addr || seen.has(addr)) continue;
    seen.add(addr);
    candidates.push({
      address: addr,
      symbol: t.attributes?.symbol ?? null,
      name: t.attributes?.name ?? null,
      coingeckoCoinId: t.attributes?.coingecko_coin_id ?? null,
      poolAddress: body.data[0]?.attributes?.address ?? null,
    });
  }

  const exact = candidates.filter(
    (c) => c.symbol?.toLowerCase() === query.toLowerCase() || c.address === query,
  );
  if (exact.length === 1) {
    return { status: "resolved", asset: { ...asset, address: exact[0].address } };
  }
  if (candidates.length === 1) {
    return { status: "resolved", asset: { ...asset, address: candidates[0].address } };
  }
  if (candidates.length > 1) {
    return { status: "ambiguous", candidates };
  }
  return { status: "not_found" };
}

export async function resolveSolanaAssetFixture(asset: Asset): Promise<ResolveResult> {
  if (asset.address) return { status: "resolved", asset };
  const query = asset.symbol?.toLowerCase();
  if (query === "jup") {
    return {
      status: "resolved",
      asset: { ...asset, address: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
    };
  }
  if (query === "ambig") {
    return {
      status: "ambiguous",
      candidates: [
        {
          address: "TokenA1111111111111111111111111111111111",
          symbol: "AMB",
          name: "Ambiguous A",
          coingeckoCoinId: null,
          poolAddress: "poolA",
        },
        {
          address: "TokenB2222222222222222222222222222222222",
          symbol: "AMB",
          name: "Ambiguous B",
          coingeckoCoinId: null,
          poolAddress: "poolB",
        },
      ],
    };
  }
  return { status: "not_found" };
}