export interface DataSource {
  provider: "coingecko" | "compi_data_fixture" | "fixture";
  path: string;
  field: string;
}

export function coingeckoSource(path: string, field: string): DataSource {
  return { provider: "coingecko", path, field };
}