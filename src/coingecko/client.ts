const PRO_BASE = "https://pro-api.coingecko.com/api/v3";

export interface CoinGeckoClientOptions {
  apiKey?: string;
  fetchImpl?: typeof fetch;
}

export class CoinGeckoClient {
  private readonly apiKey?: string;
  private readonly fetchImpl: typeof fetch;

  constructor(opts: CoinGeckoClientOptions = {}) {
    this.apiKey = opts.apiKey ?? process.env.COINGECKO_PRO_API_KEY;
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  hasApiKey(): boolean {
    return Boolean(this.apiKey && this.apiKey.length > 0);
  }

  async getJson<T>(path: string, query?: Record<string, string | boolean | undefined>): Promise<T> {
    if (!this.hasApiKey()) {
      throw new CoinGeckoConfigError("COINGECKO_PRO_API_KEY is not set");
    }
    const url = new URL(`${PRO_BASE}${path}`);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined) url.searchParams.set(k, String(v));
      }
    }
    const res = await this.fetchImpl(url.toString(), {
      headers: {
        accept: "application/json",
        "x-cg-pro-api-key": this.apiKey!,
      },
    });
    if (!res.ok) {
      const text = await res.text();
      throw new CoinGeckoHttpError(res.status, text);
    }
    return (await res.json()) as T;
  }
}

export class CoinGeckoConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CoinGeckoConfigError";
  }
}

export class CoinGeckoHttpError extends Error {
  readonly status: number;
  constructor(status: number, body: string) {
    super(`CoinGecko HTTP ${status}: ${body.slice(0, 200)}`);
    this.name = "CoinGeckoHttpError";
    this.status = status;
  }
}