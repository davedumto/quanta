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
      tx_hash: "2265c77fcbf107652825c92702a5d8840feb53b30946e8353b542f6f8f9a2ae2",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/2265c77fcbf107652825c92702a5d8840feb53b30946e8353b542f6f8f9a2ae2",
      result: "success",
      step_ref: "Step 1"
    },
    {
      id: "scene-2",
      title: "Money in",
      narration: "Testnet XLM funded into the vault for the recorded demo. Friendbot funded the throwaway demo accounts on testnet.",
      tx_hash: "8e04b0cf9fa6d2d906958e9de06a6cfe7fb9e96866e975850f4128345224e892",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/8e04b0cf9fa6d2d906958e9de06a6cfe7fb9e96866e975850f4128345224e892",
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
      tx_hash: "46e9d7da863d7dc8146f5f5500777c5df7204f15ebbd87b525f7102b37bff131",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/46e9d7da863d7dc8146f5f5500777c5df7204f15ebbd87b525f7102b37bff131",
      result: "rejected",
      step_ref: "Step 4"
    },
    {
      id: "scene-5",
      title: "The rotation",
      narration: "A hostile rotation starts, the guardian cancels inside the timelock, and the vault keeps the existing key path.",
      tx_hash: "37e18321752d20eda25b0556bd56f39af1b10b60337a4ebcc209f64c9a835fa9",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/37e18321752d20eda25b0556bd56f39af1b10b60337a4ebcc209f64c9a835fa9",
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
