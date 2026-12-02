import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../tests/fixtures/coingecko");

export function loadJsonFixtureTokenInfo(address: string): { coingecko_coin_id: string | null } | null {
  try {
    const data = JSON.parse(readFileSync(join(root, "token_info_safe.json"), "utf8")) as {
      data: { attributes: { address: string; coingecko_coin_id?: string | null } };
    };
    if (data.data.attributes.address === address) {
      return { coingecko_coin_id: data.data.attributes.coingecko_coin_id ?? null };
    }
  } catch {
    return null;
  }
  return null;
}