import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const PAPER_VENUE = "solana-paper";

export interface PaperFill {
  id: string;
  venue: typeof PAPER_VENUE;
  tokenMint: string;
  side: "buy" | "sell";
  sizeUsd: number;
  referencePriceUsd: number | null;
  createdAt: string;
}

export interface PaperLedgerState {
  venue: typeof PAPER_VENUE;
  fills: PaperFill[];
}

function defaultPath(): string {
  return join(homedir(), ".compi-solana-trade-check", "paper-ledger.json");
}

export class PaperLedger {
  private readonly path: string;
  private state: PaperLedgerState;

  constructor(path?: string) {
    this.path = path ?? defaultPath();
    this.state = { venue: PAPER_VENUE, fills: [] };
    this.load();
  }

  private load(): void {
    if (!existsSync(this.path)) return;
    try {
      this.state = JSON.parse(readFileSync(this.path, "utf8")) as PaperLedgerState;
    } catch {
      this.state = { venue: PAPER_VENUE, fills: [] };
    }
  }

  private persist(): void {
    const dir = join(this.path, "..");
    mkdirSync(dir, { recursive: true });
    writeFileSync(this.path, JSON.stringify(this.state, null, 2));
  }

  getState(): PaperLedgerState {
    return { ...this.state, fills: [...this.state.fills] };
  }

  recordFill(input: Omit<PaperFill, "id" | "venue" | "createdAt">): PaperFill {
    const fill: PaperFill = {
      id: randomUUID(),
      venue: PAPER_VENUE,
      createdAt: new Date().toISOString(),
      ...input,
    };
    this.state.fills.push(fill);
    this.persist();
    return fill;
  }
}