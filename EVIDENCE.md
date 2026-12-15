# QuantaVault Demo Evidence — P0b

Generated: 2026-12-15T19:48:24.820Z
Network: testnet (Stellar Protocol 30 "Bell")
Vault contract: CAJBD4JESH4HZOPVBKAG5CE2HNG45HMEY7TDEARJRA3J7KUCEMSHT3K7

> ⚠ TESTNET ONLY — NOT FOR PRODUCTION USE

| Claim (README section) | Outcome | Contract/Tx | Explorer link | Step # (§11) |
|------------------------|---------|-------------|---------------|--------------|
| TESTNET ONLY banner | PASS — banner printed | — | — | step 0 |
| deploy vault WASM | contract=CAJBD4JESH4HZOPVBKAG5CE2HNG45HMEY7TDEARJRA3J7KUCEMSHT3K7 | 58e98e132f95f7847a9bfae9bf8809e4a0d17fb8aac64002c39f6d0a7b72c798 | https://stellar.expert/explorer/testnet/tx/58e98e132f95f7847a9bfae9bf8809e4a0d17fb8aac64002c39f6d0a7b72c798 | step 3a |
| initialize vault (owner=guardian=admin for demo) | PASS | a7d2f7ee488b5461517fef215191ec6374e10ed1c675a030bec63123796a4b6f | https://stellar.expert/explorer/testnet/tx/a7d2f7ee488b5461517fef215191ec6374e10ed1c675a030bec63123796a4b6f | step 3b |
| fund vault 50 XLM | PASS | f5f7977049fbf6784a37b3b993b3f67883753703b5a0e43ba5f98c4e92d0cc8d | https://stellar.expert/explorer/testnet/tx/f5f7977049fbf6784a37b3b993b3f67883753703b5a0e43ba5f98c4e92d0cc8d | step 3c |
| drill: ops key alone on OverCap | TRAP Unauthorized (expected) | — | — | step 1 |
| trap-vault deploy | contract=CA4FDPRXSAOOOTGLCITS6NFH3ZF22QEYFQXWB5TURZRBK5D5YY2F3OS2 | 3d87ce58da2739d7663c0fb4251b7ae7a44dd28ce0177bc7626845d14eb93b88 | https://stellar.expert/explorer/testnet/tx/3d87ce58da2739d7663c0fb4251b7ae7a44dd28ce0177bc7626845d14eb93b88 | step 1b-deploy |
| trap-vault initialize (owner=ADMIN, guardian=GUARDIAN separate) | PASS | a9005d4f57d7349932d369913baa7d8e56dfe9f6af27424a3f6cb07d057d7c27 | https://stellar.expert/explorer/testnet/tx/a9005d4f57d7349932d369913baa7d8e56dfe9f6af27424a3f6cb07d057d7c27 | step 1b-init |
| set_caps both owner+guardian auth (D5 two-person success) | PASS on-chain (both auth entries signed) | 1f3112e90055966b9d03b4e474547849392a688fca475a4f83c7b967d9b171f9 | https://stellar.expert/explorer/testnet/tx/1f3112e90055966b9d03b4e474547849392a688fca475a4f83c7b967d9b171f9 | step 1b-success |
| set_caps owner-only on trap-vault-2 (guardian=GCVEVMJI... absent) | TRAP on-chain (guardian auth absent → D5): on-chain FAILED: AAAAAAAAGWP/////AAAAAQAAAAAAAAAY/////gAAAAA= | f0c0fb950e17bb35b3ad096956e0ff06d4314ce9fce12c851dc801f3f060f128 | https://stellar.expert/explorer/testnet/tx/f0c0fb950e17bb35b3ad096956e0ff06d4314ce9fce12c851dc801f3f060f128 | step 1b-trap |
| initiate_rotation (hostile) | PASS | 1de11052f06d02c4a05db3bafa98682b1e72cf32cf00b7bb85c3f734394dd966 | https://stellar.expert/explorer/testnet/tx/1de11052f06d02c4a05db3bafa98682b1e72cf32cf00b7bb85c3f734394dd966 | step 2a |
| guardian cancel_rotation | PASS rotation_cancelled | d33421658c7a9f65aef54fc699c388069637a19cbedadd0ec07e49b39b5145e9 | https://stellar.expert/explorer/testnet/tx/d33421658c7a9f65aef54fc699c388069637a19cbedadd0ec07e49b39b5145e9 | step 2b |
| UnderCap Grace spend (Ed25519) | PASS | acb0a622e0ec904d310802980e8a8735bd53fa0099b786608dd22bbfc7e97b2f | https://stellar.expert/explorer/testnet/tx/acb0a622e0ec904d310802980e8a8735bd53fa0099b786608dd22bbfc7e97b2f | step 4 |
| OverCap without pq_sig | TRAP Unauthorized (expected) | — | — | step 5 |
| OverCap with pq_sig tier65 (ML-DSA slot=1, Ed25519 slot=0) | PASS — owner_ed_sig(slot 0) + ml_sig(slot 1) | 39e9622d35f1b13b124c7c014c5493442ec369cc96f33e574fadee1ed2fc4d3d | https://stellar.expert/explorer/testnet/tx/39e9622d35f1b13b124c7c014c5493442ec369cc96f33e574fadee1ed2fc4d3d | step 6 |
| OverCap breaking period cap | TRAP CapExceeded (expected) | — | — | step 6b |
| add ML-DSA-44 key slot (id=2, pk_size=1312B) | PASS | 629f7d80cee6bfe44739f8d7dd7d44cdb01eaa53be13c0120011c73c1590056e | https://stellar.expert/explorer/testnet/tx/629f7d80cee6bfe44739f8d7dd7d44cdb01eaa53be13c0120011c73c1590056e | step 7a |
| add ML-DSA-87 key slot (id=3, pk_size=2592B) | PASS | a2416c835feb38cbfb50de37b6b6b569ad44ca9d28a8aa58c677573f407a3071 | https://stellar.expert/explorer/testnet/tx/a2416c835feb38cbfb50de37b6b6b569ad44ca9d28a8aa58c677573f407a3071 | step 7b |
| arm_deadline t_s=1797363933 (ledger_close=1797363858+60+15; production: ≧7 days) | PASS | f5042e144f6235a8714c5dd7977c409dadb0685dedfa305d22e450f26ab847d0 | https://stellar.expert/explorer/testnet/tx/f5042e144f6235a8714c5dd7977c409dadb0685dedfa305d22e450f26ab847d0 | step 7c |
| under-cap Strict spend with ML-DSA-44 (slot=2) | PASS — ML-DSA-44 satisfies Strict spend | 9bdcdb60f8a43971d6a620f7066d3a2d4ee694fdf249cf6d8fdb91943f79e9c9 | https://stellar.expert/explorer/testnet/tx/9bdcdb60f8a43971d6a620f7066d3a2d4ee694fdf249cf6d8fdb91943f79e9c9 | step 7d |
| under-cap Strict spend with ML-DSA-87 (slot=3) | PASS — ML-DSA-87 satisfies Strict spend | ca1b8542becbf04258cdf7cfb53b416a4e79f210d8b6fe3fbc3042f340788108 | https://stellar.expert/explorer/testnet/tx/ca1b8542becbf04258cdf7cfb53b416a4e79f210d8b6fe3fbc3042f340788108 | step 7e |
| arm_deadline past (deadline beats — vault in Strict mode) | PASS — arm at step 7c, deadline passed, Strict mode active | f5042e144f6235a8714c5dd7977c409dadb0685dedfa305d22e450f26ab847d0 | https://stellar.expert/explorer/testnet/tx/f5042e144f6235a8714c5dd7977c409dadb0685dedfa305d22e450f26ab847d0 | step 8 |
| post-deadline Ed25519-alone rejected (Strict mode) [on-chain trap] | TRAP FAILED on-chain (expected — Ed25519 alone rejected in Strict mode) | created_at: 1797363983 | sim_diag: HostError: Error(WasmVm, InvalidAction) | diag: HostError: Error(WasmVm, InvalidAction) | 0957b8e529825c5dfa58f163e859aab5170aac6bc35e9fcc74500454835dc3c6 | https://stellar.expert/explorer/testnet/tx/0957b8e529825c5dfa58f163e859aab5170aac6bc35e9fcc74500454835dc3c6 | step 9 |
| post-deadline ML-DSA-65 spend succeeds (Strict mode, slot=1) | PASS — ML-DSA-65 satisfies Strict spend | 8e62d72549ea513f0d763415e384dc914fa368182bf8c0b9f1a30e4d687e331d | https://stellar.expert/explorer/testnet/tx/8e62d72549ea513f0d763415e384dc914fa368182bf8c0b9f1a30e4d687e331d | step 10 |
| anchor_passport (SHA-256 of canonical passport JSON) | PASS — digest 0bc06c926959d7a3... anchored on-chain | 0472f7eaf4e27ca80cfa1bd34439c0d1689b1a6189fec47f3a3e22cec908c755 | https://stellar.expert/explorer/testnet/tx/0472f7eaf4e27ca80cfa1bd34439c0d1689b1a6189fec47f3a3e22cec908c755 | step 12 |
| add second ML-DSA-65 slot (id=4) | PASS | c6fbdbeab0202ba5f39ee9ce5f0a9896caa7800f496b51489e0ee86e06dc63dc | https://stellar.expert/explorer/testnet/tx/c6fbdbeab0202ba5f39ee9ce5f0a9896caa7800f496b51489e0ee86e06dc63dc | step 11a |
| initiate_rotation | PASS | 061b7af5df094830dd4fc8915113e1af2d65814a7ee1ac53f04685fcae83ab79 | https://stellar.expert/explorer/testnet/tx/061b7af5df094830dd4fc8915113e1af2d65814a7ee1ac53f04685fcae83ab79 | step 11b |
| complete_rotation early | TRAP TooEarly (expected) | — | — | step 11c |
| complete_rotation after timelock | PASS rotation_done | bfeeccb6a74ab9aed5de0de43b96e8e26c486ae2a7f20646c1e548950f6be37d | https://stellar.expert/explorer/testnet/tx/bfeeccb6a74ab9aed5de0de43b96e8e26c486ae2a7f20646c1e548950f6be37d | step 11d |

## Token-binding security patch — on-chain verification (15 Dec 2026)

Contracts used: CD6X6COY42UGD26AM5F5IZSQR634X6XVG5ZYYGCBPR3KPZ5HZ7FHULK6 (patched WASM b31c13e5..., Grace mode)
Note: In Soroban SDK 30 (Protocol 30 "Bell"), `panic!("WrongToken")` → `HostError: Error(WasmVm, InvalidAction)`. All Rust panics produce this error code. The negative test confirmation is that simulation rejects with InvalidAction when token_id is mismatched, and succeeds when matched.

| Step | Description | Outcome | Tx hash | Explorer |
|------|-------------|---------|---------|---------|
| step 8 (token) | Negative: XLM-signed payload + USDC SAC as token_id → WrongToken trap | PASS — simulation rejected: HostError: Error(WasmVm, InvalidAction) = panic!("WrongToken") | — (simulation rejection, no on-chain tx) | — |
| step 9 (token) | Positive: XLM-signed payload + XLM SAC as token_id → spend succeeds | PASS | 20d759676a816185da84eaaf384f0c51e1802c1ef2030f4e1b98eae26f2ff2fe | https://stellar.expert/explorer/testnet/tx/20d759676a816185da84eaaf384f0c51e1802c1ef2030f4e1b98eae26f2ff2fe |
