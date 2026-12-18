/**
 * Tiny read-only adapter for the recorded QuantaVault under-cap cases.
 * Deliberately does not implement cryptography, query RPC, or build transactions.
 */
export type StageId = "grace" | "cutover" | "recover";
export type Mode = "grace" | "strict";
export type Signature = "ed25519" | "ml-dsa-65";
export type Receipt = Readonly<{
  caseId: StageId;
  signature: Signature;
  expectation: "accepted" | "rejected";
  step: string;
  hash: string;
  title: string;
}>;

export type Scenario = Readonly<{
  id: StageId;
  order: string;
  nav: string;
  runLabel: string;
  label: string;
  title: string;
  description: string;
  mode: Mode;
  amountStroops: number;
  preset: Signature;
  receipt: Receipt;
}>;

export type ReplayResult = Readonly<{
  allowed: boolean;
  reasoning: string;
  receipt: Receipt | null;
}>;

export const DEMO_PAYOUT_CAP = 100_000_000;
export const TESTNET_RUN_DATE = "2026-12-14";
export const EVIDENCE_SOURCE_REVISION = "99d1c1ccc5ea80a72a5838f4a804dbd0be54d732";
export const EVIDENCE_SOURCE_URL = "https://github.com/davedumto/quanta/blob/" + EVIDENCE_SOURCE_REVISION + "/EVIDENCE.md";
export const PASSPORT_TX = "3c199b780cbba9da8469d6afe50461ec968c16922658d6370b8faa63ef436d57";
const EXPLORER = "https://stellar.expert/explorer/testnet/tx/";
export const SIGNATURE_LABEL = { ed25519: "Ed25519", "ml-dsa-65": "ML-DSA-65" } as const;

export const scenarios: readonly Scenario[] = Object.freeze(([
  {
    id: "grace", order: "01", nav: "Set the baseline", runLabel: "Replay baseline", label: "BASELINE · BEFORE CUTOFF",
    title: "Pay with the old key.",
    description: "In Grace mode, a classical operations key can approve this under-cap treasury payment.",
    mode: "grace", amountStroops: 10_000_000, preset: "ed25519",
    receipt: {
      caseId: "grace", signature: "ed25519", expectation: "accepted", step: "4",
      hash: "f53f8865776be8d07f4e2d405a20b3b83d6ab3592082bcbf9bc1aaf668ad6b20",
      title: "Classical key accepted before the deadline",
    },
  },
  {
    id: "cutover", order: "02", nav: "Cross the deadline", runLabel: "Replay after deadline", label: "CUTOVER · AFTER DEADLINE",
    title: "Retry with the old key.",
    description: "Switch the clock to Strict mode. Try a new 1 XLM payment with the same classical key type.",
    mode: "strict", amountStroops: 10_000_000, preset: "ed25519",
    receipt: {
      caseId: "cutover", signature: "ed25519", expectation: "rejected", step: "9",
      hash: "506a03614433ef9eacebe566bf4f4ef776187457310452bf180d303f5c994a91",
      title: "Classical key rejected after the deadline",
    },
  },
  {
    id: "recover", order: "03", nav: "Use the new key", runLabel: "Replay Strict payment", label: "RESTORE OPERATIONS · STRICT MODE",
    title: "Pay with the new key.",
    description: "Keep Strict mode active. Switch to ML-DSA-65 and replay the recorded 0.50 XLM payment.",
    mode: "strict", amountStroops: 5_000_000, preset: "ml-dsa-65",
    receipt: {
      caseId: "recover", signature: "ml-dsa-65", expectation: "accepted", step: "10",
      hash: "32962911c48d0d434d496334fd33a22161b1680e0a25bb91d8b4c941a08cc584",
      title: "Post-quantum key accepted in Strict mode",
    },
  },
] satisfies Scenario[]).map((item) => Object.freeze({ ...item, receipt: Object.freeze(item.receipt) })));

export const defaultScenario = scenarios[0];

export function findScenario(id: StageId): Scenario {
  const scenario = scenarios.find((item) => item.id === id);
  if (!scenario) throw new RangeError("Unknown rehearsal case.");
  return scenario;
}

export function evaluate(id: StageId, signature: Signature): ReplayResult {
  const scenario = findScenario(id);
  if (signature !== "ed25519" && signature !== "ml-dsa-65") throw new RangeError("Unsupported signature type.");
  if (scenario.amountStroops > DEMO_PAYOUT_CAP) throw new RangeError("Not an under-cap case.");
  const grace = scenario.mode === "grace";
  const expected: Signature = grace ? "ed25519" : "ml-dsa-65";
  const allowed = signature === expected;
  const expectedOutcome = allowed ? "accepted" : "rejected";
  const receipt = scenario.receipt.signature === signature && scenario.receipt.expectation === expectedOutcome
    ? scenario.receipt
    : null;
  return Object.freeze({
    allowed,
    reasoning: grace
      ? "Grace requires Ed25519 for this under-cap payment."
      : "Strict requires a valid signature from an active, non-stale ML-DSA key for this under-cap payment.",
    receipt,
  });
}

export function formatXlm(stroops: number): string {
  return new Intl.NumberFormat("en", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(stroops / 10_000_000);
}

export function receiptHref(hash: string): string {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw new RangeError("Invalid recorded receipt hash.");
  return EXPLORER + hash;
}

export function shortHash(hash: string): string {
  return hash.slice(0, 8) + "…" + hash.slice(-6);
}
