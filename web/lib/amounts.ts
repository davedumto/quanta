// Token amounts are always integer base units. Both testnet assets used by the
// app have 7 decimals, so one displayed unit is 10,000,000 base units.

export type TokenSymbol = "XLM" | "USDC";

export const TOKEN_DECIMALS = 7;

/** One school-fee payment: 15 units of either testnet token (7 decimals). The single source for this figure. */
export const SCHOOL_FEES_UNITS = BigInt(150000000);

/**
 * Formats integer base units as a decimal string using the token's decimals.
 * No floating point is used, so large values stay exact.
 */
export function formatUnits(units: bigint, decimals: number = TOKEN_DECIMALS): string {
  if (!Number.isInteger(decimals) || decimals < 0) {
    throw new Error(`decimals must be a non-negative integer, got ${decimals}`);
  }
  const negative = units < BigInt(0);
  const abs = negative ? -units : units;
  const base = BigInt(10) ** BigInt(decimals);
  const whole = abs / base;
  const fraction = abs % base;
  const fractionDigits = fraction.toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole.toString()}${fractionDigits ? `.${fractionDigits}` : ""}`;
}

/** Formats base units with the token symbol, e.g. "15.5 USDC". */
export function formatAmount(units: bigint, token: TokenSymbol | null): string {
  return `${formatUnits(units)} ${token ?? "token units"}`;
}

/** Name of the smallest unit, used next to the raw integer value. */
export function baseUnitLabel(_token: TokenSymbol | null): string {
  return "base units";
}

/**
 * Parses a plain decimal amount typed by the user (e.g. "15" or "15.5") into
 * integer base units. Rejects anything that is not a non-negative decimal
 * with at most `decimals` fractional digits.
 */
export function parseUnits(value: string, decimals: number = TOKEN_DECIMALS): bigint {
  const clean = value.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(clean)) {
    throw new Error("Enter an amount using numbers only, like 15 or 15.5.");
  }
  const [whole, fraction = ""] = clean.split(".");
  if (fraction.length > decimals) {
    throw new Error(`Use at most ${decimals} decimal places.`);
  }
  const base = BigInt(10) ** BigInt(decimals);
  return BigInt(whole) * base + BigInt(fraction.padEnd(decimals, "0") || "0");
}
