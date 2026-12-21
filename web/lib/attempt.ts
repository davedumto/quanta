/** The vault section's sentence, mapped onto the contract rules in lib/policy.ts. */
import { STROOPS_PER_XLM, simulateSpend } from "./policy.ts";
import type { RecordedPath } from "./policy.ts";

export type Keys = "ed" | "pq" | "both";
export type Attempt = Readonly<{ strict: boolean; amount: 1 | 15 | 40; keys: Keys }>;
export type Verdict = Readonly<{ ok: boolean; why: string; recorded: RecordedPath | null }>;

export function attempt({ strict, amount, keys }: Attempt): Verdict {
  const ed = keys !== "pq", pq = keys !== "ed";
  const over = amount > 10;
  // The contract uses the ops Ed25519 key up to the cap and the owner's above it.
  const r = simulateSpend({
    strict, amountStroops: amount * STROOPS_PER_XLM, spentStroops: 0,
    opsEd: ed && !over, ownerEd: ed && over, pq: pq ? "ml-dsa-65" : null, pqStale: false,
  });
  // A small payment carrying both keys was never part of the recorded run.
  const recorded = !over && keys === "both" ? null : r.recorded;

  let why: string;
  if (r.trap === "CapExceeded") why = "That’s over the 30 XLM daily ceiling. No signature can change it.";
  else if (over) why = r.ok ? "Above 10 XLM it takes both keys, on either side of the deadline." : "Above 10 XLM the vault wants both keys.";
  else if (r.ok) why = strict ? "After the deadline, ML-DSA is the key that counts." : "Today’s key still makes small payments, until the deadline.";
  else why = strict ? "The deadline has passed. Ed25519 can’t open this vault any more." : "Before the deadline, small payments still need the Ed25519 key.";
  return Object.freeze({ ok: r.ok, why, recorded });
}
