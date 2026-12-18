/** Rows of the recorded Testnet run in the repository's EVIDENCE.md (14 Dec 2026). */

export type EvidenceKind = "pass" | "trap";
export type EvidenceGroup = "Deploy" | "Governance" | "Spending" | "PQ keys" | "Cutover" | "Rotation" | "Passport";

export type EvidenceRow = Readonly<{
  step: string;
  group: EvidenceGroup;
  claim: string;
  outcome: string;
  kind: EvidenceKind;
  tx: string | null;
}>;

export const VAULT_CONTRACT = "CC4HKELOZ6FZXJKFKBYCF5NF7XZ74DIAGG2KXTFKSHDY5STKHUIEY5GX";
export const WASM_HASH = "99467d0d0c6cb348c8cba4c0d53155692b868badd9912d4288bf31cf1fcaa9bb";
export const WASM_BYTES = 13_078;
export const RUN_DATE = "2026-12-14";
export const REPO_URL = "https://github.com/davedumto/quanta";
export const EXPLORER_TX = "https://stellar.expert/explorer/testnet/tx/";
export const EXPLORER_CONTRACT = "https://stellar.expert/explorer/testnet/contract/";

export function txHref(hash: string): string {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw new RangeError("Invalid transaction hash.");
  return EXPLORER_TX + hash;
}

export function short(hash: string, head = 6, tail = 4): string {
  return hash.length <= head + tail + 1 ? hash : hash.slice(0, head) + "…" + hash.slice(-tail);
}

export const evidence: readonly EvidenceRow[] = Object.freeze([
  { step: "3a", group: "Deploy", claim: "Deploy vault WASM", outcome: "Contract live", kind: "pass", tx: "f85ba1eebe8726d7ae57709e917b8a6e1df91fcb3ba4e8d4b34784876ae4fea8" },
  { step: "3b", group: "Deploy", claim: "Initialize vault", outcome: "PASS", kind: "pass", tx: "00474517b86fbbfeef0cd03197a392ecfa1c969393c7211e69e06f4d3b9a35c9" },
  { step: "3c", group: "Deploy", claim: "Fund vault with 50 XLM", outcome: "PASS", kind: "pass", tx: "134c43fe6956b1812d46bf78e6d09f497cd37a9bee1b82003fc34242f72f0ae8" },
  { step: "1", group: "Spending", claim: "Ops key alone on an OverCap spend", outcome: "Unauthorized", kind: "trap", tx: null },
  { step: "1b", group: "Governance", claim: "Trap vault: separate owner and guardian", outcome: "PASS", kind: "pass", tx: "26771f891918bf416b3d415b3cb1bc7b028882b77d2b5fa5800658dac46eb48d" },
  { step: "1b+", group: "Governance", claim: "set_caps with owner + guardian", outcome: "Two-person rule met", kind: "pass", tx: "8bad05b7b6cba7b27fb58ff85766545ab917fceaf1cd76d9c9f372f88910e852" },
  { step: "1b−", group: "Governance", claim: "set_caps with owner only", outcome: "Failed on-chain", kind: "trap", tx: "7446ade49da5ea3a9fe2c3c19132eb1bb46781720cd78af5ea0eee5d81dad6cf" },
  { step: "2a", group: "Rotation", claim: "Hostile initiate_rotation", outcome: "Started", kind: "pass", tx: "bcd738282d24cd52240415fbd35ca3eb1d8fd31a31e16940a784313ff5576997" },
  { step: "2b", group: "Rotation", claim: "Guardian cancel_rotation", outcome: "Rotation cancelled", kind: "pass", tx: "da9477cb61cb45cbfacd92a32c6b47eda8d5aabd829280adb564246e162408cc" },
  { step: "4", group: "Spending", claim: "UnderCap Grace spend, Ed25519", outcome: "PASS", kind: "pass", tx: "f53f8865776be8d07f4e2d405a20b3b83d6ab3592082bcbf9bc1aaf668ad6b20" },
  { step: "5", group: "Spending", claim: "OverCap without ML-DSA signature", outcome: "Unauthorized", kind: "trap", tx: null },
  { step: "6", group: "Spending", claim: "OverCap, owner Ed25519 + ML-DSA-65", outcome: "PASS", kind: "pass", tx: "b145cb7fac69f3fd5d4b84c99221d43c20807b76630a9172c9a08b518c24f915" },
  { step: "6b", group: "Spending", claim: "OverCap breaking the period ceiling", outcome: "CapExceeded", kind: "trap", tx: null },
  { step: "7a", group: "PQ keys", claim: "Add ML-DSA-44 slot (1,312 B key)", outcome: "Slot 2", kind: "pass", tx: "9912046d8c4c04d444429baf44b435afe3cbd967f3c9d9fb9af3bec6b13ca374" },
  { step: "7b", group: "PQ keys", claim: "Add ML-DSA-87 slot (2,592 B key)", outcome: "Slot 3", kind: "pass", tx: "1c708c93257a81cc33dbdf4e210a8bbb6f17ff500b341c94bdc0ea2c943349c0" },
  { step: "7c", group: "Cutover", claim: "arm_deadline", outcome: "Deadline armed", kind: "pass", tx: "085b1cc0e916685cd4ba11939561998564aae468696392b5e6827cc7d348a0e2" },
  { step: "7d", group: "Cutover", claim: "Strict spend with ML-DSA-44", outcome: "PASS", kind: "pass", tx: "4b94fa3be17851e218b0daa8ddb67e558a7251ba0136bf1a424a8aa810ce01c3" },
  { step: "7e", group: "Cutover", claim: "Strict spend with ML-DSA-87", outcome: "PASS", kind: "pass", tx: "14fd61e7a8b95039efdcb8684819bb907ae412003f301d9260981f859143bc13" },
  { step: "9", group: "Cutover", claim: "Ed25519 alone after the deadline", outcome: "Failed on-chain", kind: "trap", tx: "506a03614433ef9eacebe566bf4f4ef776187457310452bf180d303f5c994a91" },
  { step: "10", group: "Cutover", claim: "Strict spend with ML-DSA-65", outcome: "PASS", kind: "pass", tx: "32962911c48d0d434d496334fd33a22161b1680e0a25bb91d8b4c941a08cc584" },
  { step: "11a", group: "Rotation", claim: "Add second ML-DSA-65 slot", outcome: "Slot 4", kind: "pass", tx: "20958da80b7e09b263af169f00055e5f7826936e24666c92a4983ae45f436a8f" },
  { step: "11b", group: "Rotation", claim: "initiate_rotation", outcome: "Timelock started", kind: "pass", tx: "af4fb01d4a409976d17478762e43e66af69a23a508186e020d9ff132f576c0df" },
  { step: "11c", group: "Rotation", claim: "complete_rotation early", outcome: "TooEarly", kind: "trap", tx: null },
  { step: "11d", group: "Rotation", claim: "complete_rotation after timelock", outcome: "Rotation done", kind: "pass", tx: "c72dfffa8242eb519fa68c566c2b72a83fa07856a8c232b159285766d1439e87" },
  { step: "12", group: "Passport", claim: "anchor_passport (SHA-256)", outcome: "Digest anchored", kind: "pass", tx: "3c199b780cbba9da8469d6afe50461ec968c16922658d6370b8faa63ef436d57" },
] satisfies EvidenceRow[]);

export const evidenceStats = Object.freeze({
  total: evidence.length,
  onChain: evidence.filter((r) => r.tx).length,
  pass: evidence.filter((r) => r.kind === "pass").length,
  trap: evidence.filter((r) => r.kind === "trap").length,
});
