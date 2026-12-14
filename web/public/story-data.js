// Recorded from terminal demo run (EVIDENCE.md). Testnet only. No real funds.
window.STORY = {
  network: "testnet",
  network_passphrase: "Test SDF Network ; September 2015",
  banner: "TESTNET ONLY - NOT FOR PRODUCTION USE",
  contract_id: "CA4XESMNKOEHZBWRN2LNONNEOUGNSI6Z5CJ6NEVIVM4X44OATTKZU6EM",
  deadline: {
    armed_at_s: 1797248485,
    activates_at_s: 1797248545,
    mode: "strict"
  },
  passport: {
    json_url: "/passport.json",
    sha256: "eb88a484aeeddd02",
    anchor_tx: "70edc2f8af5466ceda7bef281e91a0b1b01cdbe5e5464286ceadafcf21337c7b"
  },
  sizes: { ed25519_bytes: 64, mldsa65_bytes: 3309 },
  scenes: [
    {
      id: "scene-1",
      title: "The pot",
      narration: "Vault deployed and initialized on Stellar testnet with owner, guardian, ops Ed25519 key, per-transaction cap, and per-period hard ceiling.",
      tx_hash: "2265c77fcbf107652825c92702a5d8840feb53b30946e8353b542f6f8f9a2ae2",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/2265c77fcbf107652825c92702a5d8840feb53b30946e8353b542f6f8f9a2ae2",
      result: "success",
      step_ref: "3"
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
      step_ref: "3"
    },
    {
      id: "scene-3",
      title: "The drain attempt",
      narration: "TRAP Unauthorized (expected): ops key alone attempted an over-cap spend. Policy requires owner Ed25519 plus ML-DSA for over-cap moves.",
      tx_hash: "",
      explorer_url: "",
      result: "rejected",
      step_ref: "1 / 5"
    },
    {
      id: "scene-4",
      title: "The raise",
      narration: "TRAP on-chain (guardian auth absent): owner-only set_caps attempt failed because cap changes require both owner and guardian signatures.",
      tx_hash: "46e9d7da863d7dc8146f5f5500777c5df7204f15ebbd87b525f7102b37bff131",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/46e9d7da863d7dc8146f5f5500777c5df7204f15ebbd87b525f7102b37bff131",
      result: "rejected",
      step_ref: "1b"
    },
    {
      id: "scene-5",
      title: "The swap",
      narration: "Hostile rotation initiated, then guardian canceled it inside the timelock window. The vault kept the existing key path.",
      tx_hash: "37e18321752d20eda25b0556bd56f39af1b10b60337a4ebcc209f64c9a835fa9",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/37e18321752d20eda25b0556bd56f39af1b10b60337a4ebcc209f64c9a835fa9",
      result: "canceled",
      step_ref: "2"
    },
    {
      id: "scene-6",
      title: "School fees",
      narration: "Over-cap spend succeeded with hybrid authorization: owner Ed25519 signature plus ML-DSA-65 signature verified on chain.",
      tx_hash: "ae9473b10949a956c03436700ce4ef1272b57f43792b9e453d4ff3081934c313",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/ae9473b10949a956c03436700ce4ef1272b57f43792b9e453d4ff3081934c313",
      result: "success",
      step_ref: "6 (+6b)"
    },
    {
      id: "scene-7",
      title: "Graduation",
      narration: "After PQ D-Day, Ed25519-only spend was rejected in strict mode (TRAP: wasm_vm/invalid_action). ML-DSA-65 spend then succeeded.",
      tx_hash: "c96cfee67d30f046613bc6569a179315b40f4d87e876b700821fcad9cf5d94f6",
      explorer_url: "https://stellar.expert/explorer/testnet/tx/c96cfee67d30f046613bc6569a179315b40f4d87e876b700821fcad9cf5d94f6",
      result: "rejected",
      step_ref: "8-10, 12-13"
    }
  ]
};
