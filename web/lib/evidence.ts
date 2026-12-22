/** Rows of the recorded Testnet run in the repository's EVIDENCE.md (14 Dec 2026). */

export type EvidenceKind = "pass" | "trap";
export type EvidenceGroup = "Deploy" | "Governance" | "Spending" | "PQ keys" | "Cutover" | "Rotation" | "Passport";

export type EvidenceRow = Readonly<{
  step: string;
  group: EvidenceGroup;
  /** The claim in plain words, as the site shows it. */
  plain: string;
  claim: string;
  outcome: string;
  kind: EvidenceKind;
  tx: string | null;
}>;

export const VAULT_CONTRACT = "CBCQV5Z2DRQ4YGVNAAQGO7LAVZY5FOLVEOLJMXDYWHXQIDTXV2VV2KPV";
export const WASM_HASH = "9a8f6e6ed97de4f6f808f66f46f3b56ce81ee8d7b38d421896fa527f0e257a11";
export const WASM_BYTES = 13_517;
export const RUN_DATE = "2026-12-16";
export const REPO_URL = "https://github.com/davedumto/quanta";
export const EVIDENCE_URL = "https://github.com/davedumto/quanta/blob/128b2d42b65a41118a10ef1a7bf8514859e432b3/EVIDENCE.md";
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
  { step: "3a", plain: "The vault goes live", group: "Deploy", claim: "Deploy vault WASM", outcome: "Contract live", kind: "pass", tx: "d4eca7bb5498342a0087169523ed611654a88f0b241e913a48d9a0fa9e17a3ca" },
  { step: "3b", plain: "Its keys and caps are set", group: "Deploy", claim: "Initialize vault", outcome: "PASS", kind: "pass", tx: "0ef0ffe904c4f489a2ec23c96ca4be7722e64286635e8a81c1c47682331c32d0" },
  { step: "3c", plain: "50 XLM goes in", group: "Deploy", claim: "Fund vault with 50 XLM", outcome: "PASS", kind: "pass", tx: "87710a567f9d1d3a46727ad7ee24659d731d63f1dd4d8ed5022000966c7d9a50" },
  { step: "1", plain: "The everyday key tries a big payment", group: "Spending", claim: "Ops key alone on an OverCap spend", outcome: "Unauthorized", kind: "trap", tx: null },
  { step: "1b", plain: "A second vault splits owner and guardian", group: "Governance", claim: "Trap vault: separate owner and guardian", outcome: "PASS", kind: "pass", tx: "3bfba459d53d157ba7da3177c7267ace1247bef31c30bd9470097da8f2abdd95" },
  { step: "1b+", plain: "Both agree to change the caps", group: "Governance", claim: "set_caps with owner + guardian", outcome: "Two-person rule met", kind: "pass", tx: "1ee0133a9b95ee20b6fe94a7b41483896f1bedef98737c0591b89c8e4011b943" },
  { step: "1b−", plain: "The owner tries it alone", group: "Governance", claim: "set_caps with owner only", outcome: "Failed on-chain", kind: "trap", tx: "ecd6186d62c59475b3d32674aa5c8401c0130e1d91ba565242ae36687528ea5e" },
  { step: "2a", plain: "A hostile key swap begins", group: "Rotation", claim: "Hostile initiate_rotation", outcome: "Started", kind: "pass", tx: "dbdf70f773292917cbd76207f1618ac29bad3409e65565042c85d6522098ceb3" },
  { step: "2b", plain: "The guardian cancels it", group: "Rotation", claim: "Guardian cancel_rotation", outcome: "Rotation cancelled", kind: "pass", tx: "4617072bbf3f149288b8b1eed5646b6781115ffcde3e9042662db599d1459d2b" },
  { step: "4", plain: "Ed25519 pays 1 XLM", group: "Spending", claim: "UnderCap Grace spend, Ed25519", outcome: "PASS", kind: "pass", tx: "a95fb831fcbdaa659fc5a885fbfe41f8401e6fa1492ce19d54fba2d2ea6908a2" },
  { step: "5", plain: "15 XLM tries to leave without ML-DSA", group: "Spending", claim: "OverCap without ML-DSA signature", outcome: "Unauthorized", kind: "trap", tx: null },
  { step: "6", plain: "15 XLM leaves with both keys", group: "Spending", claim: "OverCap, owner Ed25519 + ML-DSA-65", outcome: "PASS", kind: "pass", tx: "3edcdb391eb1db8c731cd33fcd3794e2334263c50b8274ede18444e2e7e889cf" },
  { step: "6b", plain: "A payment breaks the daily ceiling", group: "Spending", claim: "OverCap breaking the period ceiling", outcome: "CapExceeded", kind: "trap", tx: null },
  { step: "7a", plain: "An ML-DSA-44 key joins", group: "PQ keys", claim: "Add ML-DSA-44 slot (1,312 B key)", outcome: "Slot 2", kind: "pass", tx: "6780f8581d3ea8661a2e28de1eb6d3e85057695076a468b46cf0a2f85352cdd3" },
  { step: "7b", plain: "An ML-DSA-87 key joins", group: "PQ keys", claim: "Add ML-DSA-87 slot (2,592 B key)", outcome: "Slot 3", kind: "pass", tx: "ff7d37001e896473291e533dfca36bfc2cbcf096f0d8e4aedf9f8e6bf283dd03" },
  { step: "7c", plain: "The deadline is armed", group: "Cutover", claim: "arm_deadline", outcome: "Deadline armed", kind: "pass", tx: "573bc127a461a9ec986b02c74664a6c3e334dc8795a6caab0b6f9c7346ea3662" },
  { step: "7d", plain: "ML-DSA-44 pays after the deadline", group: "Cutover", claim: "Strict spend with ML-DSA-44", outcome: "PASS", kind: "pass", tx: "ca5e1903bf567d1dbd93f3e7e453b63ff2ad6e6613ff218410c370536ccc6f84" },
  { step: "7e", plain: "ML-DSA-87 pays after the deadline", group: "Cutover", claim: "Strict spend with ML-DSA-87", outcome: "PASS", kind: "pass", tx: "d36812ea0457a5e5a04f6cf91869a49af2487f9138b999398d032f50cdcc51f5" },
  { step: "9", plain: "Ed25519 tries after the deadline", group: "Cutover", claim: "Ed25519 alone after the deadline", outcome: "Failed on-chain", kind: "trap", tx: "5b0c6ab728950052aa6bac85f4ce23f5d1759d589051de4f34c1155518308793" },
  { step: "10", plain: "ML-DSA-65 pays after the deadline", group: "Cutover", claim: "Strict spend with ML-DSA-65", outcome: "PASS", kind: "pass", tx: "4112e466a078cacce99ac8fce6084bd9c6065f7bd4c1a43fd019a03fcb2d4bf1" },
  { step: "11a", plain: "A spare ML-DSA-65 key joins", group: "Rotation", claim: "Add second ML-DSA-65 slot", outcome: "Slot 4", kind: "pass", tx: "12219907c1172948d43d5406cd6194ae092bfa241fe6b3a28b392b3b604a316d" },
  { step: "11b", plain: "A key swap starts its timelock", group: "Rotation", claim: "initiate_rotation", outcome: "Timelock started", kind: "pass", tx: "32900e496bb74124f046dd7b2306a6c128dc80a89add01e31a9cf3962f1d1272" },
  { step: "11c", plain: "Someone tries to finish it early", group: "Rotation", claim: "complete_rotation early", outcome: "TooEarly", kind: "trap", tx: null },
  { step: "11d", plain: "The timelock ends, the swap completes", group: "Rotation", claim: "complete_rotation after timelock", outcome: "Rotation done", kind: "pass", tx: "39411605010e667ad94b24c74a8da0a69991c752a7918f0cfdad755f8b5e6670" },
  { step: "12", plain: "The policy passport is anchored", group: "Passport", claim: "anchor_passport (SHA-256)", outcome: "Digest anchored", kind: "pass", tx: "f14403e639ba0beb51f68a14c27c53917ce3d8304dcb77fd21cb92c0be4e5ad8" },
] satisfies EvidenceRow[]);

export const evidenceStats = Object.freeze({
  total: evidence.length,
  onChain: evidence.filter((r) => r.tx).length,
  pass: evidence.filter((r) => r.kind === "pass").length,
  trap: evidence.filter((r) => r.kind === "trap").length,
});
