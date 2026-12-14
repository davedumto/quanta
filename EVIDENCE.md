# QuantaVault Demo Evidence — P0b

Generated: 2026-12-14T17:12:55.613Z
Network: testnet (Stellar Protocol 30 "Bell")
Vault contract: CC4HKELOZ6FZXJKFKBYCF5NF7XZ74DIAGG2KXTFKSHDY5STKHUIEY5GX

> ⚠ TESTNET ONLY — NOT FOR PRODUCTION USE

| Claim (README section) | Outcome | Contract/Tx | Explorer link | Step # (§11) |
|------------------------|---------|-------------|---------------|--------------|
| TESTNET ONLY banner | PASS — banner printed | — | — | step 0 |
| deploy vault WASM | contract=CC4HKELOZ6FZXJKFKBYCF5NF7XZ74DIAGG2KXTFKSHDY5STKHUIEY5GX | f85ba1eebe8726d7ae57709e917b8a6e1df91fcb3ba4e8d4b34784876ae4fea8 | https://stellar.expert/explorer/testnet/tx/f85ba1eebe8726d7ae57709e917b8a6e1df91fcb3ba4e8d4b34784876ae4fea8 | step 3a |
| initialize vault (owner=guardian=admin for demo) | PASS | 00474517b86fbbfeef0cd03197a392ecfa1c969393c7211e69e06f4d3b9a35c9 | https://stellar.expert/explorer/testnet/tx/00474517b86fbbfeef0cd03197a392ecfa1c969393c7211e69e06f4d3b9a35c9 | step 3b |
| fund vault 50 XLM | PASS | 134c43fe6956b1812d46bf78e6d09f497cd37a9bee1b82003fc34242f72f0ae8 | https://stellar.expert/explorer/testnet/tx/134c43fe6956b1812d46bf78e6d09f497cd37a9bee1b82003fc34242f72f0ae8 | step 3c |
| drill: ops key alone on OverCap | TRAP Unauthorized (expected) | — | — | step 1 |
| trap-vault deploy | contract=CCDYHCIHPVUAGB7PO3QQFBDFOUCGNBQFF35W66REZJQWLVOOYRPCZXKH | ca16263d710f645232f426d5fcfd7a7e2c1555a4dd9504e1b215992013b76178 | https://stellar.expert/explorer/testnet/tx/ca16263d710f645232f426d5fcfd7a7e2c1555a4dd9504e1b215992013b76178 | step 1b-deploy |
| trap-vault initialize (owner=ADMIN, guardian=GUARDIAN separate) | PASS | 26771f891918bf416b3d415b3cb1bc7b028882b77d2b5fa5800658dac46eb48d | https://stellar.expert/explorer/testnet/tx/26771f891918bf416b3d415b3cb1bc7b028882b77d2b5fa5800658dac46eb48d | step 1b-init |
| set_caps both owner+guardian auth (D5 two-person success) | PASS on-chain (both auth entries signed) | 8bad05b7b6cba7b27fb58ff85766545ab917fceaf1cd76d9c9f372f88910e852 | https://stellar.expert/explorer/testnet/tx/8bad05b7b6cba7b27fb58ff85766545ab917fceaf1cd76d9c9f372f88910e852 | step 1b-success |
| set_caps owner-only on trap-vault-2 (guardian=GBECS3Z4... absent) | TRAP on-chain (guardian auth absent → D5): on-chain FAILED: AAAAAAAAGWP/////AAAAAQAAAAAAAAAY/////gAAAAA= | 7446ade49da5ea3a9fe2c3c19132eb1bb46781720cd78af5ea0eee5d81dad6cf | https://stellar.expert/explorer/testnet/tx/7446ade49da5ea3a9fe2c3c19132eb1bb46781720cd78af5ea0eee5d81dad6cf | step 1b-trap |
| initiate_rotation (hostile) | PASS | bcd738282d24cd52240415fbd35ca3eb1d8fd31a31e16940a784313ff5576997 | https://stellar.expert/explorer/testnet/tx/bcd738282d24cd52240415fbd35ca3eb1d8fd31a31e16940a784313ff5576997 | step 2a |
| guardian cancel_rotation | PASS rotation_cancelled | da9477cb61cb45cbfacd92a32c6b47eda8d5aabd829280adb564246e162408cc | https://stellar.expert/explorer/testnet/tx/da9477cb61cb45cbfacd92a32c6b47eda8d5aabd829280adb564246e162408cc | step 2b |
| UnderCap Grace spend (Ed25519) | PASS | f53f8865776be8d07f4e2d405a20b3b83d6ab3592082bcbf9bc1aaf668ad6b20 | https://stellar.expert/explorer/testnet/tx/f53f8865776be8d07f4e2d405a20b3b83d6ab3592082bcbf9bc1aaf668ad6b20 | step 4 |
| OverCap without pq_sig | TRAP Unauthorized (expected) | — | — | step 5 |
| OverCap with pq_sig tier65 (ML-DSA slot=1, Ed25519 slot=0) | PASS — owner_ed_sig(slot 0) + ml_sig(slot 1) | b145cb7fac69f3fd5d4b84c99221d43c20807b76630a9172c9a08b518c24f915 | https://stellar.expert/explorer/testnet/tx/b145cb7fac69f3fd5d4b84c99221d43c20807b76630a9172c9a08b518c24f915 | step 6 |
| OverCap breaking period cap | TRAP CapExceeded (expected) | — | — | step 6b |
| add ML-DSA-44 key slot (id=2, pk_size=1312B) | PASS | 9912046d8c4c04d444429baf44b435afe3cbd967f3c9d9fb9af3bec6b13ca374 | https://stellar.expert/explorer/testnet/tx/9912046d8c4c04d444429baf44b435afe3cbd967f3c9d9fb9af3bec6b13ca374 | step 7a |
| add ML-DSA-87 key slot (id=3, pk_size=2592B) | PASS | 1c708c93257a81cc33dbdf4e210a8bbb6f17ff500b341c94bdc0ea2c943349c0 | https://stellar.expert/explorer/testnet/tx/1c708c93257a81cc33dbdf4e210a8bbb6f17ff500b341c94bdc0ea2c943349c0 | step 7b |
| arm_deadline t_s=1797268148 (ledger_close=1797268073+60+15; production: ≧7 days) | PASS | 085b1cc0e916685cd4ba11939561998564aae468696392b5e6827cc7d348a0e2 | https://stellar.expert/explorer/testnet/tx/085b1cc0e916685cd4ba11939561998564aae468696392b5e6827cc7d348a0e2 | step 7c |
| under-cap Strict spend with ML-DSA-44 (slot=2) | PASS — ML-DSA-44 satisfies Strict spend | 4b94fa3be17851e218b0daa8ddb67e558a7251ba0136bf1a424a8aa810ce01c3 | https://stellar.expert/explorer/testnet/tx/4b94fa3be17851e218b0daa8ddb67e558a7251ba0136bf1a424a8aa810ce01c3 | step 7d |
| under-cap Strict spend with ML-DSA-87 (slot=3) | PASS — ML-DSA-87 satisfies Strict spend | 14fd61e7a8b95039efdcb8684819bb907ae412003f301d9260981f859143bc13 | https://stellar.expert/explorer/testnet/tx/14fd61e7a8b95039efdcb8684819bb907ae412003f301d9260981f859143bc13 | step 7e |
| arm_deadline past (deadline beats — vault in Strict mode) | PASS — arm at step 7c, deadline passed, Strict mode active | 085b1cc0e916685cd4ba11939561998564aae468696392b5e6827cc7d348a0e2 | https://stellar.expert/explorer/testnet/tx/085b1cc0e916685cd4ba11939561998564aae468696392b5e6827cc7d348a0e2 | step 8 |
| post-deadline Ed25519-alone rejected (Strict mode) [on-chain trap] | TRAP FAILED on-chain (expected — Ed25519 alone rejected in Strict mode) | created_at: 1797268218 | sim_diag: HostError: Error(WasmVm, InvalidAction) | diag: HostError: Error(WasmVm, InvalidAction) | 506a03614433ef9eacebe566bf4f4ef776187457310452bf180d303f5c994a91 | https://stellar.expert/explorer/testnet/tx/506a03614433ef9eacebe566bf4f4ef776187457310452bf180d303f5c994a91 | step 9 |
| post-deadline ML-DSA-65 spend succeeds (Strict mode, slot=1) | PASS — ML-DSA-65 satisfies Strict spend | 32962911c48d0d434d496334fd33a22161b1680e0a25bb91d8b4c941a08cc584 | https://stellar.expert/explorer/testnet/tx/32962911c48d0d434d496334fd33a22161b1680e0a25bb91d8b4c941a08cc584 | step 10 |
| anchor_passport (SHA-256 of canonical passport JSON) | PASS — digest fc1eb87fdfc694d0... anchored on-chain | 3c199b780cbba9da8469d6afe50461ec968c16922658d6370b8faa63ef436d57 | https://stellar.expert/explorer/testnet/tx/3c199b780cbba9da8469d6afe50461ec968c16922658d6370b8faa63ef436d57 | step 12 |
| add second ML-DSA-65 slot (id=4) | PASS | 20958da80b7e09b263af169f00055e5f7826936e24666c92a4983ae45f436a8f | https://stellar.expert/explorer/testnet/tx/20958da80b7e09b263af169f00055e5f7826936e24666c92a4983ae45f436a8f | step 11a |
| initiate_rotation | PASS | af4fb01d4a409976d17478762e43e66af69a23a508186e020d9ff132f576c0df | https://stellar.expert/explorer/testnet/tx/af4fb01d4a409976d17478762e43e66af69a23a508186e020d9ff132f576c0df | step 11b |
| complete_rotation early | TRAP TooEarly (expected) | — | — | step 11c |
| complete_rotation after timelock | PASS rotation_done | c72dfffa8242eb519fa68c566c2b72a83fa07856a8c232b159285766d1439e87 | https://stellar.expert/explorer/testnet/tx/c72dfffa8242eb519fa68c566c2b72a83fa07856a8c232b159285766d1439e87 | step 11d |
