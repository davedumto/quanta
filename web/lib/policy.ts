/**
 * Local mirror of QuantaVault `spend()` authorization rules
 * (contracts/quanta-vault/src/lib.rs). Pure and deterministic: it performs no
 * cryptography, reads no chain state and builds no transaction. It answers
 * "which signatures would this policy demand, and where would it trap?".
 */

export const STROOPS_PER_XLM = 10_000_000;
/** Demo vault caps from scripts/demo.mjs (initialize). */
export const PER_TX_CAP = 100_000_000; // 10 XLM
export const PER_PERIOD_CAP = 300_000_000; // 30 XLM
export const PERIOD_HOURS = 24;
export const KEY_TTL_DAYS = 30;
export const PAYLOAD_BYTES = 139;

export type PqScheme = "ml-dsa-44" | "ml-dsa-65" | "ml-dsa-87";
export type TrapCode = "CapExceeded" | "Unauthorized" | "StaleKey";
export type CheckStatus = "ok" | "fail" | "skip";

export type SpendInput = Readonly<{
  strict: boolean;
  amountStroops: number;
  spentStroops: number;
  opsEd: boolean;
  ownerEd: boolean;
  pq: PqScheme | null;
  pqStale: boolean;
}>;

export type Check = Readonly<{
  id: "payload" | "vault" | "expiry" | "nonce" | "ceiling" | "tier" | "mode" | "auth";
  label: string;
  detail: string;
  status: CheckStatus;
}>;

export type RecordedPath = Readonly<{
  step: string;
  tx: string | null;
  note: string;
}>;

export type SpendResult = Readonly<{
  ok: boolean;
  trap: TrapCode | null;
  overCap: boolean;
  required: string;
  checks: readonly Check[];
  recorded: RecordedPath | null;
}>;

export const PQ_LABEL: Record<PqScheme, string> = {
  "ml-dsa-44": "ML-DSA-44",
  "ml-dsa-65": "ML-DSA-65",
  "ml-dsa-87": "ML-DSA-87",
};

export function requiredSignatures(strict: boolean, overCap: boolean): string {
  if (overCap) return "Owner Ed25519 + ML-DSA";
  return strict ? "ML-DSA (any active slot)" : "Ops Ed25519";
}

function xlm(stroops: number): string {
  return (stroops / STROOPS_PER_XLM).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function simulateSpend(input: SpendInput): SpendResult {
  const { strict, amountStroops, spentStroops, opsEd, ownerEd, pq, pqStale } = input;
  if (!Number.isFinite(amountStroops) || amountStroops <= 0) throw new RangeError("Amount must be positive.");
  if (!Number.isFinite(spentStroops) || spentStroops < 0) throw new RangeError("Spent amount cannot be negative.");

  const overCap = amountStroops > PER_TX_CAP;
  const checks: Check[] = [
    { id: "payload", label: "Payload", detail: `${PAYLOAD_BYTES}-byte canonical layout`, status: "ok" },
    { id: "vault", label: "Vault binding", detail: "payload[0..33] = this contract", status: "ok" },
    { id: "expiry", label: "Expiry", detail: "before its signed expiry", status: "ok" },
    { id: "nonce", label: "Nonce", detail: "unused, replay-safe", status: "ok" },
  ];

  let trap: TrapCode | null = null;
  const after = spentStroops + amountStroops;
  if (after > PER_PERIOD_CAP) {
    trap = "CapExceeded";
    checks.push({ id: "ceiling", label: "Period ceiling", detail: `${xlm(after)} > ${xlm(PER_PERIOD_CAP)} XLM / ${PERIOD_HOURS}h`, status: "fail" });
  } else {
    checks.push({ id: "ceiling", label: "Period ceiling", detail: `${xlm(after)} of ${xlm(PER_PERIOD_CAP)} XLM / ${PERIOD_HOURS}h`, status: "ok" });
  }

  const skip = trap !== null;
  checks.push({
    id: "tier", label: "Tier", status: skip ? "skip" : "ok",
    detail: overCap ? `OverCap: above ${xlm(PER_TX_CAP)} XLM per tx` : `UnderCap: within ${xlm(PER_TX_CAP)} XLM per tx`,
  });
  checks.push({
    id: "mode", label: "Mode", status: skip ? "skip" : "ok",
    detail: strict ? "Strict: deadline has passed" : "Grace: before the armed deadline",
  });

  if (!skip) {
    if (overCap) {
      if (!ownerEd || !pq) trap = "Unauthorized";
      else if (pqStale) trap = "StaleKey";
    } else if (strict) {
      if (!pq) trap = "Unauthorized";
      else if (pqStale) trap = "StaleKey";
    } else if (!opsEd) {
      trap = "Unauthorized";
    }
  }

  const required = requiredSignatures(strict, overCap);
  checks.push({
    id: "auth", label: "Signatures",
    status: skip ? "skip" : trap ? "fail" : "ok",
    detail: skip ? "not reached" : trap === "StaleKey"
      ? `ML-DSA slot older than ${KEY_TTL_DAYS} days`
      : trap ? `needs ${required}` : `${required} verified`,
  });

  const result = { ok: trap === null, trap, overCap, required };
  return Object.freeze({ ...result, checks: Object.freeze(checks.map((c) => Object.freeze(c))), recorded: matchRecorded(input, result) });
}

/** Map a simulated path to the matching row of the recorded Testnet run (EVIDENCE.md). */
function matchRecorded(input: SpendInput, r: { ok: boolean; trap: TrapCode | null; overCap: boolean }): RecordedPath | null {
  if (r.trap === "CapExceeded") return { step: "6b", tx: null, note: "Period ceiling trapped in simulation before submit" };
  if (r.trap === "StaleKey") return null;
  if (!input.strict && !r.overCap && r.ok && !input.pq) {
    return { step: "4", tx: "a95fb831fcbdaa659fc5a885fbfe41f8401e6fa1492ce19d54fba2d2ea6908a2", note: "1.00 XLM, Grace, Ed25519" };
  }
  if (!input.strict && r.overCap && r.trap === "Unauthorized" && !input.pq) {
    return { step: "5", tx: null, note: "15.00 XLM OverCap without ML-DSA, trapped in simulation" };
  }
  if (!input.strict && r.overCap && r.ok && input.pq === "ml-dsa-65") {
    return { step: "6", tx: "3edcdb391eb1db8c731cd33fcd3794e2334263c50b8274ede18444e2e7e889cf", note: "15.00 XLM, owner Ed25519 + ML-DSA-65" };
  }
  if (input.strict && !r.overCap && r.trap === "Unauthorized" && input.opsEd) {
    return { step: "9", tx: "5b0c6ab728950052aa6bac85f4ce23f5d1759d589051de4f34c1155518308793", note: "1.00 XLM, Ed25519 alone, failed on-chain" };
  }
  if (input.strict && !r.overCap && r.ok) {
    if (input.pq === "ml-dsa-44") return { step: "7d", tx: "ca5e1903bf567d1dbd93f3e7e453b63ff2ad6e6613ff218410c370536ccc6f84", note: "1.00 XLM, ML-DSA-44 slot 2" };
    if (input.pq === "ml-dsa-65") return { step: "10", tx: "4112e466a078cacce99ac8fce6084bd9c6065f7bd4c1a43fd019a03fcb2d4bf1", note: "0.50 XLM, ML-DSA-65 slot 1" };
    if (input.pq === "ml-dsa-87") return { step: "7e", tx: "d36812ea0457a5e5a04f6cf91869a49af2487f9138b999398d032f50cdcc51f5", note: "1.00 XLM, ML-DSA-87 slot 3" };
  }
  return null;
}
