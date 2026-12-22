import { SCHOOL_FEES_UNITS } from "./amounts";
import type { BalanceState } from "./useBalances";

/** The one-line "what should I do next" hint on a pot card. */
export function nextStepText(balance: BalanceState): string {
  if (balance.status === "loading") return "Checking the balance…";
  if (balance.status === "error") return "Could not check the balance.";
  if (balance.value <= BigInt(0)) return "Add money to get started.";
  if (balance.value < SCHOOL_FEES_UNITS) return "Add money before the next school-fee payment.";
  return "Ready to pay school fees.";
}
