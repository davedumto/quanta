// After a payment is confirmed on-chain, the pot balance read can still
// lag a ledger or two. Poll a few times until the read matches the value
// expected from the confirmed transaction, so the page never presents a
// stale figure as final.

export type PollBalanceOptions = {
  /** Total reads to try. Default 3. */
  attempts?: number;
  /** Delay between reads, in milliseconds. Default 1500. */
  delayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  /** Called with each successful read, so the UI can show progress. */
  onRead?: (value: bigint) => void;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Reads a balance until it matches `expected` (or once, when `expected` is
 * null). Returns the last successful read. Throws only when every attempt
 * fails to read at all.
 */
export async function pollBalanceValue(
  read: () => Promise<bigint>,
  expected: bigint | null,
  options: PollBalanceOptions = {},
): Promise<bigint> {
  const attempts = Math.max(1, options.attempts ?? 3);
  const delayMs = options.delayMs ?? 1500;
  const sleep = options.sleep ?? defaultSleep;

  let lastValue: bigint | null = null;
  let lastError: unknown = null;
  for (let i = 0; i < attempts; i++) {
    try {
      const value = await read();
      lastValue = value;
      options.onRead?.(value);
      if (expected === null || value === expected) return value;
    } catch (e) {
      lastError = e;
    }
    if (i < attempts - 1) await sleep(delayMs);
  }
  if (lastValue !== null) return lastValue;
  throw lastError instanceof Error ? lastError : new Error("Balance could not be read.");
}
