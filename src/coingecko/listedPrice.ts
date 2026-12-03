import type { SimpleListedPriceResponse } from "./types.js";
import { CoinGeckoClient } from "./client.js";
import { coingeckoSource } from "../core/source.js";

export async function fetchListedPriceUsd(
  client: CoinGeckoClient,
  coinId: string,
): Promise<{
  price: number | null;
  source: ReturnType<typeof coingeckoSource>;
  attribution: string;
  missingReason?: string;
}> {
  try {
    const body = await client.getJson<SimpleListedPriceResponse>("/simple/price", {
      ids: coinId,
      vs_currencies: "usd",
    });
    const raw = body[coinId]?.usd;
    const price = typeof raw === "number" ? raw : raw != null ? Number(raw) : null;
    return {
      price: Number.isFinite(price) ? price : null,
      source: coingeckoSource("/simple/price", `${coinId}.usd`),
      attribution: "Price data by Coingecko",
      missingReason: price == null ? "listed_price_missing" : undefined,
    };
  } catch (e) {
    return {
      price: null,
      source: coingeckoSource("/simple/price", `${coinId}.usd`),
      attribution: "Price data by Coingecko",
      missingReason: e instanceof Error ? e.message : "fetch_failed",
    };
  }
}