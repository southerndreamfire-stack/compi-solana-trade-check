/** JSON shapes aligned with CoinGecko Pro onchain docs (field names unchanged). */

export interface OnchainSimplePriceResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      token_prices: Record<string, string>;
      market_cap_usd?: Record<string, string>;
      h24_volume_usd?: Record<string, string>;
      h24_price_change_percentage?: Record<string, string>;
      total_reserve_in_usd?: Record<string, string>;
      last_trade_timestamp?: Record<string, string>;
    };
  };
}

export interface TokenDataResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      address: string;
      name?: string;
      symbol?: string;
      price_usd?: string;
      total_reserve_in_usd?: string;
      volume_usd?: { h24?: string };
    };
    relationships?: {
      top_pools?: { data?: { id: string; type: string }[] };
    };
  };
  included?: PoolIncludedItem[];
}

export interface PoolIncludedItem {
  id: string;
  type: string;
  attributes?: {
    address?: string;
    reserve_in_usd?: string;
    base_token_price_usd?: string;
    quote_token_price_usd?: string;
    volume_usd?: { h24?: string };
  };
}

export interface TokenPoolsResponse {
  data: {
    id: string;
    type: string;
    attributes?: {
      address?: string;
      reserve_in_usd?: string;
    };
  }[];
}

export interface TokenInfoResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      address: string;
      name?: string;
      symbol?: string;
      coingecko_coin_id?: string | null;
      mint_authority?: string | null;
      freeze_authority?: string | null;
    };
  };
}