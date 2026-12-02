#!/usr/bin/env node
import { runPaperSubmit, runTradeCheck, runVenueCompare, resolveMode } from "./service/tradeCheckService.js";
import { PaperLedger } from "./ledger/paperLedger.js";

function usage(): void {
  console.log(`compi trade check CLI (paper only)

Usage:
  compi-trade-check check --mint <address> --side buy|sell --size-usd <n> [--limit-price <n>]
  compi-trade-check submit --mint <address> --side buy|sell --size-usd <n>
  compi-trade-check ledger
  compi-trade-check compare --mint <address> --symbol <sym> [--coin-id <id>]
  compi-trade-check mode

Environment:
  COINGECKO_PRO_API_KEY   live CoinGecko Pro (never commit)
  COMPI_TRADE_CHECK_MODE  fixture | live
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

  if (cmd === "ledger") {
    const ledger = new PaperLedger();
    console.log(JSON.stringify(ledger.getState(), null, 2));
    return;
  }

  const mint = args.mint;
  if ((cmd === "check" || cmd === "submit" || cmd === "compare") && !mint) {
    usage();
    process.exit(1);
  }

  if (cmd === "check") {
    const side = args.side === "sell" ? "sell" : "buy";
    const sizeUsd = Number(args["size-usd"]);
    const limitPriceUsd = args["limit-price"] ? Number(args["limit-price"]) : undefined;
    const result = await runTradeCheck({
      tokenMint: mint!,
      side,
      sizeUsd,
      limitPriceUsd,
      venue: "solana",
    });
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.outcome === "block" ? 2 : 0);
  }

  if (cmd === "submit") {
    const side = args.side === "sell" ? "sell" : "buy";
    const sizeUsd = Number(args["size-usd"]);
    const result = await runPaperSubmit(
      { tokenMint: mint!, side, sizeUsd, venue: "solana" },
      undefined,
      new PaperLedger(),
    );
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.ok ? 0 : 2);
  }

  if (cmd === "compare") {
    const symbol = args.symbol ?? "JUP";
    const coinId = args["coin-id"] ?? "jupiter-exchange-solana";
    const result = await runVenueCompare(mint!, symbol, coinId);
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