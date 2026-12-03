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
      coingecko_coin_id?: string | null;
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
    pool_created_at?: string;
  };
}

export interface TokenPoolsResponse {
  data: {
    id: string;
    type: string;
    attributes?: {
      address?: string;
      reserve_in_usd?: string;
      volume_usd?: { h24?: string };
      pool_created_at?: string;
      base_token_price_usd?: string;
    };
  }[];
}

export interface PoolDataResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      address?: string;
      reserve_in_usd?: string;
      base_token_price_usd?: string;
      quote_token_price_usd?: string;
      base_token_balance?: string;
      base_token_liquidity_usd?: string;
      quote_token_balance?: string;
      quote_token_liquidity_usd?: string;
      pool_created_at?: string;
      volume_usd?: { h24?: string };
      launchpad_details?: {
        completed?: boolean;
        graduation_percentage?: number;
      };
    };
    relationships?: {
      base_token?: { data?: { id: string; type: string } };
      quote_token?: { data?: { id: string; type: string } };
    };
  };
  included?: PoolTokenIncluded[];
}

export interface PoolTokenIncluded {
  id: string;
  type: string;
  attributes?: {
    address?: string;
    symbol?: string;
    name?: string;
  };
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
      gt_score?: number;
      gt_verified?: boolean;
      is_honeypot?: boolean | string;
      holders?: {
        distribution_percentage?: { top_10?: string };
      };
    };
  };
}

export interface SearchPoolsResponse {
  data: {
    id: string;
    type: string;
    attributes?: { address?: string; name?: string };
    relationships?: Record<string, unknown>;
  }[];
  included?: SearchIncludedToken[];
}

export interface SearchIncludedToken {
  id: string;
  type: string;
  attributes?: {
    address?: string;
    symbol?: string;
    name?: string;
    coingecko_coin_id?: string | null;
  };
}

export interface SimpleListedPriceResponse {
  [coinId: string]: { usd?: number };
}