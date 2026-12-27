// Recorded from terminal demo run (EVIDENCE.md). Testnet only. No real funds.
window.STORY = {
  network: "testnet",
  network_passphrase: "Test SDF Network ; September 2015",
  banner: "TESTNET ONLY - NOT FOR PRODUCTION USE",
  contract_id: "CBCQV5Z2DRQ4YGVNAAQGO7LAVZY5FOLVEOLJMXDYWHXQIDTXV2VV2KPV",
  deadline: {
    armed_at_s: 0,
    activates_at_s: 0,
    mode: "strict"
  },
  passport: {
    json_url: "/passport.json",
    sha256: "fc1eb87fdfc694d08d5cec5ebde791c389cc27ac5d04237537b926b6401dd1b8",
    anchor_tx: "3c199b780cbba9da8469d6afe50461ec968c16922658d6370b8faa63ef436d57"
  },
  sizes: { ed25519_bytes: 64, mldsa65_bytes: 3309 },
  scenes: [
    {
      id: "scene-1",
      title: "The pot",
      narration: "Family pot vault deployed on Stellar testnet with a parent (owner), a second trusted adult (guardian), and an ops key, plus per-transaction and per-period caps.",
      tx_hash: "d4eca7bb5498342a0087169523ed611654a88f0b241e913a48d9a0fa9e17a3ca",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/d4eca7bb5498342a0087169523ed611654a88f0b241e913a48d9a0fa9e17a3ca",
      result: "success",
      step_ref: "Step 1"
    },
    {
      id: "scene-2",
      title: "Money in",
      narration: "Testnet XLM funded into the vault for the recorded demo. Friendbot funded the throwaway demo accounts on testnet.",
      tx_hash: "87710a567f9d1d3a46727ad7ee24659d731d63f1dd4d8ed5022000966c7d9a50",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/87710a567f9d1d3a46727ad7ee24659d731d63f1dd4d8ed5022000966c7d9a50",
      result: "success",
      amount: "50 XLM",
      asset: "XLM",
      step_ref: "Step 2"
    },
    {
      id: "scene-3",
      title: "The drain attempt",
      narration: "Over-cap drain attempted with ops key only (no parent/owner Ed25519, no ML-DSA). The contract refused it on-chain.",
      tx_hash: "506a03614433ef9eacebe566bf4f4ef776187457310452bf180d303f5c994a91",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/506a03614433ef9eacebe566bf4f4ef776187457310452bf180d303f5c994a91",
      result: "rejected",
      step_ref: "Step 3"
    },
    {
      id: "scene-4",
      title: "The raise",
      narration: "TRAP on-chain (second trusted adult/guardian auth absent): parent (owner)-only cap change failed because cap changes need both the parent and the second trusted adult.",
      tx_hash: "ecd6186d62c59475b3d32674aa5c8401c0130e1d91ba565242ae36687528ea5e",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/ecd6186d62c59475b3d32674aa5c8401c0130e1d91ba565242ae36687528ea5e",
      result: "rejected",
      step_ref: "Step 4"
    },
    {
      id: "scene-5",
      title: "The rotation",
      narration: "A hostile rotation starts, the guardian cancels inside the timelock, and the vault keeps the existing key path.",
      tx_hash: "4617072bbf3f149288b8b1eed5646b6781115ffcde3e9042662db599d1459d2b",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/4617072bbf3f149288b8b1eed5646b6781115ffcde3e9042662db599d1459d2b",
      result: "canceled",
      step_ref: "Step 5"
    },
    {
      id: "scene-6",
      title: "School fees",
      narration: "Over-cap spend approved by the guardian and succeeded with hybrid authorization: the owner's Ed25519 signature plus the guardian's ML-DSA-65 signature from the guardian's stored key slot, verified on chain. A spend with a missing guardian signature, or one from the wrong slot, is rejected.",
      tx_hash: "3edcdb391eb1db8c731cd33fcd3794e2334263c50b8274ede18444e2e7e889cf",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/3edcdb391eb1db8c731cd33fcd3794e2334263c50b8274ede18444e2e7e889cf",
      result: "success",
      step_ref: "Step 6"
    },
    {
      id: "scene-7",
      title: "Graduation",
      narration: "After PQ D-Day, Ed25519-only spend was rejected in strict mode (TRAP: wasm_vm/invalid_action). The guardian-approved spend then succeeded: owner's Ed25519 signature plus the guardian's ML-DSA-65 signature from the guardian's stored key slot.",
      tx_hash: "4112e466a078cacce99ac8fce6084bd9c6065f7bd4c1a43fd019a03fcb2d4bf1",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/4112e466a078cacce99ac8fce6084bd9c6065f7bd4c1a43fd019a03fcb2d4bf1",
      result: "rejected",
      step_ref: "Step 7"
    }
  ]
};
