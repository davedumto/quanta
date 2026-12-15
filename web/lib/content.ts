export const navItems = [
  { label: "Problem", href: "#problem" },
  { label: "How it works", href: "#how-it-works" },
  { label: "Features", href: "#features" },
  { label: "Evidence", href: "#evidence" },
  { label: "Demo", href: "/demo" },
  { label: "Open the app", href: "/app" },
] as const;

export const hero = {
  eyebrow: "Post-quantum custody / Stellar testnet",
  title: "Keys leak.",
  titleAccent: "Policies don't.",
  lead:
    "QuantaVault adds a custody policy layer to Stellar Protocol 30 post-quantum primitives. Daily operations stay capped. Large moves require hybrid Ed25519 and ML-DSA signatures. Every privileged change is guarded by timelocks, a guardian veto, and a public migration deadline.",
  primaryCta: { label: "Open the pot app", href: "/app" },
  secondaryCta: { label: "Watch the demo", href: "/demo" },
  note: "Testnet only. Not audited. No real funds.",
};

export const problemStatements = [
  {
    index: "01",
    title: "A key does not fail gracefully.",
    body: "When a signing key leaks, everything it can authorize goes with it. For long-lived treasuries, that is a custody problem, not just a cryptography problem.",
  },
  {
    index: "02",
    title: "Quantum risk is a migration problem.",
    body: "Ed25519 will eventually face quantum attack. Stellar is preparing the path. The missing piece is the policy layer that decides what a key is allowed to do before, during, and after migration.",
  },
  {
    index: "03",
    title: "Verification alone is not custody.",
    body: "Protocol 30 gives contracts ML-DSA verification. QuantaVault turns that primitive into enforceable rules: caps, hybrid approvals, guardian controls, and a deadline you can audit on chain.",
  },
] as const;

export const steps = [
  {
    index: "01",
    label: "Policy gate",
    title: "Check the rules first.",
    body: "Every spend is evaluated against a per-transaction threshold and a per-period hard ceiling. If the ceiling would break, the vault rejects the spend before signatures matter.",
  },
  {
    index: "02",
    label: "Hybrid proof",
    title: "Require the right keys.",
    body: "Under cap in grace mode, the ops key can move funds. Over cap, the vault requires owner Ed25519 plus ML-DSA. After the PQ D-Day, daily spends also require ML-DSA.",
  },
  {
    index: "03",
    label: "Execute and record",
    title: "Move funds, leave evidence.",
    body: "Approved transfers execute through the vault contract. Every rotation, deadline change, key change, and spend emits events that anyone can inspect.",
  },
] as const;

export const features = [
  {
    tag: "Policy",
    title: "Hard caps that hold",
    body: "A per-transaction threshold and a per-period ceiling limit damage even when a valid key is used. Cap changes require both owner and guardian signatures.",
  },
  {
    tag: "Post-quantum",
    title: "Hybrid ML-DSA path",
    body: "Over-cap withdrawals require Ed25519 and ML-DSA signatures, verified on chain through CAP-87 host functions. The PQ path is live on testnet today.",
  },
  {
    tag: "Control",
    title: "Guardian veto and timelocks",
    body: "Sensitive changes wait behind timelocks. A separate guardian key can cancel a hostile rotation before it completes.",
  },
  {
    tag: "Migration",
    title: "PQ D-Day",
    body: "An on-chain, publicly readable deadline arms the move from grace to strict mode. After the deadline, no spend can be authorized by Ed25519 alone.",
  },
  {
    tag: "Agility",
    title: "Crypto-agile key registry",
    body: "Algorithm-tagged key slots support ML-DSA-44, 65, and 87 today, with room for future schemes as the Stellar roadmap evolves.",
  },
  {
    tag: "Proof",
    title: "Quantum Passport",
    body: "A canonical policy snapshot is hashed and anchored on chain. Anyone can recompute the hash and verify the contract state with one command.",
  },
] as const;

export const evidencePoints = [
  { label: "Network", value: "Stellar testnet (Protocol 30)" },
  { label: "Contract", value: "Soroban vault, Rust / no_std" },
  { label: "Demo", value: "make demo runs the full lifecycle" },
  { label: "Proof", value: "EVIDENCE.md records real tx hashes" },
] as const;

export const footerLinks = [
  { label: "README", href: "https://github.com/dumtoochukwu/quanta" },
  { label: "Technical doc", href: "https://github.com/dumtoochukwu/quanta/blob/main/technical-doc.md" },
  { label: "Threat model", href: "https://github.com/dumtoochukwu/quanta/blob/main/threat-model.md" },
] as const;
