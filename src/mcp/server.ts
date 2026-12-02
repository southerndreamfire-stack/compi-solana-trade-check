#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { compiSolanaCompare, compiSolanaTradeCheck, compiTradeCheck } from "../service/tradeCheckService.js";

const server = new McpServer({
  name: "compi-solana-trade-check",
  version: "0.2.0",
});

const assetSchema = z.object({
  address: z.string().optional(),
  symbol: z.string().optional(),
  marketId: z.string().optional(),
});

const limitsSchema = z
  .object({
    killSwitch: z.boolean().optional(),
    maxOrderUsd: z.number().positive().optional(),
    maxPriceGapBps: z.number().positive().optional(),
    maxSlippageBps: z.number().positive().optional(),
    minLiquidityUsd: z.number().nonnegative().optional(),
  })
  .optional();

const checkParams = {
  venue: z.enum(["solana", "hyperliquid", "aster", "lighter"]),
  asset: assetSchema,
  side: z.enum(["buy", "sell"]),
  notionalUsd: z.number().positive(),
  quotedPrice: z.number().positive(),
  poolAddress: z.string().optional(),
  limits: limitsSchema,
  bookPaperFill: z.boolean().optional(),
};

const solanaCheckParams = {
  asset: assetSchema,
  side: z.enum(["buy", "sell"]),
  notionalUsd: z.number().positive(),
  quotedPrice: z.number().positive(),
  poolAddress: z.string().optional(),
  limits: limitsSchema,
  bookPaperFill: z.boolean().optional(),
};

async function runCheck(args: z.infer<z.ZodObject<typeof checkParams>>) {
  const result = await compiTradeCheck({
    venue: args.venue,
    asset: args.asset,
    side: args.side,
    notionalUsd: args.notionalUsd,
    quotedPrice: args.quotedPrice,
    poolAddress: args.poolAddress,
    limits: args.limits,
    bookPaperFill: args.bookPaperFill ?? true,
  });
  return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
}

server.tool(
  "compi_trade_check",
  "Venue agnostic pre-trade check. For 15 Dec live path use venue=solana. Slippage is an estimate. May book solana-paper when allowed.",
  checkParams,
  async (args) => runCheck(args),
);

server.tool(
  "compi_solana_trade_check",
  "Alias for compi_trade_check with venue=solana.",
  solanaCheckParams,
  async (args) => {
    const result = await compiSolanaTradeCheck({
      asset: args.asset,
      side: args.side,
      notionalUsd: args.notionalUsd,
      quotedPrice: args.quotedPrice,
      poolAddress: args.poolAddress,
      limits: args.limits,
      bookPaperFill: args.bookPaperFill ?? true,
    });
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  },
);

server.tool(
  "compi_solana_compare",
  "Compare card: Solana CoinGecko row plus compi_data fixture rows where coingecko_coin_id matches. Not a live HL/Aster/Lighter check.",
  {
    tokenAddress: z.string(),
    symbol: z.string(),
    coingeckoCoinId: z.string().nullable().optional(),
    listedOnchainDivergenceBps: z.number().positive().optional(),
  },
  async (args) => {
    const result = await compiSolanaCompare({
      tokenAddress: args.tokenAddress,
      symbol: args.symbol,
      coingeckoCoinId: args.coingeckoCoinId ?? null,
      listedOnchainDivergenceBps: args.listedOnchainDivergenceBps,
    });
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});