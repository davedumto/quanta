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
export const TESTNET_RUN_DATE = "2026-12-16";
export const EVIDENCE_SOURCE_REVISION = "99d1c1ccc5ea80a72a5838f4a804dbd0be54d732";
export const EVIDENCE_REVISION = "128b2d42b65a41118a10ef1a7bf8514859e432b3";
export const EVIDENCE_SOURCE_URL = "https://github.com/davedumto/quanta/blob/" + EVIDENCE_REVISION + "/EVIDENCE.md";
export const PASSPORT_TX = "f14403e639ba0beb51f68a14c27c53917ce3d8304dcb77fd21cb92c0be4e5ad8";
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
      hash: "a95fb831fcbdaa659fc5a885fbfe41f8401e6fa1492ce19d54fba2d2ea6908a2",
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
      hash: "5b0c6ab728950052aa6bac85f4ce23f5d1759d589051de4f34c1155518308793",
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
      hash: "4112e466a078cacce99ac8fce6084bd9c6065f7bd4c1a43fd019a03fcb2d4bf1",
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
