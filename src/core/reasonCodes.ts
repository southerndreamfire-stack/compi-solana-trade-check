/** compi check reason codes (exact strings per hackathon spec). */
export const REASON = {
  CHECK_PRICE_GAP: "CHECK_PRICE_GAP",
  CHECK_SLIPPAGE_EST: "CHECK_SLIPPAGE_EST",
  CHECK_THIN_LIQUIDITY: "CHECK_THIN_LIQUIDITY",
  CHECK_TOKEN_AUTHORITY: "CHECK_TOKEN_AUTHORITY",
  CHECK_TOKEN_AUTHORITY_UNKNOWN: "CHECK_TOKEN_AUTHORITY_UNKNOWN",
  RULE_KILL_SWITCH: "RULE_KILL_SWITCH",
  RULE_MAX_ORDER_SIZE: "RULE_MAX_ORDER_SIZE",
} as const;

export type ReasonCode = (typeof REASON)[keyof typeof REASON];

export type CheckSeverity = "block" | "warn" | "pass";

export interface CheckItem {
  code: ReasonCode;
  severity: CheckSeverity;
  message: string;
  payload?: Record<string, unknown>;
}