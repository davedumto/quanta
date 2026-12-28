// Recorded from terminal demo run (EVIDENCE.md, 22 Dec 2026). Testnet only. No real funds.
// Contract: CAI75OQGGB6KNVXKOBDIHQYKJN2K4KCSSIOVKPZEOOE3SBIEDNAPHF3G
window.STORY = {
  network: "testnet",
  network_passphrase: "Test SDF Network ; September 2015",
  banner: "TESTNET ONLY - NOT FOR PRODUCTION USE",
  contract_id: "CAI75OQGGB6KNVXKOBDIHQYKJN2K4KCSSIOVKPZEOOE3SBIEDNAPHF3G",
  deadline: {
    armed_at_s: 1797953552,
    activates_at_s: 1797953552,
    mode: "strict"
  },
  passport: {
    json_url: "/passport.json",
    sha256: "be524c0f5c39f3e3",
    anchor_tx: "3ff82a599986e542c3819e19c21523a67dc66947ec89f607f8e15aac8ff58d49"
  },
  sizes: { ed25519_bytes: 64, mldsa65_bytes: 3309 },
  scenes: [
    {
      id: "scene-1",
      title: "The pot",
      narration: "Family pot vault deployed on Stellar testnet with a parent (owner), a second trusted adult (guardian), and an ops key, plus per-transaction and per-period caps. ML-DSA-65 key slot registered as guardian slot.",
      tx_hash: "9b66efe3dbe14d4a84f85283f35f2d6ff7e7cd1c28fbdfbed3ebf040f3c58e1a",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/9b66efe3dbe14d4a84f85283f35f2d6ff7e7cd1c28fbdfbed3ebf040f3c58e1a",
      result: "success",
      step_ref: "Step 3a"
    },
    {
      id: "scene-2",
      title: "Money in",
      narration: "50 XLM funded into the vault on testnet. Friendbot funded the throwaway demo accounts.",
      tx_hash: "e9e57843189326b165993fb81814f9d4a5716b972f7c3b972b94095c4ffda734",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/e9e57843189326b165993fb81814f9d4a5716b972f7c3b972b94095c4ffda734",
      result: "success",
      amount: "50 XLM",
      asset: "XLM",
      step_ref: "Step 3c"
    },
    {
      id: "scene-3",
      title: "The drain attempt",
      narration: "Over-cap drain with ops key only — no owner Ed25519, no ML-DSA. The contract refused it: Unauthorized.",
      tx_hash: null,
      explorer_url: null,
      result: "rejected",
      step_ref: "Step 5 (simulated)"
    },
    {
      id: "scene-4",
      title: "The raise",
      narration: "Owner tried to raise the caps alone. Guardian auth was absent — the contract trapped on-chain with Unauthorized.",
      tx_hash: "16a356f5df95817b657c3ad09c65386c7ccb74feb81721b9412a7dbacbcfeb72",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/16a356f5df95817b657c3ad09c65386c7ccb74feb81721b9412a7dbacbcfeb72",
      result: "rejected",
      step_ref: "Step 1b-trap"
    },
    {
      id: "scene-5",
      title: "The rotation",
      narration: "A hostile rotation started; the guardian cancelled it inside the 60-second timelock. The vault kept the existing key path.",
      tx_hash: "e7f97de5a2f93786e559b8a2a01a85a30d6698bb6405581de5425d7ebfa6961f",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/e7f97de5a2f93786e559b8a2a01a85a30d6698bb6405581de5425d7ebfa6961f",
      result: "canceled",
      step_ref: "Step 2b"
    },
    {
      id: "scene-6",
      title: "School fees",
      narration: "Over-cap spend approved with hybrid auth: owner Ed25519 + guardian ML-DSA-65 (slot 1). A spend missing the guardian signature, or using the wrong slot, is rejected.",
      tx_hash: "4d023bed44ee96346ac7cd5ce0c2ed5a655b87ea64e884241a3e73cf04acee39",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/4d023bed44ee96346ac7cd5ce0c2ed5a655b87ea64e884241a3e73cf04acee39",
      result: "success",
      step_ref: "Step 6"
    },
    {
      id: "scene-7",
      title: "Graduation",
      narration: "After the PQ deadline, Ed25519-alone was rejected on-chain (Strict mode). The ML-DSA-65 spend then succeeded.",
      tx_hash: "29b152517e8d40f19eadbbfb5d2df104889349b7e16249bab108f8ad557fab10",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/29b152517e8d40f19eadbbfb5d2df104889349b7e16249bab108f8ad557fab10",
      result: "rejected",
      step_ref: "Steps 9-10"
    }
  ]
};
