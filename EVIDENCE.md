# QuantaVault Demo Evidence — P0b

Generated: 2026-12-22T15:34:47.158Z
Network: testnet (Stellar Protocol 30 "Bell")
Vault contract: CAI75OQGGB6KNVXKOBDIHQYKJN2K4KCSSIOVKPZEOOE3SBIEDNAPHF3G

> ⚠ TESTNET ONLY — NOT FOR PRODUCTION USE

| Claim (README section) | Outcome | Contract/Tx | Explorer link | Step # (§11) |
|------------------------|---------|-------------|---------------|--------------|
| TESTNET ONLY banner | PASS — banner printed | — | — | step 0 |
| deploy vault WASM | contract=CAI75OQGGB6KNVXKOBDIHQYKJN2K4KCSSIOVKPZEOOE3SBIEDNAPHF3G | 9b66efe3dbe14d4a84f85283f35f2d6ff7e7cd1c28fbdfbed3ebf040f3c58e1a | https://stellar.expert/explorer/testnet/tx/9b66efe3dbe14d4a84f85283f35f2d6ff7e7cd1c28fbdfbed3ebf040f3c58e1a | step 3a |
| initialize vault (owner=guardian=admin for demo) | PASS | ac12ad38f8c3d273e208072f6706ff4144512df8e6c3945c514b9693f921163f | https://stellar.expert/explorer/testnet/tx/ac12ad38f8c3d273e208072f6706ff4144512df8e6c3945c514b9693f921163f | step 3b |
| fund vault 50 XLM | PASS | e9e57843189326b165993fb81814f9d4a5716b972f7c3b972b94095c4ffda734 | https://stellar.expert/explorer/testnet/tx/e9e57843189326b165993fb81814f9d4a5716b972f7c3b972b94095c4ffda734 | step 3c |
| set_guardian (registers ML-DSA-65 slot 1 as guardian slot) | PASS | 65917f7e84ff047703e5c47657f54391d38106a2a1dca9dbf396423aae848e0d | https://stellar.expert/explorer/testnet/tx/65917f7e84ff047703e5c47657f54391d38106a2a1dca9dbf396423aae848e0d | step 3d |
| drill: ops key alone on OverCap | TRAP Unauthorized (expected) | — | — | step 1 |
| trap-vault deploy | contract=CAH3QP7HHJQ2TJQEAAUC4WCBLL7SVHPTGD2LDU525TAJFF7UY77CDDKS | 28c73ea9d2e0595f9a32f7ebfca65cba3cfed8c7c817b02e7305e56d171f13bc | https://stellar.expert/explorer/testnet/tx/28c73ea9d2e0595f9a32f7ebfca65cba3cfed8c7c817b02e7305e56d171f13bc | step 1b-deploy |
| trap-vault initialize (owner=ADMIN, guardian=GUARDIAN separate) | PASS | 8e28b39e4d1ac7e3e9f8840084499e9f1da9bab24975cbc0ad2738020049bbe4 | https://stellar.expert/explorer/testnet/tx/8e28b39e4d1ac7e3e9f8840084499e9f1da9bab24975cbc0ad2738020049bbe4 | step 1b-init |
| set_caps both owner+guardian auth (D5 two-person success) | PASS on-chain (both auth entries signed) | cd92e04a96eb2eafd1ac87844e4aed3a01ab32561533ee201f92f6f19fd4fb69 | https://stellar.expert/explorer/testnet/tx/cd92e04a96eb2eafd1ac87844e4aed3a01ab32561533ee201f92f6f19fd4fb69 | step 1b-success |
| set_caps owner-only on trap-vault-2 (guardian=GDR45L5P... absent) | TRAP on-chain (guardian auth absent → D5): on-chain FAILED: AAAAAAAAGWT/////AAAAAQAAAAAAAAAY/////gAAAAA= | 16a356f5df95817b657c3ad09c65386c7ccb74feb81721b9412a7dbacbcfeb72 | https://stellar.expert/explorer/testnet/tx/16a356f5df95817b657c3ad09c65386c7ccb74feb81721b9412a7dbacbcfeb72 | step 1b-trap |
| initiate_rotation (hostile) | PASS | bef475295eb04f78638b7507a80d33a68f3489440f3df9bcdfdc0ab0354bb3a0 | https://stellar.expert/explorer/testnet/tx/bef475295eb04f78638b7507a80d33a68f3489440f3df9bcdfdc0ab0354bb3a0 | step 2a |
| guardian cancel_rotation | PASS rotation_cancelled | e7f97de5a2f93786e559b8a2a01a85a30d6698bb6405581de5425d7ebfa6961f | https://stellar.expert/explorer/testnet/tx/e7f97de5a2f93786e559b8a2a01a85a30d6698bb6405581de5425d7ebfa6961f | step 2b |
| UnderCap Grace spend (Ed25519) | PASS | a7ac94a63277627d50ec84652d301966daa4cf9a0d17435cbcc1c6c9a2056e53 | https://stellar.expert/explorer/testnet/tx/a7ac94a63277627d50ec84652d301966daa4cf9a0d17435cbcc1c6c9a2056e53 | step 4 |
| OverCap without pq_sig | TRAP Unauthorized (expected) | — | — | step 5 |
| OverCap with pq_sig tier65 (ML-DSA slot=1, Ed25519 slot=0) | PASS — owner_ed_sig(slot 0) + ml_sig(slot 1) | 4d023bed44ee96346ac7cd5ce0c2ed5a655b87ea64e884241a3e73cf04acee39 | https://stellar.expert/explorer/testnet/tx/4d023bed44ee96346ac7cd5ce0c2ed5a655b87ea64e884241a3e73cf04acee39 | step 6 |
| OverCap breaking period cap | TRAP CapExceeded (expected) | — | — | step 6b |
| add ML-DSA-44 key slot (id=2, pk_size=1312B) | PASS | a77eec6ea3c2bed6f987d3efc8a0b9c82ae4108a7c43785ae2afcdc533218471 | https://stellar.expert/explorer/testnet/tx/a77eec6ea3c2bed6f987d3efc8a0b9c82ae4108a7c43785ae2afcdc533218471 | step 7a |
| add ML-DSA-87 key slot (id=3, pk_size=2592B) | PASS | 4b7b6e4e378c93a432262625ce120faa5eb6abe6a39454ba720f6591fdfc211d | https://stellar.expert/explorer/testnet/tx/4b7b6e4e378c93a432262625ce120faa5eb6abe6a39454ba720f6591fdfc211d | step 7b |
| arm_deadline t_s=1797953552 (ledger_close=1797953477+60+15; production: ≧7 days) | PASS | 7f51f97b818fb423140aab098b23c795fd5a349b435ec43326c86d29f2e3dc0d | https://stellar.expert/explorer/testnet/tx/7f51f97b818fb423140aab098b23c795fd5a349b435ec43326c86d29f2e3dc0d | step 7c |
| under-cap Strict spend with ML-DSA-44 (slot=2) | PASS — ML-DSA-44 satisfies Strict spend | 88a3705a4bb223688773ddc00470b15a3c51596bc18800e0f5c8da26ae1635e9 | https://stellar.expert/explorer/testnet/tx/88a3705a4bb223688773ddc00470b15a3c51596bc18800e0f5c8da26ae1635e9 | step 7d |
| under-cap Strict spend with ML-DSA-87 (slot=3) | PASS — ML-DSA-87 satisfies Strict spend | 063ea860c351e3e03b8dc31d62643a96332aa49848c3d9f5194c82347751125b | https://stellar.expert/explorer/testnet/tx/063ea860c351e3e03b8dc31d62643a96332aa49848c3d9f5194c82347751125b | step 7e |
| arm_deadline past (deadline beats — vault in Strict mode) | PASS — arm at step 7c, deadline passed, Strict mode active | 7f51f97b818fb423140aab098b23c795fd5a349b435ec43326c86d29f2e3dc0d | https://stellar.expert/explorer/testnet/tx/7f51f97b818fb423140aab098b23c795fd5a349b435ec43326c86d29f2e3dc0d | step 8 |
| post-deadline Ed25519-alone rejected (Strict mode) [on-chain trap] | TRAP FAILED on-chain (expected — Ed25519 alone rejected in Strict mode) | created_at: 1797953607 | sim_diag: HostError: Error(WasmVm, InvalidAction) | diag: HostError: Error(WasmVm, InvalidAction) | 5e2ec43af497194ac8c780f63f498dbb02986b30ae261818e79e09a23787f3d3 | https://stellar.expert/explorer/testnet/tx/5e2ec43af497194ac8c780f63f498dbb02986b30ae261818e79e09a23787f3d3 | step 9 |
| post-deadline ML-DSA-65 spend succeeds (Strict mode, slot=1) | PASS — ML-DSA-65 satisfies Strict spend | 29b152517e8d40f19eadbbfb5d2df104889349b7e16249bab108f8ad557fab10 | https://stellar.expert/explorer/testnet/tx/29b152517e8d40f19eadbbfb5d2df104889349b7e16249bab108f8ad557fab10 | step 10 |
| anchor_passport (SHA-256 of canonical passport JSON) | PASS — digest be524c0f5c39f3e3... anchored on-chain | 3ff82a599986e542c3819e19c21523a67dc66947ec89f607f8e15aac8ff58d49 | https://stellar.expert/explorer/testnet/tx/3ff82a599986e542c3819e19c21523a67dc66947ec89f607f8e15aac8ff58d49 | step 12 |
| add second ML-DSA-65 slot (id=4) | PASS | 0c3f0f08e30ec8ed06c43853ef34cf1089a29d50bdd49f51d293fd42e3fc4a58 | https://stellar.expert/explorer/testnet/tx/0c3f0f08e30ec8ed06c43853ef34cf1089a29d50bdd49f51d293fd42e3fc4a58 | step 11a |
| initiate_rotation | PASS | a9470a89cd87d0d1dcb0a851030e3e00c2862ee3c822e4f49ba80b31740cdd73 | https://stellar.expert/explorer/testnet/tx/a9470a89cd87d0d1dcb0a851030e3e00c2862ee3c822e4f49ba80b31740cdd73 | step 11b |
| complete_rotation early | TRAP TooEarly (expected) | — | — | step 11c |
| complete_rotation after timelock | PASS rotation_done | 89ec48d88d10dc7bec990155006b27d04d800a413406763ec873d41907922ca1 | https://stellar.expert/explorer/testnet/tx/89ec48d88d10dc7bec990155006b27d04d800a413406763ec873d41907922ca1 | step 11d |

---

# Earlier runs (kept for reference)

The sections below are the earlier recorded runs. The 16 Dec run is the one the web app's recorded paths still reference. The table above is the latest full run (22 Dec 2026).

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
