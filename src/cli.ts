#!/usr/bin/env node
import { compiSolanaCompare, compiSolanaTradeCheck, resolveMode } from "./service/tradeCheckService.js";

function usage(): void {
  console.log(`compi trade check CLI (paper only)

Usage:
  compi-trade-check check --mint <address> --side buy|sell --notional-usd <n> --quoted-price <n> [--no-book]
  compi-trade-check compare --mint <address> --symbol <sym> [--coin-id <id>]
  compi-trade-check mode

MCP tools: compi_trade_check, compi_solana_trade_check, compi_solana_compare
`);
}

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const val = argv[i + 1];
      if (val && !val.startsWith("--")) {
        out[key] = val;
        i++;
      } else {
        out[key] = "true";
      }
    }
  }
  return out;
}

async function main(): Promise<void> {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === "help" || cmd === "--help") {
    usage();
    return;
  }

  const args = parseArgs(rest);

  if (cmd === "mode") {
    console.log(JSON.stringify({ mode: resolveMode() }, null, 2));
    return;
  }

  const mint = args.mint;
  if ((cmd === "check" || cmd === "compare") && !mint) {
    usage();
    process.exit(1);
  }

  if (cmd === "check") {
    const side = args.side === "sell" ? "sell" : "buy";
    const notionalUsd = Number(args["notional-usd"]);
    const quotedPrice = Number(args["quoted-price"]);
    const bookPaperFill = args["no-book"] !== "true";
    const result = await compiSolanaTradeCheck({
      asset: { address: mint },
      side,
      notionalUsd,
      quotedPrice,
      bookPaperFill,
    });
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.outcome === "block" ? 2 : 0);
  }

  if (cmd === "compare") {
    const symbol = args.symbol ?? "JUP";
    const coinId = args["coin-id"] ?? "jupiter-exchange-solana";
    const result = await compiSolanaCompare({
      tokenAddress: mint!,
      symbol,
      coingeckoCoinId: coinId,
    });
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  usage();
  process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});