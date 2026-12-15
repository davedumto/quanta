// Fill-level maths for the 3D pot, kept free of three.js so pages can use
// it without loading the 3D code.

/** Clamps a balance/limit fraction to [0, 1]. Unknown or invalid stays null. */
export function clampFillFraction(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  return Math.min(1, Math.max(0, value));
}

/** Balance fraction of the monthly limit, or null when either value is unknown. */
export function fillFraction(balance: bigint | null, monthlyLimit: bigint | null): number | null {
  if (balance === null || monthlyLimit === null || monthlyLimit <= BigInt(0)) return null;
  return clampFillFraction(Number((balance * BigInt(10000)) / monthlyLimit) / 10000);
}
