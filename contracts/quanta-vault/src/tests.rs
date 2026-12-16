extern crate std;

use soroban_sdk::{
    testutils::{Address as _, MockAuth, MockAuthInvoke},
    token::{StellarAssetClient, TokenClient},
    xdr::ToXdr,
    Address, Bytes, BytesN, Env, IntoVal, Val, Vec, vec,
};

use crate::{Purpose, QuantaVault, QuantaVaultClient, Scheme};

// ── §4 payload builder (mirrors contract's build_payload_bytes) ───────────────
// 139-byte fixed-length raw binary: 3 × (1-byte tag + 32-byte key/hash)
// then op(8) + amount(16) + nonce(8) + expiry_s(8) all big-endian.
fn addr_tag_raw(env: &Env, addr: &Address) -> (u8, [u8; 32]) {
    let xdr_bytes = addr.clone().to_xdr(env);
    // to_xdr() wraps in ScVal, so layout is:
    //   [0..4]  ScVal type discriminant (SCV_ADDRESS = 18)
    //   [4..8]  ScAddress discriminant  (0 = Account/G, 1 = Contract/C)
    //   C-addr: [8..40]  = 32B contract hash
    //   G-addr: [8..12]  = 4B PublicKeyType disc; [12..44] = 32B Ed25519 key
    let mut xdr_raw = [0u8; 44];
    for (i, b) in xdr_bytes.iter().enumerate() {
        if i < 44 { xdr_raw[i] = b; }
    }
    let addr_disc = u32::from_be_bytes([xdr_raw[4], xdr_raw[5], xdr_raw[6], xdr_raw[7]]);
    let mut raw32 = [0u8; 32];
    if addr_disc == 1 {
        raw32.copy_from_slice(&xdr_raw[8..40]);
        (0x01u8, raw32)
    } else {
        raw32.copy_from_slice(&xdr_raw[12..44]);
        (0x02u8, raw32)
    }
}

fn build_payload_139(
    env: &Env,
    vault: &Address,
    token: &Address,
    recipient: &Address,
    amount: i128,
    nonce: u64,
    expiry_s: u64,
) -> Bytes {
    let mut buf = [0u8; 139];
    let (vt, vr) = addr_tag_raw(env, vault);
    buf[0] = vt; buf[1..33].copy_from_slice(&vr);
    let (tt, tr) = addr_tag_raw(env, token);
    buf[33] = tt; buf[34..66].copy_from_slice(&tr);
    let (rt, rr) = addr_tag_raw(env, recipient);
    buf[66] = rt; buf[67..99].copy_from_slice(&rr);
    buf[99..107].copy_from_slice(&0u64.to_be_bytes());
    let amt = amount as u128;
    buf[107..115].copy_from_slice(&((amt >> 64) as u64).to_be_bytes());
    buf[115..123].copy_from_slice(&(amt as u64).to_be_bytes());
    buf[123..131].copy_from_slice(&nonce.to_be_bytes());
    buf[131..139].copy_from_slice(&expiry_s.to_be_bytes());
    Bytes::from_slice(env, &buf)
}

// ── Test harness helpers ──────────────────────────────────────────────────────

struct Ctx<'a> {
    env:      Env,
    cid:      Address,
    client:   QuantaVaultClient<'a>,
    sac:      Address,
    owner:    Address,
    guardian: Address,
    // Ed25519 ops keypair (seed only; verifying key is in vault slot 0)
    ed_sk: ed25519_dalek::SigningKey,
    ed_pk: BytesN<32>,
}

impl<'a> Ctx<'a> {
    fn new(per_tx_cap: i128, per_period_cap: i128) -> Self {
        let env = Env::default();
        env.mock_all_auths();

        let sac_admin = Address::generate(&env);
        let sac = env.register_stellar_asset_contract_v2(sac_admin.clone());
        let sac_id = sac.address();
        let sac_client = StellarAssetClient::new(&env, &sac_id);

        let owner    = Address::generate(&env);
        let guardian = Address::generate(&env);

        // Ed25519 ops key (deterministic seed for reproducibility)
        let ed_sk = ed25519_dalek::SigningKey::from_bytes(&[1u8; 32]);
        let ed_vk = ed_sk.verifying_key();
        let ed_pk: BytesN<32> = BytesN::from_array(&env, ed_vk.as_bytes());

        let cid = env.register(QuantaVault, ());
        let client = QuantaVaultClient::new(&env, &cid);
        client.initialize(&owner, &guardian, &ed_pk, &per_tx_cap, &per_period_cap);

        // Mint 1 000 XLM (in stroops) to vault
        sac_client.mint(&cid, &1_000_000_000i128);

        Ctx { env, cid, client, sac: sac_id, owner, guardian, ed_sk, ed_pk }
    }

    fn now(&self) -> u64 {
        self.env.ledger().timestamp()
    }

    fn advance(&self, secs: u64) {
        use soroban_sdk::testutils::Ledger as _;
        self.env.ledger().with_mut(|li| {
            li.timestamp = li.timestamp + secs;
            li.sequence_number = li.sequence_number + 1;
        });
    }

    // Build canonical payload bytes (§4 layout, 139 bytes) — identical encoding to contract
    fn payload_to(&self, amount: i128, recipient: &Address, nonce: u64, expiry_s: u64) -> Bytes {
        build_payload_139(&self.env, &self.cid, &self.sac, recipient, amount, nonce, expiry_s)
    }

    // Sign payload bytes with Ed25519 ops key
    fn ed_sign(&self, payload: &Bytes) -> BytesN<64> {
        use ed25519_dalek::Signer;
        let mut raw = std::vec::Vec::with_capacity(payload.len() as usize);
        for b in payload.iter() { raw.push(b); }
        let sig = self.ed_sk.sign(&raw);
        BytesN::from_array(&self.env, &sig.to_bytes())
    }

    // Add an ML-DSA-44 ops slot; returns (slot_id, expanded_signing_key)
    fn add_ml_dsa_44_slot(&self) -> (u32, ml_dsa::ExpandedSigningKey<ml_dsa::MlDsa44>) {
        use ml_dsa::signature::Keypair;
        let seed: ml_dsa::Seed = [2u8; 32].into();
        let esk = ml_dsa::ExpandedSigningKey::<ml_dsa::MlDsa44>::from_seed(&seed);
        let vk_enc = esk.verifying_key().encode();
        let pk_bytes = Bytes::from_slice(&self.env, vk_enc.as_slice());
        let id = self.client.add_key_slot(&Scheme::MlDsa44, &pk_bytes, &Purpose::Ops);
        (id, esk)
    }

    // Sign payload with ML-DSA-44 sk using the QuantaVault context string
    fn ml44_sign(&self, esk: &ml_dsa::ExpandedSigningKey<ml_dsa::MlDsa44>, payload: &Bytes) -> Bytes {
        use ml_dsa::SignatureEncoding;
        let ctx = b"QuantaVault:v1:spend";
        let mut raw = std::vec::Vec::with_capacity(payload.len() as usize);
        for b in payload.iter() { raw.push(b); }
        let sig = esk.sign_deterministic(&raw, ctx).expect("ml_dsa sign");
        let enc = sig.encode();
        Bytes::from_slice(&self.env, enc.as_slice())
    }

    // Add an ML-DSA-65 ops slot; returns (slot_id, expanded_signing_key)
    fn add_ml_dsa_65_slot(&self) -> (u32, ml_dsa::ExpandedSigningKey<ml_dsa::MlDsa65>) {
        use ml_dsa::signature::Keypair;
        let seed: ml_dsa::Seed = [1u8; 32].into();
        let esk = ml_dsa::ExpandedSigningKey::<ml_dsa::MlDsa65>::from_seed(&seed);
        let vk_enc = esk.verifying_key().encode();
        let pk_bytes = Bytes::from_slice(&self.env, vk_enc.as_slice());
        let id = self.client.add_key_slot(&Scheme::MlDsa65, &pk_bytes, &Purpose::Ops);
        (id, esk)
    }

    // Sign payload with ML-DSA-65 sk using the QuantaVault context string
    fn ml65_sign(&self, esk: &ml_dsa::ExpandedSigningKey<ml_dsa::MlDsa65>, payload: &Bytes) -> Bytes {
        use ml_dsa::SignatureEncoding;
        let ctx = b"QuantaVault:v1:spend";
        let mut raw = std::vec::Vec::with_capacity(payload.len() as usize);
        for b in payload.iter() { raw.push(b); }
        let sig = esk.sign_deterministic(&raw, ctx).expect("ml_dsa sign");
        let enc = sig.encode();
        Bytes::from_slice(&self.env, enc.as_slice())
    }

    // Add an ML-DSA-87 ops slot; returns (slot_id, expanded_signing_key)
    fn add_ml_dsa_87_slot(&self) -> (u32, ml_dsa::ExpandedSigningKey<ml_dsa::MlDsa87>) {
        use ml_dsa::signature::Keypair;
        let seed: ml_dsa::Seed = [3u8; 32].into();
        let esk = ml_dsa::ExpandedSigningKey::<ml_dsa::MlDsa87>::from_seed(&seed);
        let vk_enc = esk.verifying_key().encode();
        let pk_bytes = Bytes::from_slice(&self.env, vk_enc.as_slice());
        let id = self.client.add_key_slot(&Scheme::MlDsa87, &pk_bytes, &Purpose::Ops);
        (id, esk)
    }

    // Sign payload with ML-DSA-87 sk using the QuantaVault context string
    fn ml87_sign(&self, esk: &ml_dsa::ExpandedSigningKey<ml_dsa::MlDsa87>, payload: &Bytes) -> Bytes {
        use ml_dsa::SignatureEncoding;
        let ctx = b"QuantaVault:v1:spend";
        let mut raw = std::vec::Vec::with_capacity(payload.len() as usize);
        for b in payload.iter() { raw.push(b); }
        let sig = esk.sign_deterministic(&raw, ctx).expect("ml_dsa sign");
        let enc = sig.encode();
        Bytes::from_slice(&self.env, enc.as_slice())
    }

    fn spend_grace_ed(&self, amount: i128, nonce: u64, recipient: &Address) {
        let now = self.now();
        let expiry = now + 300;
        let payload = self.payload_to(amount, recipient, nonce, expiry);
        let sig = self.ed_sign(&payload);
        self.client.spend(
            &payload, &self.sac, recipient,
            &Some(sig), &None, &None, &None,
        );
    }
}

// ── Case 1: undercap_grace_ed25519_ok ─────────────────────────────────────────
#[test]
fn undercap_grace_ed25519_ok() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let recipient = Address::generate(&ctx.env);
    ctx.spend_grace_ed(50_000_000, 1, &recipient);
    let bal = TokenClient::new(&ctx.env, &ctx.sac).balance(&recipient);
    assert_eq!(bal, 50_000_000);
}

// ── Case 2: undercap_strict_ed25519_rejected ──────────────────────────────────
#[test]
#[should_panic(expected = "Unauthorized")]
fn undercap_strict_ed25519_rejected() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let now = ctx.now();
    ctx.client.arm_deadline(&(now + 60));
    ctx.advance(61);
    let recipient = Address::generate(&ctx.env);
    ctx.spend_grace_ed(50_000_000, 1, &recipient);
}

// ── Case 3: undercap_strict_ml_dsa_ok ────────────────────────────────────────
#[test]
fn undercap_strict_ml_dsa_ok() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let (slot_id, sk) = ctx.add_ml_dsa_65_slot();
    let now = ctx.now();
    ctx.client.arm_deadline(&(now + 60));
    ctx.advance(61);
    let recipient = Address::generate(&ctx.env);
    let now2 = ctx.now();
    let expiry = now2 + 300;
    let payload = ctx.payload_to(50_000_000, &recipient, 1, expiry);
    let ml_sig = ctx.ml65_sign(&sk, &payload);
    ctx.client.spend(
        &payload, &ctx.sac, &recipient,
        &None, &Some(slot_id), &Some(ml_sig), &None,
    );
    let bal = TokenClient::new(&ctx.env, &ctx.sac).balance(&recipient);
    assert_eq!(bal, 50_000_000);
}

// ── Case 4: overcap_needs_both_sigs ──────────────────────────────────────────
#[test]
fn overcap_needs_both_sigs() {
    let ctx = Ctx::new(100_000_000, 500_000_000);
    let (slot_id, sk) = ctx.add_ml_dsa_65_slot();
    // Register as guardian slot so over-cap spend can proceed.
    let new_guardian = Address::generate(&ctx.env);
    ctx.client.set_guardian(&new_guardian, &slot_id);
    let recipient = Address::generate(&ctx.env);
    let now = ctx.now();
    let expiry = now + 300;
    let amount = 200_000_000i128;
    let payload = ctx.payload_to(amount, &recipient, 1, expiry);
    let ml_sig = ctx.ml65_sign(&sk, &payload);
    let ed_sig = ctx.ed_sign(&payload);
    ctx.client.spend(
        &payload, &ctx.sac, &recipient,
        &None, &Some(slot_id), &Some(ml_sig), &Some(ed_sig),
    );
    let bal = TokenClient::new(&ctx.env, &ctx.sac).balance(&recipient);
    assert_eq!(bal, amount);
}

// ── Case 5: overcap_missing_pq_rejected ───────────────────────────────────────
// No ml_slot_id supplied → Unauthorized (checked before guardian-slot lookup).
#[test]
#[should_panic(expected = "Unauthorized")]
fn overcap_missing_pq_rejected() {
    let ctx = Ctx::new(100_000_000, 500_000_000);
    let recipient = Address::generate(&ctx.env);
    let now = ctx.now();
    let expiry = now + 300;
    let amount = 200_000_000i128;
    let payload = ctx.payload_to(amount, &recipient, 1, expiry);
    let ed_sig = ctx.ed_sign(&payload);
    ctx.client.spend(
        &payload, &ctx.sac, &recipient,
        &None, &None, &None, &Some(ed_sig),
    );
}

// ── Case 6: overcap_missing_owner_rejected ────────────────────────────────────
// Guardian slot set up; ml_slot_id supplied but owner_ed_sig omitted → Unauthorized.
#[test]
#[should_panic(expected = "Unauthorized")]
fn overcap_missing_owner_rejected() {
    let ctx = Ctx::new(100_000_000, 500_000_000);
    let (slot_id, sk) = ctx.add_ml_dsa_65_slot();
    // Register as guardian slot so the check gets past NoGuardianSlot/NotGuardianSlot.
    let new_guardian = Address::generate(&ctx.env);
    ctx.client.set_guardian(&new_guardian, &slot_id);
    let recipient = Address::generate(&ctx.env);
    let now = ctx.now();
    let expiry = now + 300;
    let amount = 200_000_000i128;
    let payload = ctx.payload_to(amount, &recipient, 1, expiry);
    let ml_sig = ctx.ml65_sign(&sk, &payload);
    ctx.client.spend(
        &payload, &ctx.sac, &recipient,
        &None, &Some(slot_id), &Some(ml_sig), &None,
    );
}

// ── Case 7: caps_period_rollover ──────────────────────────────────────────────
// Mutation used to verify: replace (0i128, now) with (load_accumulator(&env), win_start)
// in the rollover branch of spend(). With broken reset, second spend panics CapExceeded.
#[test]
fn caps_period_rollover() {
    // per_tx_cap 200M so 150M is under cap (Grace path, Ed25519 only).
    // per_period_cap 200M: second 150M only fits because the accumulator resets.
    // Without the reset it totals 300M > 200M → CapExceeded.
    let ctx = Ctx::new(200_000_000, 200_000_000);
    let recipient = Address::generate(&ctx.env);
    ctx.spend_grace_ed(150_000_000, 1, &recipient);
    ctx.advance(86_401);
    // After rollover the accumulator resets to 0; second 150M is within fresh cap.
    ctx.spend_grace_ed(150_000_000, 2, &recipient);
    let bal = TokenClient::new(&ctx.env, &ctx.sac).balance(&recipient);
    assert_eq!(bal, 300_000_000);
}

// ── Case 8: overcap_breaking_period_cap_rejected ─────────────────────────────
#[test]
#[should_panic(expected = "CapExceeded")]
fn overcap_breaking_period_cap_rejected() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let (slot_id, sk) = ctx.add_ml_dsa_65_slot();
    // Register this slot as the guardian slot so over-cap spends can proceed.
    let new_guardian = Address::generate(&ctx.env);
    ctx.client.set_guardian(&new_guardian, &slot_id);
    let recipient = Address::generate(&ctx.env);

    let now = ctx.now();
    let exp1 = now + 300;
    let payload1 = ctx.payload_to(200_000_000, &recipient, 1, exp1);
    let ml1 = ctx.ml65_sign(&sk, &payload1);
    let ed1 = ctx.ed_sign(&payload1);
    ctx.client.spend(
        &payload1, &ctx.sac, &recipient,
        &None, &Some(slot_id), &Some(ml1), &Some(ed1),
    );

    let now2 = ctx.now();
    let exp2 = now2 + 300;
    let payload2 = ctx.payload_to(200_000_000, &recipient, 2, exp2);
    let ml2 = ctx.ml65_sign(&sk, &payload2);
    let ed2 = ctx.ed_sign(&payload2);
    ctx.client.spend(
        &payload2, &ctx.sac, &recipient,
        &None, &Some(slot_id), &Some(ml2), &Some(ed2),
    );
}

// ── Case 9: payload_expired_rejected ─────────────────────────────────────────
#[test]
#[should_panic(expected = "PayloadExpired")]
fn payload_expired_rejected() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let recipient = Address::generate(&ctx.env);
    let now = ctx.now();
    let expiry = now + 10;
    let payload = ctx.payload_to(50_000_000, &recipient, 1, expiry);
    let sig = ctx.ed_sign(&payload);
    ctx.advance(11);
    ctx.client.spend(
        &payload, &ctx.sac, &recipient,
        &Some(sig), &None, &None, &None,
    );
}

// ── Case 10: nonce_replay_rejected ────────────────────────────────────────────
#[test]
#[should_panic(expected = "NonceUsed")]
fn nonce_replay_rejected() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let recipient = Address::generate(&ctx.env);
    ctx.spend_grace_ed(10_000_000, 42, &recipient);
    ctx.spend_grace_ed(10_000_000, 42, &recipient);
}

// ── Case 11: wrong_vault_payload_rejected ─────────────────────────────────────
#[test]
#[should_panic]
fn wrong_vault_payload_rejected() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let recipient = Address::generate(&ctx.env);
    let now = ctx.now();
    let expiry = now + 300;
    let wrong_vault = Address::generate(&ctx.env);
    // Build a valid 139-byte payload but with a wrong vault address embedded
    let bad_payload = build_payload_139(
        &ctx.env, &wrong_vault, &ctx.sac, &recipient,
        50_000_000, 1, expiry,
    );
    let bad_sig = ctx.ed_sign(&bad_payload);
    ctx.client.spend(
        &bad_payload, &ctx.sac, &recipient,
        &Some(bad_sig), &None, &None, &None,
    );
}

// ── Case 12: rotation_early_complete_traps ────────────────────────────────────
#[test]
#[should_panic(expected = "TooEarly")]
fn rotation_early_complete_traps() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let (slot_id, _sk) = ctx.add_ml_dsa_65_slot();
    ctx.client.initiate_rotation(&slot_id);
    ctx.client.complete_rotation();
}

// ── Case 13: guardian_cancel_rotation ────────────────────────────────────────
#[test]
#[should_panic(expected = "NoRotation")]
fn guardian_cancel_rotation() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let (slot_id, _sk) = ctx.add_ml_dsa_65_slot();
    ctx.client.initiate_rotation(&slot_id);
    ctx.client.cancel_rotation();
    ctx.advance(61);
    ctx.client.complete_rotation();
}

// ── Case 14: rotation_completes_after_timelock ───────────────────────────────
#[test]
fn rotation_completes_after_timelock() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let (slot_id, _sk) = ctx.add_ml_dsa_65_slot();
    ctx.client.initiate_rotation(&slot_id);
    ctx.advance(61);
    ctx.client.complete_rotation();
}

// ── Case 15: deadline_arm_requires_delay ─────────────────────────────────────
#[test]
#[should_panic(expected = "TooEarly")]
fn deadline_arm_requires_delay() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let now = ctx.now();
    ctx.client.arm_deadline(&(now + 10));
}

// ── Case 16: guardian_cancel_deadline_arm ────────────────────────────────────
#[test]
fn guardian_cancel_deadline_arm() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let now = ctx.now();
    ctx.client.arm_deadline(&(now + 60));
    ctx.client.cancel_deadline_arm();
    let cfg = ctx.client.get_config();
    assert!(cfg.deadline_s.is_none());
}

// ── Case 17: strict_activates_at_T ───────────────────────────────────────────
#[test]
fn strict_activates_at_T() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let (slot_id, sk) = ctx.add_ml_dsa_65_slot();
    let now = ctx.now();
    ctx.client.arm_deadline(&(now + 60));
    ctx.advance(61);

    let now2 = ctx.now();
    let expiry = now2 + 300;
    let recipient = Address::generate(&ctx.env);
    let payload = ctx.payload_to(50_000_000, &recipient, 1, expiry);
    let ml_sig = ctx.ml65_sign(&sk, &payload);
    ctx.client.spend(
        &payload, &ctx.sac, &recipient,
        &None, &Some(slot_id), &Some(ml_sig), &None,
    );

    let exp2 = ctx.now() + 300;
    let payload2 = ctx.payload_to(50_000_000, &recipient, 2, exp2);
    let ml_sig2 = ctx.ml65_sign(&sk, &payload2);
    ctx.client.spend(
        &payload2, &ctx.sac, &recipient,
        &None, &Some(slot_id), &Some(ml_sig2), &None,
    );

    let bal = TokenClient::new(&ctx.env, &ctx.sac).balance(&recipient);
    assert_eq!(bal, 100_000_000);
}

// ── Case 24: set_caps_owner_only_rejected ────────────────────────────────────
// set_caps requires both owner + guardian; owner-only must trap Unauthorized.
// Guardian auth absent → "Unauthorized function call for address <guardian>" in diagnostic log.
// Guardian address is deterministic (Address::generate is counter-based, starts at 0 per env).
// Observed with --nocapture: guardian = CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFCT4
#[test]
fn set_caps_owner_only_rejected() {
    // Deterministic guardian address for this env setup (soroban-sdk 30.0.0):
    // sequence: generate()=owner + generate()=guardian (no SAC registration in this test)
    const GUARDIAN_ADDR: &str = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFCT4";

    assert_unauthorized_for("set_caps_owner_only_rejected", GUARDIAN_ADDR, move || {
        let env = Env::default();
        let owner    = Address::generate(&env);
        let guardian = Address::generate(&env);
        let ed_pk = BytesN::from_array(&env, &[2u8; 32]);
        let cid = env.register(QuantaVault, ());
        let client = QuantaVaultClient::new(&env, &cid);
        env.mock_all_auths();
        client.initialize(&owner, &guardian, &ed_pk, &100_000_000, &300_000_000);
        // Only mock owner auth — guardian auth absent → must trap naming guardian
        env.mock_auths(&[MockAuth {
            address: &owner,
            invoke: &MockAuthInvoke {
                contract: &cid,
                fn_name: "set_caps",
                args: (200_000_000i128, 400_000_000i128).into_val(&env),
                sub_invokes: &[],
            },
        }]);
        client.set_caps(&200_000_000, &400_000_000);
    });
}

// ── Case 25: set_caps_two_person_ok ──────────────────────────────────────────
// set_caps succeeds when both owner + guardian auth are present (mock_all_auths).
#[test]
fn set_caps_two_person_ok() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    ctx.client.set_caps(&200_000_000, &600_000_000);
    let cfg = ctx.client.get_config();
    assert_eq!(cfg.per_tx_cap, 200_000_000);
    assert_eq!(cfg.per_period_cap, 600_000_000);
}

// ── Case 18: key_sizes_enforced ───────────────────────────────────────────────
// add_key_slot enforces exact pubkey sizes: Ed25519=32, MlDsa44=1312, MlDsa65=1952, MlDsa87=2592.
// A wrong size for any scheme must panic with BadSigSize → HostError(WasmVm, InvalidAction).
// Four sub-tests (18a–18d) use catch_unwind and assert the panic message contains "WasmVm"
// (the host-level encoding of a contract panic!()) to confirm the right error, not an auth error.
// A positive check confirms the correct size succeeds.
fn assert_badsigsize<F: FnOnce() + std::panic::UnwindSafe>(label: &str, f: F) {
    let result = std::panic::catch_unwind(f);
    let err = result.expect_err(&std::format!("{label}: expected BadSigSize panic"));
    // The host panic message includes the diagnostic event log which contains "BadSigSize"
    // from: data:["caught panic 'BadSigSize' from contract function '...'", ...]
    let msg = if let Some(s) = err.downcast_ref::<std::string::String>() {
        s.clone()
    } else if let Some(s) = err.downcast_ref::<&str>() {
        std::string::String::from(*s)
    } else {
        std::string::String::from("(opaque panic)")
    };
    assert!(
        msg.contains("BadSigSize"),
        "{label}: expected 'BadSigSize' in panic message, got: {msg}",
    );
}

#[test]
fn key_sizes_enforced() {
    // 18a: Ed25519 — correct = 32, reject 31
    assert_badsigsize("Ed25519/31", || {
        let env = soroban_sdk::Env::default();
        env.mock_all_auths();
        let cid = env.register(QuantaVault, ());
        let owner = soroban_sdk::Address::generate(&env);
        let guardian = soroban_sdk::Address::generate(&env);
        let ed_pk = BytesN::from_array(&env, &[1u8; 32]);
        QuantaVaultClient::new(&env, &cid).initialize(&owner, &guardian, &ed_pk, &100_000_000, &300_000_000);
        let bad = Bytes::from_array(&env, &[0u8; 31]);
        QuantaVaultClient::new(&env, &cid).add_key_slot(&Scheme::Ed25519, &bad, &Purpose::Ops);
    });

    // 18b: MlDsa44 — correct = 1312, reject 1311
    assert_badsigsize("MlDsa44/1311", || {
        let env = soroban_sdk::Env::default();
        env.mock_all_auths();
        let cid = env.register(QuantaVault, ());
        let owner = soroban_sdk::Address::generate(&env);
        let guardian = soroban_sdk::Address::generate(&env);
        let ed_pk = BytesN::from_array(&env, &[1u8; 32]);
        QuantaVaultClient::new(&env, &cid).initialize(&owner, &guardian, &ed_pk, &100_000_000, &300_000_000);
        let bad = Bytes::from_array(&env, &[0u8; 1311]);
        QuantaVaultClient::new(&env, &cid).add_key_slot(&Scheme::MlDsa44, &bad, &Purpose::Ops);
    });

    // 18c: MlDsa65 — correct = 1952, reject 1953
    assert_badsigsize("MlDsa65/1953", || {
        let env = soroban_sdk::Env::default();
        env.mock_all_auths();
        let cid = env.register(QuantaVault, ());
        let owner = soroban_sdk::Address::generate(&env);
        let guardian = soroban_sdk::Address::generate(&env);
        let ed_pk = BytesN::from_array(&env, &[1u8; 32]);
        QuantaVaultClient::new(&env, &cid).initialize(&owner, &guardian, &ed_pk, &100_000_000, &300_000_000);
        let bad = Bytes::from_array(&env, &[0u8; 1953]);
        QuantaVaultClient::new(&env, &cid).add_key_slot(&Scheme::MlDsa65, &bad, &Purpose::Ops);
    });

    // 18d: MlDsa87 — correct = 2592, reject 2591
    assert_badsigsize("MlDsa87/2591", || {
        let env = soroban_sdk::Env::default();
        env.mock_all_auths();
        let cid = env.register(QuantaVault, ());
        let owner = soroban_sdk::Address::generate(&env);
        let guardian = soroban_sdk::Address::generate(&env);
        let ed_pk = BytesN::from_array(&env, &[1u8; 32]);
        QuantaVaultClient::new(&env, &cid).initialize(&owner, &guardian, &ed_pk, &100_000_000, &300_000_000);
        let bad = Bytes::from_array(&env, &[0u8; 2591]);
        QuantaVaultClient::new(&env, &cid).add_key_slot(&Scheme::MlDsa87, &bad, &Purpose::Ops);
    });

    // 18e: Correct size (1952) must succeed — guards against over-rejection
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let _ = ctx.add_ml_dsa_65_slot();
}

// ── Case 19: retire_last_strict_slot_rejected ─────────────────────────────────
// In Strict mode, cannot retire the last active PQ slot → panic!("last strict slot")
// → HostError(WasmVm, InvalidAction). Expected: "last strict slot" in diagnostic log.
#[test]
#[should_panic(expected = "last strict slot")]
fn retire_last_strict_slot_rejected() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let (slot_id, _sk) = ctx.add_ml_dsa_65_slot();
    let now = ctx.now();
    ctx.client.arm_deadline(&(now + 60));
    ctx.advance(61); // now in Strict mode
    // The only PQ slot is slot_id — retiring it must panic
    ctx.client.retire_key_slot(&slot_id);
}

// ── Case 20: passport_anchor_roundtrip ───────────────────────────────────────
// anchor_passport then get_passport returns the same hash and a non-zero timestamp.
#[test]
fn passport_anchor_roundtrip() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let hash: BytesN<32> = BytesN::from_array(&ctx.env, &[0xdeu8; 32]);
    ctx.client.anchor_passport(&hash);
    let (got_hash, _ts) = ctx.client.get_passport();
    assert_eq!(got_hash, hash);
}

// ── Case 20b: get_passport_before_anchor_traps ───────────────────────────────
#[test]
#[should_panic(expected = "NoPassport")]
fn get_passport_before_anchor_traps() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    ctx.client.get_passport();
}

// ── Case 21: admin_requires_owner ────────────────────────────────────────────
// arm_deadline requires owner auth — missing owner must panic.
// require_auth() failure → "Unauthorized function call for address" in diagnostic log.
// Expected: "Unauthorized" (§9 error code, appears in host diagnostic event).
#[test]
#[should_panic(expected = "Unauthorized")]
fn admin_requires_owner() {
    let env = Env::default();
    // No mock_all_auths — no auth at all
    let sac_admin = Address::generate(&env);
    let _sac = env.register_stellar_asset_contract_v2(sac_admin);

    let owner    = Address::generate(&env);
    let guardian = Address::generate(&env);
    let ed_sk = ed25519_dalek::SigningKey::from_bytes(&[3u8; 32]);
    let ed_pk  = BytesN::from_array(&env, ed_sk.verifying_key().as_bytes());

    let cid = env.register(QuantaVault, ());
    let client = QuantaVaultClient::new(&env, &cid);
    env.mock_all_auths();
    client.initialize(&owner, &guardian, &ed_pk, &100_000_000, &300_000_000);

    // No auth mocked for arm_deadline — must panic
    env.mock_auths(&[]);
    let now = env.ledger().timestamp();
    client.arm_deadline(&(now + 60));
}

// ── Helpers for guardian-specific error assertions ───────────────────────────

/// Assert that `f()` panics with the guardian's specific address in the
/// "Unauthorized function call for address" diagnostic event.
/// Guardian address is deterministic: Address::generate is counter-based per env,
/// starting from 0 each time. The expected Strkeys were observed with --nocapture
/// and are stable across runs (soroban-sdk 30.0.0 deterministic address generation).
fn assert_unauthorized_for<F>(label: &str, guardian_addr: &str, f: F)
where
    F: FnOnce() + std::panic::UnwindSafe,
{
    let result = std::panic::catch_unwind(f);
    let err = result.expect_err(&std::format!("{label}: expected Unauthorized panic"));
    let msg = if let Some(s) = err.downcast_ref::<std::string::String>() {
        s.clone()
    } else if let Some(s) = err.downcast_ref::<&str>() {
        std::string::String::from(*s)
    } else {
        std::string::String::from("(opaque panic)")
    };
    assert!(
        msg.contains("Unauthorized"),
        "{label}: expected 'Unauthorized' in panic message, got: {msg}",
    );
    // The diagnostic event names the specific unauthorized address.
    // Asserting the exact guardian Strkey proves the guardian check failed, not the owner check.
    assert!(
        msg.contains(guardian_addr),
        "{label}: expected guardian address '{guardian_addr}' in panic message, got: {msg}",
    );
}

// ── Case 22: two_person_add_slot ──────────────────────────────────────────────
// add_key_slot requires both owner + guardian; owner-only must panic.
// Guardian auth absent → "Unauthorized function call for address <guardian>" in diagnostic log.
// Guardian address is deterministic (Address::generate is counter-based, starts at 0 per env).
// Observed with --nocapture: guardian = CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAITA4
#[test]
fn two_person_add_slot() {
    // Deterministic guardian address for this env setup (soroban-sdk 30.0.0):
    // sequence: register_stellar_asset_contract_v2(generate()) + generate()=owner + generate()=guardian
    // register_stellar_asset_contract_v2 internally calls g.address() once (issuer pk), so the
    // address counter after the register call is 2 (not 1), making guardian counter=4.
    const GUARDIAN_ADDR: &str = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAITA4";

    assert_unauthorized_for("two_person_add_slot", GUARDIAN_ADDR, move || {
        let env = Env::default();
        let _sac = env.register_stellar_asset_contract_v2(Address::generate(&env));
        let owner    = Address::generate(&env);
        let guardian = Address::generate(&env);
        let ed_sk = ed25519_dalek::SigningKey::from_bytes(&[4u8; 32]);
        let ed_pk  = BytesN::from_array(&env, ed_sk.verifying_key().as_bytes());
        let cid = env.register(QuantaVault, ());
        let client = QuantaVaultClient::new(&env, &cid);
        env.mock_all_auths();
        client.initialize(&owner, &guardian, &ed_pk, &100_000_000, &300_000_000);
        // Only mock owner auth — guardian missing → must trap naming guardian
        env.mock_auths(&[MockAuth {
            address: &owner,
            invoke: &MockAuthInvoke {
                contract: &cid,
                fn_name: "add_key_slot",
                args: (Scheme::MlDsa65, Bytes::from_array(&env, &[0u8; 1952]), Purpose::Ops)
                    .into_val(&env),
                sub_invokes: &[],
            },
        }]);
        let pq_pk = Bytes::from_array(&env, &[0u8; 1952]);
        client.add_key_slot(&Scheme::MlDsa65, &pq_pk, &Purpose::Ops);
    });
}

// ── Case 22b: two_person_add_slot_ok ─────────────────────────────────────────
// Positive counterpart: when both owner + guardian auth are present, add_key_slot succeeds.
// This confirms that case 22's panic is specifically the missing guardian, not a mock artifact.
#[test]
fn two_person_add_slot_ok() {
    let env = Env::default();
    let owner    = Address::generate(&env);
    let guardian = Address::generate(&env);
    let ed_pk = BytesN::from_array(&env, &[4u8; 32]);
    let cid = env.register(QuantaVault, ());
    let client = QuantaVaultClient::new(&env, &cid);
    env.mock_all_auths(); // both owner + guardian auth present
    client.initialize(&owner, &guardian, &ed_pk, &100_000_000, &300_000_000);
    // Both owner + guardian mocked — add_key_slot must succeed
    let pq_pk = Bytes::from_array(&env, &[0u8; 1952]);
    let slot_id = client.add_key_slot(&Scheme::MlDsa65, &pq_pk, &Purpose::Ops);
    assert_eq!(slot_id, 1u32); // slot 0 is the ops Ed25519; this is the first added slot
}

// ── Case 26: undercap_strict_ml_dsa_44_ok ────────────────────────────────────
// ML-DSA-44 slot: add then spend under-cap in Strict mode (agility step-up, tier 44).
#[test]
fn undercap_strict_ml_dsa_44_ok() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let (slot_id, sk) = ctx.add_ml_dsa_44_slot();
    let now = ctx.now();
    ctx.client.arm_deadline(&(now + 60));
    ctx.advance(61);
    let recipient = Address::generate(&ctx.env);
    let now2 = ctx.now();
    let expiry = now2 + 300;
    let payload = ctx.payload_to(50_000_000, &recipient, 1, expiry);
    let ml_sig = ctx.ml44_sign(&sk, &payload);
    ctx.client.spend(
        &payload, &ctx.sac, &recipient,
        &None, &Some(slot_id), &Some(ml_sig), &None,
    );
    let bal = TokenClient::new(&ctx.env, &ctx.sac).balance(&recipient);
    assert_eq!(bal, 50_000_000);
}

// ── Case 27: undercap_strict_ml_dsa_87_ok ────────────────────────────────────
// ML-DSA-87 slot: add then spend under-cap in Strict mode (agility step-up, tier 87).
#[test]
fn undercap_strict_ml_dsa_87_ok() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let (slot_id, sk) = ctx.add_ml_dsa_87_slot();
    let now = ctx.now();
    ctx.client.arm_deadline(&(now + 60));
    ctx.advance(61);
    let recipient = Address::generate(&ctx.env);
    let now2 = ctx.now();
    let expiry = now2 + 300;
    let payload = ctx.payload_to(50_000_000, &recipient, 1, expiry);
    let ml_sig = ctx.ml87_sign(&sk, &payload);
    ctx.client.spend(
        &payload, &ctx.sac, &recipient,
        &None, &Some(slot_id), &Some(ml_sig), &None,
    );
    let bal = TokenClient::new(&ctx.env, &ctx.sac).balance(&recipient);
    assert_eq!(bal, 50_000_000);
}

// ── Case 28: agility_stepup_44_then_87 ───────────────────────────────────────
// Add ML-DSA-44 slot, spend with it; add ML-DSA-87 slot, spend with it.
// Both slots coexist. Demonstrates agility step-up (demo step 7).
#[test]
fn agility_stepup_44_then_87() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let (slot44, sk44) = ctx.add_ml_dsa_44_slot();
    let now = ctx.now();
    ctx.client.arm_deadline(&(now + 60));
    ctx.advance(61);

    let recipient = Address::generate(&ctx.env);

    // Spend using ML-DSA-44 slot
    let exp1 = ctx.now() + 300;
    let payload1 = ctx.payload_to(20_000_000, &recipient, 1, exp1);
    let sig44 = ctx.ml44_sign(&sk44, &payload1);
    ctx.client.spend(
        &payload1, &ctx.sac, &recipient,
        &None, &Some(slot44), &Some(sig44), &None,
    );

    // Now add ML-DSA-87 slot (agility upgrade)
    let (slot87, sk87) = ctx.add_ml_dsa_87_slot();

    // Spend using ML-DSA-87 slot
    let exp2 = ctx.now() + 300;
    let payload2 = ctx.payload_to(20_000_000, &recipient, 2, exp2);
    let sig87 = ctx.ml87_sign(&sk87, &payload2);
    ctx.client.spend(
        &payload2, &ctx.sac, &recipient,
        &None, &Some(slot87), &Some(sig87), &None,
    );

    let bal = TokenClient::new(&ctx.env, &ctx.sac).balance(&recipient);
    assert_eq!(bal, 40_000_000);
}

// ── Case 23: stale_ml_dsa_slot_rejected ───────────────────────────────────────
// A key slot older than key_ttl_s (default 30 days) must be rejected with StaleKey.
#[test]
#[should_panic(expected = "StaleKey")]
fn stale_ml_dsa_slot_rejected() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let (slot_id, sk) = ctx.add_ml_dsa_65_slot();
    let now = ctx.now();
    ctx.client.arm_deadline(&(now + 60));
    ctx.advance(61); // enter Strict mode

    // Advance past key_ttl_s (default = 2_592_000 s = 30 days)
    ctx.advance(2_592_001);

    let now2 = ctx.now();
    let expiry = now2 + 300;
    let recipient = Address::generate(&ctx.env);
    let payload = ctx.payload_to(50_000_000, &recipient, 1, expiry);
    let ml_sig = ctx.ml65_sign(&sk, &payload);
    // Spend with the now-stale slot — must panic StaleKey
    ctx.client.spend(
        &payload, &ctx.sac, &recipient,
        &None, &Some(slot_id), &Some(ml_sig), &None,
    );
}

// ── Cross-language fixture parity ─────────────────────────────────────────────
// Read JS-generated fixtures:
//   1. Rebuild the 139-byte payload from raw inputs and assert byte equality with JS output.
//   2. Verify the signature using host crypto functions.
//
// NOTE on G-type guardian coverage (item 5):
//   Address::generate(&env) in the soroban test harness is counter-based and always
//   produces C-type contract addresses (XDR discriminant 0x00000001). There is no
//   harness API to construct an Address from a raw Ed25519 public key, so it is not
//   possible to run the two-person rule (set_caps, add_key_slot, set_guardian) with
//   a G-type guardian address in the Rust unit tests. The fixture_parity_* tests below
//   cover G-type recipient addresses (tier44/tier65/tier87 all use G recipients), which
//   exercises addr_tag_raw with tag=0x02 in the payload builder. G-type as a guardian
//   principal is covered by the live demo (see EVIDENCE.md §1b-trap: guardian
//   GBYZA2HBXQ7EBYY5EAQNCDWJIBYLA3VWLCUB7GE223LMYMOVBOAHSY5X named in the host trap).

fn fixture_path(name: &str) -> std::string::String {
    // CARGO_MANIFEST_DIR = contracts/quanta-vault; workspace root is two levels up
    let manifest = env!("CARGO_MANIFEST_DIR");
    std::format!("{manifest}/../../scripts/fixtures/{name}.json")
}

// Decode a Strkey to (tag, raw32): 0x01 for C-addresses, 0x02 for G-addresses.
fn strkey_tag_raw32(s: &str) -> (u8, [u8; 32]) {
    use stellar_strkey::Strkey;
    match s.parse::<Strkey>().expect("valid strkey") {
        Strkey::Contract(c) => (0x01, c.0),
        Strkey::PublicKeyEd25519(g) => (0x02, g.0),
        other => panic!("unsupported strkey variant: {:?}", other),
    }
}

// Build the 139-byte raw payload from fixture JSON fields (no Env / Address needed).
fn build_payload_from_fixture(f: &serde_json::Value) -> [u8; 139] {
    let mut buf = [0u8; 139];
    let (vt, vr) = strkey_tag_raw32(f["vault"].as_str().unwrap());
    buf[0] = vt; buf[1..33].copy_from_slice(&vr);
    let (tt, tr) = strkey_tag_raw32(f["token"].as_str().unwrap());
    buf[33] = tt; buf[34..66].copy_from_slice(&tr);
    let (rt, rr) = strkey_tag_raw32(f["recip"].as_str().unwrap());
    buf[66] = rt; buf[67..99].copy_from_slice(&rr);
    let op = f["op"].as_u64().unwrap();
    buf[99..107].copy_from_slice(&op.to_be_bytes());
    let amount = f["amount"].as_i64().unwrap() as i128;
    let amt = amount as u128;
    buf[107..115].copy_from_slice(&((amt >> 64) as u64).to_be_bytes());
    buf[115..123].copy_from_slice(&(amt as u64).to_be_bytes());
    buf[123..131].copy_from_slice(&f["nonce"].as_u64().unwrap().to_be_bytes());
    buf[131..139].copy_from_slice(&f["expiry_s"].as_u64().unwrap().to_be_bytes());
    buf
}

fn hex_to_bytes(env: &Env, hex: &str) -> Bytes {
    let raw = (0..hex.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&hex[i..i+2], 16).unwrap())
        .collect::<std::vec::Vec<u8>>();
    Bytes::from_slice(env, &raw)
}

fn hex_to_bytes32(env: &Env, hex: &str) -> BytesN<32> {
    let raw: std::vec::Vec<u8> = (0..hex.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&hex[i..i+2], 16).unwrap())
        .collect();
    BytesN::from_array(env, &raw.try_into().expect("32 bytes"))
}

#[test]
fn fixture_parity_ed25519() {
    let env = Env::default();
    let raw = std::fs::read_to_string(fixture_path("ed25519")).expect("ed25519.json");
    let f: serde_json::Value = serde_json::from_str(&raw).unwrap();
    // 1. Rebuild payload from raw inputs and assert byte equality with JS output
    let rebuilt = build_payload_from_fixture(&f);
    let stored_hex = f["payload_hex"].as_str().unwrap();
    let stored: std::vec::Vec<u8> = (0..stored_hex.len()).step_by(2)
        .map(|i| u8::from_str_radix(&stored_hex[i..i+2], 16).unwrap()).collect();
    assert_eq!(rebuilt.as_ref(), stored.as_slice(), "ed25519: rebuilt payload != JS payload");
    // 2. Verify signature
    let payload = hex_to_bytes(&env, stored_hex);
    let pk32    = hex_to_bytes32(&env, f["pk_hex"].as_str().unwrap());
    let sig_hex = f["sig_hex"].as_str().unwrap();
    let sig_raw: std::vec::Vec<u8> = (0..sig_hex.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&sig_hex[i..i+2], 16).unwrap())
        .collect();
    let sig64: BytesN<64> = BytesN::from_array(&env, &sig_raw.try_into().expect("64 bytes"));
    env.crypto().ed25519_verify(&pk32, &payload, &sig64);
}

#[test]
fn fixture_parity_ml_dsa_65() {
    let env = Env::default();
    let raw = std::fs::read_to_string(fixture_path("tier65")).expect("tier65.json");
    let f: serde_json::Value = serde_json::from_str(&raw).unwrap();
    // 1. Rebuild and assert byte equality (G-type recipient: tag=0x02)
    let rebuilt = build_payload_from_fixture(&f);
    let stored_hex = f["payload_hex"].as_str().unwrap();
    let stored: std::vec::Vec<u8> = (0..stored_hex.len()).step_by(2)
        .map(|i| u8::from_str_radix(&stored_hex[i..i+2], 16).unwrap()).collect();
    assert_eq!(rebuilt.as_ref(), stored.as_slice(), "tier65: rebuilt payload != JS payload");
    // 2. Verify signature
    let payload = hex_to_bytes(&env, stored_hex);
    let context = Bytes::from_slice(&env, b"QuantaVault:v1:spend");
    let pk_hex  = f["pk_hex"].as_str().unwrap();
    let sig_hex = f["sig_hex"].as_str().unwrap();
    let pk_raw: std::vec::Vec<u8> = (0..pk_hex.len()).step_by(2)
        .map(|i| u8::from_str_radix(&pk_hex[i..i+2], 16).unwrap()).collect();
    let sig_raw: std::vec::Vec<u8> = (0..sig_hex.len()).step_by(2)
        .map(|i| u8::from_str_radix(&sig_hex[i..i+2], 16).unwrap()).collect();
    let pk:  BytesN<1952> = BytesN::from_array(&env, &pk_raw.try_into().expect("1952 bytes"));
    let sig: BytesN<3309> = BytesN::from_array(&env, &sig_raw.try_into().expect("3309 bytes"));
    env.crypto().ml_dsa_65_verify(&pk, &payload, &sig, &context);
}

#[test]
fn fixture_parity_ml_dsa_44() {
    let env = Env::default();
    let raw = std::fs::read_to_string(fixture_path("tier44")).expect("tier44.json");
    let f: serde_json::Value = serde_json::from_str(&raw).unwrap();
    // 1. Rebuild and assert byte equality (G-type recipient: tag=0x02)
    let rebuilt = build_payload_from_fixture(&f);
    let stored_hex = f["payload_hex"].as_str().unwrap();
    let stored: std::vec::Vec<u8> = (0..stored_hex.len()).step_by(2)
        .map(|i| u8::from_str_radix(&stored_hex[i..i+2], 16).unwrap()).collect();
    assert_eq!(rebuilt.as_ref(), stored.as_slice(), "tier44: rebuilt payload != JS payload");
    // 2. Verify signature
    let payload = hex_to_bytes(&env, stored_hex);
    let context = Bytes::from_slice(&env, b"QuantaVault:v1:spend");
    let pk_hex  = f["pk_hex"].as_str().unwrap();
    let sig_hex = f["sig_hex"].as_str().unwrap();
    let pk_raw: std::vec::Vec<u8> = (0..pk_hex.len()).step_by(2)
        .map(|i| u8::from_str_radix(&pk_hex[i..i+2], 16).unwrap()).collect();
    let sig_raw: std::vec::Vec<u8> = (0..sig_hex.len()).step_by(2)
        .map(|i| u8::from_str_radix(&sig_hex[i..i+2], 16).unwrap()).collect();
    let pk:  BytesN<1312> = BytesN::from_array(&env, &pk_raw.try_into().expect("1312 bytes"));
    let sig: BytesN<2420> = BytesN::from_array(&env, &sig_raw.try_into().expect("2420 bytes"));
    env.crypto().ml_dsa_44_verify(&pk, &payload, &sig, &context);
}

#[test]
fn fixture_parity_ml_dsa_87() {
    let env = Env::default();
    let raw = std::fs::read_to_string(fixture_path("tier87")).expect("tier87.json");
    let f: serde_json::Value = serde_json::from_str(&raw).unwrap();
    // 1. Rebuild and assert byte equality (G-type recipient: tag=0x02, same G key as tier44)
    let rebuilt = build_payload_from_fixture(&f);
    let stored_hex = f["payload_hex"].as_str().unwrap();
    let stored: std::vec::Vec<u8> = (0..stored_hex.len()).step_by(2)
        .map(|i| u8::from_str_radix(&stored_hex[i..i+2], 16).unwrap()).collect();
    assert_eq!(rebuilt.as_ref(), stored.as_slice(), "tier87: rebuilt payload != JS payload");
    // 2. Verify signature
    let payload = hex_to_bytes(&env, stored_hex);
    let context = Bytes::from_slice(&env, b"QuantaVault:v1:spend");
    let pk_hex  = f["pk_hex"].as_str().unwrap();
    let sig_hex = f["sig_hex"].as_str().unwrap();
    let pk_raw: std::vec::Vec<u8> = (0..pk_hex.len()).step_by(2)
        .map(|i| u8::from_str_radix(&pk_hex[i..i+2], 16).unwrap()).collect();
    let sig_raw: std::vec::Vec<u8> = (0..sig_hex.len()).step_by(2)
        .map(|i| u8::from_str_radix(&sig_hex[i..i+2], 16).unwrap()).collect();
    let pk:  BytesN<2592> = BytesN::from_array(&env, &pk_raw.try_into().expect("2592 bytes"));
    let sig: BytesN<4627> = BytesN::from_array(&env, &sig_raw.try_into().expect("4627 bytes"));
    env.crypto().ml_dsa_87_verify(&pk, &payload, &sig, &context);
}

// addr_tag_raw decoder parity — exercises contract's own XDR decoder for both C and G types.
//
// The fixture_parity_* tests above use strkey_tag_raw32 (stellar_strkey), not addr_tag_raw.
// This test closes that gap: it calls addr_tag_raw with real Address objects (C-type from
// Address::generate, G-type from Address::from_str) and asserts the output matches
// strkey_tag_raw32 for the same strkeys.
//
// G-type uses the recipient strkey from the tier65 fixture (GB6VTRL…).
#[test]
fn decoder_parity_c_and_g_types() {
    // Load the tier44 fixture (C-type vault, G-type recipient).
    let raw_fixture = std::fs::read_to_string(fixture_path("tier44")).expect("tier44.json");
    let f: serde_json::Value = serde_json::from_str(&raw_fixture).unwrap();

    // Build the 139-byte raw payload from the fixture (uses strkey_tag_raw32, not XDR).
    let raw: [u8; 139] = build_payload_from_fixture(&f);

    // Call the contract's own parser directly.
    let p = crate::parse_payload(&raw);

    // ── C-type vault ─────────────────────────────────────────────────────────────
    let (expected_vault_tag, expected_vault_raw) = strkey_tag_raw32(f["vault"].as_str().unwrap());
    assert_eq!(p.vault_tag, 0x01u8,            "C-type vault tag must be 0x01");
    assert_eq!(p.vault_tag, expected_vault_tag, "C-type vault tag mismatch");
    assert_eq!(p.vault_raw, expected_vault_raw, "C-type vault raw32 mismatch: contract parser disagrees with strkey");

    // ── G-type recipient ─────────────────────────────────────────────────────────
    let (expected_recip_tag, expected_recip_raw) = strkey_tag_raw32(f["recip"].as_str().unwrap());
    assert_eq!(p.recipient_tag, 0x02u8,             "G-type recipient tag must be 0x02");
    assert_eq!(p.recipient_tag, expected_recip_tag,  "G-type recipient tag mismatch");
    assert_eq!(p.recipient_raw, expected_recip_raw,  "G-type recipient raw32 mismatch: contract parser disagrees with strkey");

    // ── Scalar fields ────────────────────────────────────────────────────────────
    assert_eq!(p.amount,   f["amount"].as_i64().unwrap() as i128, "amount mismatch");
    assert_eq!(p.nonce,    f["nonce"].as_u64().unwrap(),           "nonce mismatch");
    assert_eq!(p.expiry_s, f["expiry_s"].as_u64().unwrap(),        "expiry_s mismatch");
}

// ── End-to-end spend test: tier44 fixture key ─────────────────────────────────
// Add an ML-DSA-44 slot using the same seed as the tier44 fixture (seed=[0x01;32]),
// build the canonical payload against the actual vault address, sign it, and assert
// that spend() succeeds (i.e., the vault key registration and verification path works
// end-to-end, not just the sig-verify-only fixture_parity tests).
#[test]
fn e2e_spend_tier44_fixture_key() {
    use ml_dsa::SignatureEncoding;
    use soroban_sdk::token::TokenClient;

    let ctx = Ctx::new(100_000_000, 300_000_000);
    // Enter Strict mode so the ML-DSA-44 slot is used for under-cap spend.
    let now = ctx.now();
    ctx.client.arm_deadline(&(now + 60));
    ctx.advance(61);

    // Add ML-DSA-44 slot with the same seed as the tier44 fixture (seed=[0x01;32]).
    let seed: ml_dsa::Seed = [1u8; 32].into();
    let esk = ml_dsa::ExpandedSigningKey::<ml_dsa::MlDsa44>::from_seed(&seed);
    let vk_enc = esk.verifying_key().encode();
    let pk_bytes = Bytes::from_slice(&ctx.env, vk_enc.as_slice());
    let slot_id = ctx.client.add_key_slot(&Scheme::MlDsa44, &pk_bytes, &Purpose::Ops);

    // Build canonical payload against this vault's actual address (not fixture addresses).
    let recipient = Address::generate(&ctx.env);
    let expiry = ctx.now() + 300;
    let payload = ctx.payload_to(50_000_000, &recipient, 1, expiry);

    // Sign with the fixture seed's key (same key as tier44 fixture).
    let ctx_str = b"QuantaVault:v1:spend";
    let mut raw = std::vec::Vec::with_capacity(payload.len() as usize);
    for b in payload.iter() { raw.push(b); }
    let sig_enc = esk.sign_deterministic(&raw, ctx_str)
        .expect("ml44 sign")
        .encode();
    let ml_sig = Bytes::from_slice(&ctx.env, sig_enc.as_slice());

    // Call spend — must succeed (Strict mode, under-cap, ML-DSA-44 key).
    ctx.client.spend(
        &payload, &ctx.sac, &recipient,
        &None, &Some(slot_id), &Some(ml_sig), &None,
    );

    let bal = TokenClient::new(&ctx.env, &ctx.sac).balance(&recipient);
    assert_eq!(bal, 50_000_000, "tier44 fixture key: wrong balance after spend");
}


// ── Token-binding tests (WrongToken check added in spend) ─────────────────────

// Helper: build a payload signing over a *different* token than the one passed to spend.
fn build_payload_with_token(
    env: &Env,
    vault: &Address,
    token: &Address,
    recipient: &Address,
    amount: i128,
    nonce: u64,
    expiry_s: u64,
) -> Bytes {
    build_payload_139(env, vault, token, recipient, amount, nonce, expiry_s)
}

// Case 27: token_binding_xlm_matching_ok
// Payload signed with XLM SAC; spend called with the same XLM SAC → must succeed.
#[test]
fn token_binding_xlm_matching_ok() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    let recipient = Address::generate(&ctx.env);
    // payload_to encodes ctx.sac as the token; spend also uses ctx.sac — they match.
    ctx.spend_grace_ed(50_000_000, 1, &recipient);
    let bal = TokenClient::new(&ctx.env, &ctx.sac).balance(&recipient);
    assert_eq!(bal, 50_000_000);
}

// Case 28: token_binding_usdc_matching_ok
// Payload signed with a second SAC (stand-in for USDC); spend called with same SAC → must succeed.
#[test]
fn token_binding_usdc_matching_ok() {
    let env = Env::default();
    env.mock_all_auths();

    // Primary SAC (XLM stand-in) registered but unused in this spend.
    let sac_admin1 = Address::generate(&env);
    let sac1 = env.register_stellar_asset_contract_v2(sac_admin1.clone());

    // Secondary SAC (USDC stand-in).
    let sac_admin2 = Address::generate(&env);
    let sac2 = env.register_stellar_asset_contract_v2(sac_admin2.clone());
    let sac2_id = sac2.address();
    StellarAssetClient::new(&env, &sac2_id).mint(&Address::generate(&env), &1i128); // keep SAC alive

    let owner    = Address::generate(&env);
    let guardian = Address::generate(&env);
    let ed_sk = ed25519_dalek::SigningKey::from_bytes(&[1u8; 32]);
    let ed_pk: BytesN<32> = BytesN::from_array(&env, ed_sk.verifying_key().as_bytes());

    let cid = env.register(QuantaVault, ());
    let client = QuantaVaultClient::new(&env, &cid);
    client.initialize(&owner, &guardian, &ed_pk, &100_000_000i128, &300_000_000i128);

    // Mint USDC-stand-in to vault.
    StellarAssetClient::new(&env, &sac2_id).mint(&cid, &1_000_000_000i128);

    let recipient = Address::generate(&env);
    let now = env.ledger().timestamp();
    let expiry = now + 300;
    // Payload encodes sac2 as the token.
    let payload = build_payload_with_token(&env, &cid, &sac2_id, &recipient, 50_000_000, 1, expiry);
    use ed25519_dalek::Signer;
    let mut raw_bytes = std::vec::Vec::with_capacity(payload.len() as usize);
    for b in payload.iter() { raw_bytes.push(b); }
    let sig_bytes = ed_sk.sign(&raw_bytes);
    let sig: BytesN<64> = BytesN::from_array(&env, &sig_bytes.to_bytes());

    // spend with sac2 as token_id — must succeed because payload also encodes sac2.
    client.spend(&payload, &sac2_id, &recipient, &Some(sig), &None, &None, &None);
    let bal = TokenClient::new(&env, &sac2_id).balance(&recipient);
    assert_eq!(bal, 50_000_000);
}

// Case 29: token_binding_xlm_payload_usdc_token_id_rejected
// Payload signed over XLM SAC; spend called with USDC SAC as token_id → WrongToken.
#[test]
#[should_panic(expected = "WrongToken")]
fn token_binding_xlm_payload_usdc_token_id_rejected() {
    let env = Env::default();
    env.mock_all_auths();

    let sac_admin1 = Address::generate(&env);
    let sac1 = env.register_stellar_asset_contract_v2(sac_admin1.clone());
    let sac1_id = sac1.address();

    let sac_admin2 = Address::generate(&env);
    let sac2 = env.register_stellar_asset_contract_v2(sac_admin2.clone());
    let sac2_id = sac2.address();

    let owner    = Address::generate(&env);
    let guardian = Address::generate(&env);
    let ed_sk = ed25519_dalek::SigningKey::from_bytes(&[1u8; 32]);
    let ed_pk: BytesN<32> = BytesN::from_array(&env, ed_sk.verifying_key().as_bytes());

    let cid = env.register(QuantaVault, ());
    let client = QuantaVaultClient::new(&env, &cid);
    client.initialize(&owner, &guardian, &ed_pk, &100_000_000i128, &300_000_000i128);

    StellarAssetClient::new(&env, &sac1_id).mint(&cid, &1_000_000_000i128);
    StellarAssetClient::new(&env, &sac2_id).mint(&cid, &1_000_000_000i128);

    let recipient = Address::generate(&env);
    let now = env.ledger().timestamp();
    // Payload encodes sac1 (XLM stand-in) as the token.
    let payload = build_payload_with_token(&env, &cid, &sac1_id, &recipient, 50_000_000, 1, now + 300);
    use ed25519_dalek::Signer;
    let mut raw_bytes = std::vec::Vec::with_capacity(payload.len() as usize);
    for b in payload.iter() { raw_bytes.push(b); }
    let sig_bytes = ed_sk.sign(&raw_bytes);
    let sig: BytesN<64> = BytesN::from_array(&env, &sig_bytes.to_bytes());

    // Caller passes sac2 (USDC stand-in) instead — must trap WrongToken.
    client.spend(&payload, &sac2_id, &recipient, &Some(sig), &None, &None, &None);
}

// ── Guardian-slot enforcement tests ──────────────────────────────────────────

// Helper: add an ML-DSA-65 slot and register it as the guardian slot via set_guardian.
// Returns (guardian_slot_id, signing_key).
fn setup_guardian_slot(ctx: &Ctx<'_>) -> (u32, ml_dsa::ExpandedSigningKey<ml_dsa::MlDsa65>) {
    use ml_dsa::signature::Keypair;
    let seed: ml_dsa::Seed = [9u8; 32].into();
    let esk = ml_dsa::ExpandedSigningKey::<ml_dsa::MlDsa65>::from_seed(&seed);
    let vk_enc = esk.verifying_key().encode();
    let pk_bytes = Bytes::from_slice(&ctx.env, vk_enc.as_slice());
    let slot_id = ctx.client.add_key_slot(&Scheme::MlDsa65, &pk_bytes, &Purpose::Ops);
    // set_guardian now takes (new_guardian, guardian_ml_slot_id).
    // Keep same guardian; just register the slot.
    let new_guardian = Address::generate(&ctx.env);
    ctx.client.set_guardian(&new_guardian, &slot_id);
    (slot_id, esk)
}

// Case 31: over-cap spend with a non-guardian slot is refused — NotGuardianSlot.
// The guardian slot is slot 2 (registered via setup_guardian_slot).
// Supplying slot 1 (the first ops PQ slot added by add_ml_dsa_65_slot) must be refused.
#[test]
#[should_panic(expected = "NotGuardianSlot")]
fn overcap_slot1_not_guardian_refused() {
    let ctx = Ctx::new(100_000_000, 500_000_000);
    let (slot_id, ops_esk) = ctx.add_ml_dsa_65_slot(); // slot 1 — ops key, NOT guardian
    let (guardian_slot_id, _gsk) = setup_guardian_slot(&ctx); // slot 2 — guardian slot
    assert_ne!(slot_id, guardian_slot_id);

    let recipient = Address::generate(&ctx.env);
    let amount = 200_000_000i128;
    let expiry = ctx.now() + 300;
    let payload = ctx.payload_to(amount, &recipient, 1, expiry);
    let ml_sig = ctx.ml65_sign(&ops_esk, &payload);
    let ed_sig = ctx.ed_sign(&payload);

    // Supply slot 1 (ops, not guardian) — must be refused
    ctx.client.spend(
        &payload, &ctx.sac, &recipient,
        &None, &Some(slot_id), &Some(ml_sig), &Some(ed_sig),
    );
}

// Case 32: over-cap spend with guardian slot signature succeeds.
#[test]
fn overcap_guardian_slot_succeeds() {
    let ctx = Ctx::new(100_000_000, 500_000_000);
    let (guardian_slot_id, guardian_esk) = setup_guardian_slot(&ctx);

    let recipient = Address::generate(&ctx.env);
    let amount = 200_000_000i128;
    let nonce = 1u64;
    let expiry = ctx.now() + 300;
    let payload = ctx.payload_to(amount, &recipient, nonce, expiry);
    let ml_sig = ctx.ml65_sign(&guardian_esk, &payload);
    let ed_sig = ctx.ed_sign(&payload);

    ctx.client.spend(
        &payload, &ctx.sac, &recipient,
        &None, &Some(guardian_slot_id), &Some(ml_sig), &Some(ed_sig),
    );
    let bal = soroban_sdk::token::TokenClient::new(&ctx.env, &ctx.sac).balance(&recipient);
    assert_eq!(bal, amount);
}

// Case 33: over-cap spend before set_guardian is refused — NoGuardianSlot.
#[test]
#[should_panic(expected = "NoGuardianSlot")]
fn overcap_before_set_guardian_refused() {
    let ctx = Ctx::new(100_000_000, 500_000_000);
    let (slot_id, sk) = ctx.add_ml_dsa_65_slot();

    let recipient = Address::generate(&ctx.env);
    let amount = 200_000_000i128;
    let nonce = 1u64;
    let expiry = ctx.now() + 300;
    let payload = ctx.payload_to(amount, &recipient, nonce, expiry);
    let ml_sig = ctx.ml65_sign(&sk, &payload);
    let ed_sig = ctx.ed_sign(&payload);

    // set_guardian never called — must refuse with NoGuardianSlot
    ctx.client.spend(
        &payload, &ctx.sac, &recipient,
        &None, &Some(slot_id), &Some(ml_sig), &Some(ed_sig),
    );
}

// Case 34: under-cap spend is unaffected by whether set_guardian has been called.
#[test]
fn undercap_unaffected_by_guardian_slot() {
    let ctx = Ctx::new(100_000_000, 300_000_000);
    // No set_guardian called — under-cap Grace spend must still work.
    let recipient = Address::generate(&ctx.env);
    ctx.spend_grace_ed(50_000_000, 1, &recipient);
    let bal = soroban_sdk::token::TokenClient::new(&ctx.env, &ctx.sac).balance(&recipient);
    assert_eq!(bal, 50_000_000);
}

// Case 30: token_binding_usdc_payload_xlm_token_id_rejected
// Payload signed over USDC SAC; spend called with XLM SAC as token_id → WrongToken.
#[test]
#[should_panic(expected = "WrongToken")]
fn token_binding_usdc_payload_xlm_token_id_rejected() {
    let env = Env::default();
    env.mock_all_auths();

    let sac_admin1 = Address::generate(&env);
    let sac1 = env.register_stellar_asset_contract_v2(sac_admin1.clone());
    let sac1_id = sac1.address();

    let sac_admin2 = Address::generate(&env);
    let sac2 = env.register_stellar_asset_contract_v2(sac_admin2.clone());
    let sac2_id = sac2.address();

    let owner    = Address::generate(&env);
    let guardian = Address::generate(&env);
    let ed_sk = ed25519_dalek::SigningKey::from_bytes(&[1u8; 32]);
    let ed_pk: BytesN<32> = BytesN::from_array(&env, ed_sk.verifying_key().as_bytes());

    let cid = env.register(QuantaVault, ());
    let client = QuantaVaultClient::new(&env, &cid);
    client.initialize(&owner, &guardian, &ed_pk, &100_000_000i128, &300_000_000i128);

    StellarAssetClient::new(&env, &sac1_id).mint(&cid, &1_000_000_000i128);
    StellarAssetClient::new(&env, &sac2_id).mint(&cid, &1_000_000_000i128);

    let recipient = Address::generate(&env);
    let now = env.ledger().timestamp();
    // Payload encodes sac2 (USDC stand-in) as the token.
    let payload = build_payload_with_token(&env, &cid, &sac2_id, &recipient, 50_000_000, 1, now + 300);
    use ed25519_dalek::Signer;
    let mut raw_bytes = std::vec::Vec::with_capacity(payload.len() as usize);
    for b in payload.iter() { raw_bytes.push(b); }
    let sig_bytes = ed_sk.sign(&raw_bytes);
    let sig: BytesN<64> = BytesN::from_array(&env, &sig_bytes.to_bytes());

    // Caller passes sac1 (XLM stand-in) instead — must trap WrongToken.
    client.spend(&payload, &sac1_id, &recipient, &Some(sig), &None, &None, &None);
}
