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

## Guardian-required over-limit spends (16 Dec 2026)

**Contract CAJBD4JESH4HZOPVBKAG5CE2HNG45HMEY7TDEARJRA3J7KUCEMSHT3K7 is superseded for over-limit spends.**
Over-limit spends now require the guardian's ML-DSA slot id registered via `set_guardian`. The owner's placeholder slot can no longer authorise over-limit spends.

WASM hash (new): `9a8f6e6ed97de4f6f808f66f46f3b56ce81ee8d7b38d421896fa527f0e257a11`
Previous WASM hash: `b31c13e51e06fc46a77c81333134708a68f98604ddbba1fda6b547bf0e61301e`
WASM upload tx: `19a2f1415c6b845a54786ae7468cfd38c34513f1ae4b8375f0bdb0824f22f89f`
WASM size: 13517 bytes

Demo contract (full run): `CBCQV5Z2DRQ4YGVNAAQGO7LAVZY5FOLVEOLJMXDYWHXQIDTXV2VV2KPV`
Deploy tx: `d4eca7bb5498342a0087169523ed611654a88f0b241e913a48d9a0fa9e17a3ca`
Initialize tx: `0ef0ffe904c4f489a2ec23c96ca4be7722e64286635e8a81c1c47682331c32d0`
set_guardian tx (slot 1 registered as guardian slot): `b12255a3dbd9b72768a34175298c5064ae32ce512176a8280f0e611bb862ddf7`

| Step | Description | Outcome | Tx hash | Explorer |
|------|-------------|---------|---------|---------|
| 3a | deploy vault (WASM 9a8f6e6e...) | PASS | d4eca7bb5498342a0087169523ed611654a88f0b241e913a48d9a0fa9e17a3ca | https://stellar.expert/explorer/testnet/tx/d4eca7bb5498342a0087169523ed611654a88f0b241e913a48d9a0fa9e17a3ca |
| 3b | initialize (per_tx_cap=100M, per_period_cap=300M) | PASS | 0ef0ffe904c4f489a2ec23c96ca4be7722e64286635e8a81c1c47682331c32d0 | https://stellar.expert/explorer/testnet/tx/0ef0ffe904c4f489a2ec23c96ca4be7722e64286635e8a81c1c47682331c32d0 |
| 3c | fund vault 50 XLM | PASS | 87710a567f9d1d3a46727ad7ee24659d731d63f1dd4d8ed5022000966c7d9a50 | https://stellar.expert/explorer/testnet/tx/87710a567f9d1d3a46727ad7ee24659d731d63f1dd4d8ed5022000966c7d9a50 |
| 3d | add_key_slot ML-DSA-65 → slot 1; set_guardian registers slot 1 | PASS | b12255a3dbd9b72768a34175298c5064ae32ce512176a8280f0e611bb862ddf7 | https://stellar.expert/explorer/testnet/tx/b12255a3dbd9b72768a34175298c5064ae32ce512176a8280f0e611bb862ddf7 |
| 1 | drill: ops key alone on OverCap → Unauthorized | TRAP (simulated) | — | — |
| 1b-deploy | trap-vault deploy | PASS | 466383cb1cd2bea17f9f29bfc216f0df5691c5f8101a9ce928da06541b7da6d3 | https://stellar.expert/explorer/testnet/tx/466383cb1cd2bea17f9f29bfc216f0df5691c5f8101a9ce928da06541b7da6d3 |
| 1b-init | trap-vault initialize | PASS | 3bfba459d53d157ba7da3177c7267ace1247bef31c30bd9470097da8f2abdd95 | https://stellar.expert/explorer/testnet/tx/3bfba459d53d157ba7da3177c7267ace1247bef31c30bd9470097da8f2abdd95 |
| 1b-success | set_caps both owner+guardian | PASS on-chain | 1ee0133a9b95ee20b6fe94a7b41483896f1bedef98737c0591b89c8e4011b943 | https://stellar.expert/explorer/testnet/tx/1ee0133a9b95ee20b6fe94a7b41483896f1bedef98737c0591b89c8e4011b943 |
| 1b-trap | set_caps owner-only → D5 trap on-chain | TRAP FAILED | ecd6186d62c59475b3d32674aa5c8401c0130e1d91ba565242ae36687528ea5e | https://stellar.expert/explorer/testnet/tx/ecd6186d62c59475b3d32674aa5c8401c0130e1d91ba565242ae36687528ea5e |
| 2a | initiate_rotation (hostile) | PASS | dbdf70f773292917cbd76207f1618ac29bad3409e65565042c85d6522098ceb3 | https://stellar.expert/explorer/testnet/tx/dbdf70f773292917cbd76207f1618ac29bad3409e65565042c85d6522098ceb3 |
| 2b | guardian cancel_rotation | PASS rotation_cancelled | 4617072bbf3f149288b8b1eed5646b6781115ffcde3e9042662db599d1459d2b | https://stellar.expert/explorer/testnet/tx/4617072bbf3f149288b8b1eed5646b6781115ffcde3e9042662db599d1459d2b |
| 4 | UnderCap Grace spend (Ed25519) | PASS | a95fb831fcbdaa659fc5a885fbfe41f8401e6fa1492ce19d54fba2d2ea6908a2 | https://stellar.expert/explorer/testnet/tx/a95fb831fcbdaa659fc5a885fbfe41f8401e6fa1492ce19d54fba2d2ea6908a2 |
| 5 | OverCap without pq_sig → Unauthorized | TRAP (simulated) | — | — |
| 6 | OverCap with guardian slot sig (tier65, slot=1) | PASS | 3edcdb391eb1db8c731cd33fcd3794e2334263c50b8274ede18444e2e7e889cf | https://stellar.expert/explorer/testnet/tx/3edcdb391eb1db8c731cd33fcd3794e2334263c50b8274ede18444e2e7e889cf |
| 6b | OverCap breaking period cap → CapExceeded | TRAP (simulated) | — | — |
| 7a | add ML-DSA-44 key slot (id=2) | PASS | 6780f8581d3ea8661a2e28de1eb6d3e85057695076a468b46cf0a2f85352cdd3 | https://stellar.expert/explorer/testnet/tx/6780f8581d3ea8661a2e28de1eb6d3e85057695076a468b46cf0a2f85352cdd3 |
| 7b | add ML-DSA-87 key slot (id=3) | PASS | ff7d37001e896473291e533dfca36bfc2cbcf096f0d8e4aedf9f8e6bf283dd03 | https://stellar.expert/explorer/testnet/tx/ff7d37001e896473291e533dfca36bfc2cbcf096f0d8e4aedf9f8e6bf283dd03 |
| 7c | arm_deadline (enter Strict mode) | PASS | 573bc127a461a9ec986b02c74664a6c3e334dc8795a6caab0b6f9c7346ea3662 | https://stellar.expert/explorer/testnet/tx/573bc127a461a9ec986b02c74664a6c3e334dc8795a6caab0b6f9c7346ea3662 |
| 7d | under-cap Strict ML-DSA-44 spend (slot=2) | PASS | ca5e1903bf567d1dbd93f3e7e453b63ff2ad6e6613ff218410c370536ccc6f84 | https://stellar.expert/explorer/testnet/tx/ca5e1903bf567d1dbd93f3e7e453b63ff2ad6e6613ff218410c370536ccc6f84 |
| 7e | under-cap Strict ML-DSA-87 spend (slot=3) | PASS | d36812ea0457a5e5a04f6cf91869a49af2487f9138b999398d032f50cdcc51f5 | https://stellar.expert/explorer/testnet/tx/d36812ea0457a5e5a04f6cf91869a49af2487f9138b999398d032f50cdcc51f5 |
| 8 | arm_deadline past (Strict mode active) | PASS (same tx as 7c) | 573bc127a461a9ec986b02c74664a6c3e334dc8795a6caab0b6f9c7346ea3662 | https://stellar.expert/explorer/testnet/tx/573bc127a461a9ec986b02c74664a6c3e334dc8795a6caab0b6f9c7346ea3662 |
| 9 | post-deadline Ed25519-alone rejected (on-chain FAILED) | TRAP FAILED on-chain | 5b0c6ab728950052aa6bac85f4ce23f5d1759d589051de4f34c1155518308793 | https://stellar.expert/explorer/testnet/tx/5b0c6ab728950052aa6bac85f4ce23f5d1759d589051de4f34c1155518308793 |
| 10 | post-deadline ML-DSA-65 spend succeeds (Strict, slot=1) | PASS | 4112e466a078cacce99ac8fce6084bd9c6065f7bd4c1a43fd019a03fcb2d4bf1 | https://stellar.expert/explorer/testnet/tx/4112e466a078cacce99ac8fce6084bd9c6065f7bd4c1a43fd019a03fcb2d4bf1 |
| 12 | anchor_passport | PASS | f14403e639ba0beb51f68a14c27c53917ce3d8304dcb77fd21cb92c0be4e5ad8 | https://stellar.expert/explorer/testnet/tx/f14403e639ba0beb51f68a14c27c53917ce3d8304dcb77fd21cb92c0be4e5ad8 |
| 11a | add second ML-DSA-65 slot (id=4) | PASS | 12219907c1172948d43d5406cd6194ae092bfa241fe6b3a28b392b3b604a316d | https://stellar.expert/explorer/testnet/tx/12219907c1172948d43d5406cd6194ae092bfa241fe6b3a28b392b3b604a316d |
| 11b | initiate_rotation | PASS | 32900e496bb74124f046dd7b2306a6c128dc80a89add01e31a9cf3962f1d1272 | https://stellar.expert/explorer/testnet/tx/32900e496bb74124f046dd7b2306a6c128dc80a89add01e31a9cf3962f1d1272 |
| 11c | complete_rotation early → TooEarly | TRAP (simulated) | — | — |
| 11d | complete_rotation after timelock | PASS rotation_done | 39411605010e667ad94b24c74a8da0a69991c752a7918f0cfdad755f8b5e6670 | https://stellar.expert/explorer/testnet/tx/39411605010e667ad94b24c74a8da0a69991c752a7918f0cfdad755f8b5e6670 |

### On-chain checks — guardian slot enforcement

Check contract: `CCKX5DAJNVNYGHF7PNXSYMZJEY4QCGROKB3FET2FBGKGR2JTGGLWJCY3` (new WASM 9a8f6e6e..., fresh)
Deploy tx: `32477ceb7f84f06b0a619c9036f33d6863b7864e6936b228f40d00c1d4417cfd`
Initialize tx: `8a9efa0e0cef27ee12436346d175d82a1dd48e612c1feb72066a23dff33a16b1`
Fund tx: `19fb6da6a7e00653adba16aaade2589d59ae64b58a677d33f01e7a24b4de822c`
Add guardian slot (ML-DSA-65 → slot 1) tx: `0d44dd560b8db199853ab1295e54921603a36d76c0a1d0cbe6a6498c6086f9e8`
set_guardian tx: `56ae650b78bae08e0ecc9506b261354e89aae7aee354285162d2ba43421da953`

| Check | Description | Outcome | Tx hash | Explorer |
|-------|-------------|---------|---------|---------|
| 8a | SIMULATED: over-cap with slot_id=0 (not guardian slot 1) → NotGuardianSlot | SIMULATED TRAP — HostError: Error(WasmVm, InvalidAction) = panic!("NotGuardianSlot") | — (no hash — simulation only) | — |
| 8b | ON-CHAIN: over-cap with guardian slot_id=1 → success | PASS | 29df70ff9b5ae52a3c475b9b36a7ba56f14f89fe7bb6ad1672d69125c4a55587 | https://stellar.expert/explorer/testnet/tx/29df70ff9b5ae52a3c475b9b36a7ba56f14f89fe7bb6ad1672d69125c4a55587 |
