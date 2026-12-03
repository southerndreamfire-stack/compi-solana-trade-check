/**
 * Recorded compare fixtures for offline mode only. Do not import from live compare or trade-check paths.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { SimpleListedPriceResponse } from "../coingecko/types.js";
import { coingeckoSource } from "../core/source.js";
import type { VenueId } from "../core/types.js";

const compiRoot = join(dirname(fileURLToPath(import.meta.url)), "../../tests/fixtures/compi_data");
const cgRoot = join(dirname(fileURLToPath(import.meta.url)), "../../tests/fixtures/coingecko");

export interface CompiDataTickerRow {
  venue: VenueId;
  symbol: string;
  coingeckoCoinId: string | null;
  markUsd: number | null;
  source: string;
  live: false;
}

export function loadCompiDataTickerFixture(venue: Exclude<VenueId, "solana">): CompiDataTickerRow {
  return JSON.parse(readFileSync(join(compiRoot, `${venue}_ticker.json`), "utf8")) as CompiDataTickerRow;
}

export function getListedPriceUsdFixture(coinId: string | null): {
  price: number | null;
  source: ReturnType<typeof coingeckoSource>;
  attribution: string;
} {
  if (!coinId) return { price: null, source: coingeckoSource("/simple/price", "ids"), attribution: "" };
  const listed = JSON.parse(
    readFileSync(join(cgRoot, "simple_listed_price.json"), "utf8"),
  ) as SimpleListedPriceResponse;
  const price = listed[coinId]?.usd ?? null;
  return {
    price: price ?? null,
    source: coingeckoSource("/simple/price", `${coinId}.usd`),
    attribution: "Price data by Coingecko",
  };
}