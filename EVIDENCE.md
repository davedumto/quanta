# QuantaVault Demo Evidence — P0b

Generated: 2026-12-14T13:37:25.967Z
Network: testnet (Stellar Protocol 30 "Bell")
Vault contract: CCSNJUFH7OZOJPLZOCNMBIE6UCI4M64L27SVCSWTISNVJW6BH3E2BAMF

> ⚠ TESTNET ONLY — NOT FOR PRODUCTION USE

| Claim (README section) | Outcome | Contract/Tx | Explorer link | Step # (§11) |
|------------------------|---------|-------------|---------------|--------------|
| TESTNET ONLY banner | PASS — banner printed | — | — | step 0 |
| deploy vault WASM | contract=CCSNJUFH7OZOJPLZOCNMBIE6UCI4M64L27SVCSWTISNVJW6BH3E2BAMF | 8f83637d317a6fa7264bac2f6bff05057567d5545fcde78b19ab3f81e91124ac | https://stellar.expert/explorer/testnet/tx/8f83637d317a6fa7264bac2f6bff05057567d5545fcde78b19ab3f81e91124ac | step 3a |
| initialize vault (owner=guardian=admin for demo) | PASS | e9809d9fae65c806462f820c7dcdf2550379312363c31f9621026ceec0644fc0 | https://stellar.expert/explorer/testnet/tx/e9809d9fae65c806462f820c7dcdf2550379312363c31f9621026ceec0644fc0 | step 3b |
| fund vault 50 XLM | PASS | a9989735f485e9047dd2f3f735b17891c66e1bf5246e51b9cc5b4450b218ea8f | https://stellar.expert/explorer/testnet/tx/a9989735f485e9047dd2f3f735b17891c66e1bf5246e51b9cc5b4450b218ea8f | step 3c |
| drill: ops key alone on OverCap | TRAP Unauthorized (expected) | — | — | step 1 |
| trap-vault deploy | contract=CB3Q5JCZ35IXRELNIHXYWMS25J5B6WVWUJVQIJ2NYUOMOGM3WMJ36LDK | ddb9de5966c6bf3443cf36014d70d6c78044367bd00f6005046bcb07418ca422 | https://stellar.expert/explorer/testnet/tx/ddb9de5966c6bf3443cf36014d70d6c78044367bd00f6005046bcb07418ca422 | step 1b-deploy |
| trap-vault initialize (owner=ADMIN, guardian=GUARDIAN separate) | PASS | 4868e9d68508112aaa98caa74884a5a15db4c47fdd126a687f69c2d777375005 | https://stellar.expert/explorer/testnet/tx/4868e9d68508112aaa98caa74884a5a15db4c47fdd126a687f69c2d777375005 | step 1b-init |
| set_caps both owner+guardian auth (D5 two-person success) | PASS on-chain (both auth entries signed) | b89ea864615c950f7f3dde5bcd621be5e39f8d87bff117e1bab5b85969a3d5b1 | https://stellar.expert/explorer/testnet/tx/b89ea864615c950f7f3dde5bcd621be5e39f8d87bff117e1bab5b85969a3d5b1 | step 1b-success |
| set_caps owner-only on trap-vault-2 (guardian=GBCMED4R... absent) | TRAP on-chain (guardian auth absent → D5): on-chain FAILED: AAAAAAAAGWP/////AAAAAQAAAAAAAAAY/////gAAAAA= | 51b14ebfddc54e452156123b8b9573389536319244ee5b54950d97e268eaa158 | https://stellar.expert/explorer/testnet/tx/51b14ebfddc54e452156123b8b9573389536319244ee5b54950d97e268eaa158 | step 1b-trap |
| initiate_rotation (hostile) | PASS | 36614908e493cd69a8e95cc87bf9903ffbe1b41853d08eb578ae3a7152d0672b | https://stellar.expert/explorer/testnet/tx/36614908e493cd69a8e95cc87bf9903ffbe1b41853d08eb578ae3a7152d0672b | step 2a |
| guardian cancel_rotation | PASS rotation_cancelled | 134d1013b314fe5cf30eb8258eca318d543364290f9bcaf242ca3fd353857bfe | https://stellar.expert/explorer/testnet/tx/134d1013b314fe5cf30eb8258eca318d543364290f9bcaf242ca3fd353857bfe | step 2b |
| UnderCap Grace spend (Ed25519) | PASS | 3ba1003dce62db04786ff925ab459a7f2a814c0497c8df46423c4300f1736007 | https://stellar.expert/explorer/testnet/tx/3ba1003dce62db04786ff925ab459a7f2a814c0497c8df46423c4300f1736007 | step 4 |
| OverCap without pq_sig | TRAP Unauthorized (expected) | — | — | step 5 |
| OverCap with pq_sig tier65 (ML-DSA slot=1, Ed25519 slot=0) | PASS — owner_ed_sig(slot 0) + ml_sig(slot 1) | bb2c63ed5654f9be965f98c14d46791b08d7da6051bf821ff44229ac7afe8a5d | https://stellar.expert/explorer/testnet/tx/bb2c63ed5654f9be965f98c14d46791b08d7da6051bf821ff44229ac7afe8a5d | step 6 |
| OverCap breaking period cap | TRAP CapExceeded (expected) | — | — | step 6b |
| add ML-DSA-44 key slot (id=2, pk_size=1312B) | PASS | 29fab9a8c05e652707e86205f3a14376dafb034aff43104dabc3e2ac72249fc2 | https://stellar.expert/explorer/testnet/tx/29fab9a8c05e652707e86205f3a14376dafb034aff43104dabc3e2ac72249fc2 | step 7a |
| add ML-DSA-87 key slot (id=3, pk_size=2592B) | PASS | 90799cf7c46db58219679106ac5d2bcba6a1e07146019de177b52e42580c7fce | https://stellar.expert/explorer/testnet/tx/90799cf7c46db58219679106ac5d2bcba6a1e07146019de177b52e42580c7fce | step 7b |
| arm_deadline t_s=1797255243 (ledger_close=1797255168+60+10; production: ≥7 days) | PASS | 3557fc3208a6337544780ee9236f8a5882959a2a8239cc8178f947ce9a9e5f48 | https://stellar.expert/explorer/testnet/tx/3557fc3208a6337544780ee9236f8a5882959a2a8239cc8178f947ce9a9e5f48 | step 7c |
| under-cap Strict spend with ML-DSA-44 (slot=2) | PASS — ML-DSA-44 satisfies Strict spend | bb2a848fffbe72cadd79b4f730354102a6760bed32f8b351c1fe5e6710ba1c5c | https://stellar.expert/explorer/testnet/tx/bb2a848fffbe72cadd79b4f730354102a6760bed32f8b351c1fe5e6710ba1c5c | step 7d |
| under-cap Strict spend with ML-DSA-87 (slot=3) | PASS — ML-DSA-87 satisfies Strict spend | 05fd159571a8c1a04846652ab1a24a1341ef03893e96de3da3247078e6582608 | https://stellar.expert/explorer/testnet/tx/05fd159571a8c1a04846652ab1a24a1341ef03893e96de3da3247078e6582608 | step 7e |
| arm_deadline past (deadline beats — vault in Strict mode) | PASS — arm at step 7c, deadline passed, Strict mode active | 3557fc3208a6337544780ee9236f8a5882959a2a8239cc8178f947ce9a9e5f48 | https://stellar.expert/explorer/testnet/tx/3557fc3208a6337544780ee9236f8a5882959a2a8239cc8178f947ce9a9e5f48 | step 8 |
| post-deadline Ed25519-alone rejected (Strict mode) [on-chain trap] | TRAP FAILED on-chain (expected — Ed25519 alone rejected in Strict mode) | created_at: 1797255308 | sim_diag: HostError: Error(WasmVm, InvalidAction) | diag: HostError: Error(WasmVm, InvalidAction) | 8492cdc5130940ab1bc66ddc6a949a7bb8f99d47be3460ab237350cd2762bd1c | https://stellar.expert/explorer/testnet/tx/8492cdc5130940ab1bc66ddc6a949a7bb8f99d47be3460ab237350cd2762bd1c | step 9 |
| post-deadline ML-DSA-65 spend succeeds (Strict mode, slot=1) | PASS — ML-DSA-65 satisfies Strict spend | 27b2aadaa18bb59f0784e98c00af249f4ea21023a5f472f4951cf5e7f5a6a5f3 | https://stellar.expert/explorer/testnet/tx/27b2aadaa18bb59f0784e98c00af249f4ea21023a5f472f4951cf5e7f5a6a5f3 | step 10 |
| anchor_passport (SHA-256 of canonical passport JSON) | PASS — digest 77cc7ce7cde80c0a... anchored on-chain | 5d5ce09acb3aec923c3bccc9c8d911d12223ec208ddd5306c380c479090153f3 | https://stellar.expert/explorer/testnet/tx/5d5ce09acb3aec923c3bccc9c8d911d12223ec208ddd5306c380c479090153f3 | step 12 |
| add second ML-DSA-65 slot (id=4) | PASS | 5051b5a9903dfb116cb3970a348f008e9807dfcfe1d22bd1ca2a911e7d161d04 | https://stellar.expert/explorer/testnet/tx/5051b5a9903dfb116cb3970a348f008e9807dfcfe1d22bd1ca2a911e7d161d04 | step 11a |
| initiate_rotation | PASS | e211b66ab0f60c3dfd14dfe2c5914cfcf2ee315d4d7300965cfcae72408578e3 | https://stellar.expert/explorer/testnet/tx/e211b66ab0f60c3dfd14dfe2c5914cfcf2ee315d4d7300965cfcae72408578e3 | step 11b |
| complete_rotation early | TRAP TooEarly (expected) | — | — | step 11c |
| complete_rotation after timelock | PASS rotation_done | 665ebcad9289713c8beae9555a83aaf64537ac1676bebef0e9ec330446393537 | https://stellar.expert/explorer/testnet/tx/665ebcad9289713c8beae9555a83aaf64537ac1676bebef0e9ec330446393537 | step 11d |
