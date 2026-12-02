import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { VenueId, VenueMarketRow, VenueQuoteProvider } from "./types.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../tests/fixtures/venues");

function loadVenue(venue: VenueId): VenueMarketRow[] {
  return JSON.parse(readFileSync(join(root, `${venue}.json`), "utf8")) as VenueMarketRow[];
}

export function createFixtureVenueProvider(venue: Exclude<VenueId, "solana">): VenueQuoteProvider {
  const rows = loadVenue(venue);
  return {
    venue,
    live: false,
    async getMarketByCoinId(coingeckoCoinId: string): Promise<VenueMarketRow | null> {
      const match = rows.find((r) => r.coingeckoCoinId === coingeckoCoinId);
      return match ?? null;
    },
  };
}