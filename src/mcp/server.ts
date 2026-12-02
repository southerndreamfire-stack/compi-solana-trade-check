#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { runPaperSubmit, runTradeCheck, runVenueCompare } from "../service/tradeCheckService.js";
import { PaperLedger } from "../ledger/paperLedger.js";

const server = new McpServer({
  name: "compi-solana-trade-check",
  version: "0.1.0",
});

const tradeSchema = z.object({
  tokenMint: z.string(),
  side: z.enum(["buy", "sell"]),
  sizeUsd: z.number().positive(),
  limitPriceUsd: z.number().positive().optional(),
  venue: z.string().default("solana"),
});

const limitsSchema = z
  .object({
    killSwitch: z.boolean().optional(),
    maxOrderSizeUsd: z.number().positive().optional(),
    maxPriceGapPct: z.number().positive().optional(),
    maxSlippageEstPct: z.number().positive().optional(),
    minLiquidityUsd: z.number().nonnegative().optional(),
  })
  .optional();

server.tool(
  "trade_check",
  "Run compi venue agnostic checkTrade for a Solana token (paper only). Slippage is an estimate.",
  {
    trade: tradeSchema,
    limits: limitsSchema,
  },
  async ({ trade, limits }) => {
    const result = await runTradeCheck(trade, limits ?? undefined);
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  },
);

server.tool(
  "paper_submit",
  "Record a paper fill on venue solana-paper after checks pass. Never sends a live order.",
  {
    trade: tradeSchema,
    limits: limitsSchema,
  },
  async ({ trade, limits }) => {
    const result = await runPaperSubmit(trade, limits ?? undefined);
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  },
);

server.tool(
  "paper_ledger",
  "Return local paper ledger state for venue solana-paper.",
  {},
  async () => {
    const ledger = new PaperLedger();
    return {
      content: [{ type: "text", text: JSON.stringify(ledger.getState(), null, 2) }],
    };
  },
);

server.tool(
  "venue_compare",
  "Compare Solana vs Hyperliquid, Aster, and Lighter using verified coingecko_coin_id matches only (other venues are fixture data, not live).",
  {
    tokenMint: z.string(),
    symbol: z.string(),
    coingeckoCoinId: z.string().nullable().optional(),
  },
  async ({ tokenMint, symbol, coingeckoCoinId }) => {
    const result = await runVenueCompare(tokenMint, symbol, coingeckoCoinId ?? null);
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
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