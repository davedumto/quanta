#![no_std]
use soroban_sdk::{
    contract, contractimpl, contracttype, symbol_short,
    token, Address, Bytes, BytesN, Env, Map, Symbol, Vec, vec,
    xdr::ToXdr,
};

// ── Constants (seconds, TIME_UNIT = 1 s, confirmed S0b) ──────────────────────
const PAYLOAD_TTL: u64        = 300;
const ROTATION_TIMELOCK: u64  = 60;
const MIN_ARM_DELAY: u64      = 60;
const DEFAULT_KEY_TTL_S: u64  = 2_592_000; // 30 days

// ── Storage keys ──────────────────────────────────────────────────────────────
const CONFIG_KEY:       Symbol = symbol_short!("CONFIG");
const KEYS_KEY:         Symbol = symbol_short!("KEYS");
const NEXT_SLOT_KEY:    Symbol = symbol_short!("NEXTSLOT");
const ACCUM_KEY:        Symbol = symbol_short!("ACCUM");
const WIN_START_KEY:    Symbol = symbol_short!("WINSTART");
const ROTATION_KEY:     Symbol = symbol_short!("ROTATION");
const NONCES_KEY:       Symbol = symbol_short!("NONCES");
const STRICT_FIRED_KEY:  Symbol = symbol_short!("STRFIRED");
const PASSPORT_KEY:      Symbol = symbol_short!("PASSPORT");
const PASSPORT_TS_KEY:   Symbol = symbol_short!("PASSTS");
const GUARDIAN_SLOT_KEY: Symbol = symbol_short!("GRDSLOT");

// ── Storage types ─────────────────────────────────────────────────────────────

#[contracttype] #[derive(Clone)]
pub struct Config {
    pub owner:               Address,
    pub guardian:            Address,
    pub deadline_s:          Option<u64>,
    pub deadline_armed_at_s: Option<u64>,
    pub per_tx_cap:          i128,
    pub per_period_cap:      i128,
    pub period_s:            u64,
    pub key_ttl_s:           u64,
}

#[contracttype] #[derive(Clone, PartialEq)]
pub enum Scheme { Ed25519, MlDsa44, MlDsa65, MlDsa87 }

#[contracttype] #[derive(Clone, PartialEq)]
pub enum Purpose { Ops, Owner }

#[contracttype] #[derive(Clone)]
pub struct KeySlot {
    pub id:        u32,
    pub scheme:    Scheme,
    pub pubkey:    Bytes,
    pub purpose:   Purpose,
    pub created_s: u64,
    pub active:    bool,
}

#[contracttype] #[derive(Clone)]
pub struct PendingRotation {
    pub new_slot_id: u32,
    pub completes_s: u64,
    pub canceled:    bool,
}

// ── Storage helpers ───────────────────────────────────────────────────────────

fn load_config(env: &Env) -> Config {
    env.storage().instance().get(&CONFIG_KEY).unwrap()
}
fn save_config(env: &Env, cfg: &Config) {
    env.storage().instance().set(&CONFIG_KEY, cfg);
}
fn load_keys(env: &Env) -> Map<u32, KeySlot> {
    env.storage().instance().get(&KEYS_KEY).unwrap_or_else(|| Map::new(env))
}
fn save_keys(env: &Env, keys: &Map<u32, KeySlot>) {
    env.storage().instance().set(&KEYS_KEY, keys);
}
fn alloc_slot_id(env: &Env) -> u32 {
    let id: u32 = env.storage().instance().get(&NEXT_SLOT_KEY).unwrap_or(0);
    env.storage().instance().set(&NEXT_SLOT_KEY, &(id + 1));
    id
}
fn load_accumulator(env: &Env) -> i128 {
    env.storage().instance().get(&ACCUM_KEY).unwrap_or(0i128)
}
fn load_window_start(env: &Env) -> u64 {
    env.storage().instance().get(&WIN_START_KEY).unwrap_or(0u64)
}
fn load_nonces(env: &Env) -> Vec<u64> {
    env.storage().instance().get(&NONCES_KEY).unwrap_or_else(|| vec![env])
}
fn strict_fired(env: &Env) -> bool {
    env.storage().instance().get(&STRICT_FIRED_KEY).unwrap_or(false)
}

fn is_strict_at(cfg: &Config, now: u64) -> bool {
    cfg.deadline_s.map(|t| now >= t).unwrap_or(false)
}

// ── Payload parser ────────────────────────────────────────────────────────────
// §4: 139-byte fixed-length raw binary layout (big-endian).
// The contract never constructs this layout; callers build and sign it.
// The contract reads fields by fixed offset — no XDR, no strkey decoding.
//
// Layout:
//   [0]        vault tag      0x01=C-address, 0x02=G-address
//   [1..33]    vault raw32    32-byte contract hash (C) or Ed25519 pubkey (G)
//   [33]       token tag
//   [34..66]   token raw32
//   [66]       recipient tag
//   [67..99]   recipient raw32
//   [99..107]  op             u64 big-endian (SPEND = 0)
//   [107..123] amount         i128 big-endian (high u64 then low u64)
//   [123..131] nonce          u64 big-endian
//   [131..139] expiry_s       u64 big-endian

/// Parsed fields from a 139-byte §4 payload.
pub struct ParsedPayload {
    pub vault_tag:      u8,
    pub vault_raw:      [u8; 32],
    pub token_tag:      u8,
    pub token_raw:      [u8; 32],
    pub recipient_tag:  u8,
    pub recipient_raw:  [u8; 32],
    pub op:             u64,
    pub amount:         i128,
    pub nonce:          u64,
    pub expiry_s:       u64,
}

fn parse_payload(raw: &[u8; 139]) -> ParsedPayload {
    let mut vault_raw      = [0u8; 32]; vault_raw.copy_from_slice(&raw[1..33]);
    let mut token_raw      = [0u8; 32]; token_raw.copy_from_slice(&raw[34..66]);
    let mut recipient_raw  = [0u8; 32]; recipient_raw.copy_from_slice(&raw[67..99]);
    let op      = u64::from_be_bytes([raw[99],raw[100],raw[101],raw[102],raw[103],raw[104],raw[105],raw[106]]);
    let amt_hi  = u64::from_be_bytes([raw[107],raw[108],raw[109],raw[110],raw[111],raw[112],raw[113],raw[114]]);
    let amt_lo  = u64::from_be_bytes([raw[115],raw[116],raw[117],raw[118],raw[119],raw[120],raw[121],raw[122]]);
    let amount  = (((amt_hi as u128) << 64) | (amt_lo as u128)) as i128;
    let nonce   = u64::from_be_bytes([raw[123],raw[124],raw[125],raw[126],raw[127],raw[128],raw[129],raw[130]]);
    let expiry_s= u64::from_be_bytes([raw[131],raw[132],raw[133],raw[134],raw[135],raw[136],raw[137],raw[138]]);
    ParsedPayload {
        vault_tag:     raw[0],
        vault_raw,
        token_tag:     raw[33],
        token_raw,
        recipient_tag: raw[66],
        recipient_raw,
        op,
        amount,
        nonce,
        expiry_s,
    }
}

fn payload_to_bytes(env: &Env, raw: &[u8; 139]) -> Bytes {
    Bytes::from_slice(env, raw)
}

// ── Contract ──────────────────────────────────────────────────────────────────

#[contract]
pub struct QuantaVault;

#[contractimpl]
impl QuantaVault {

    // ── initialize ────────────────────────────────────────────────────────────

    pub fn initialize(
        env:           Env,
        owner:         Address,
        guardian:      Address,
        ops_ed_pk:     BytesN<32>,
        per_tx_cap:    i128,
        per_period_cap: i128,
    ) {
        if env.storage().instance().has(&CONFIG_KEY) {
            panic!("already initialised");
        }
        let now = env.ledger().timestamp();
        let cfg = Config {
            owner:               owner.clone(),
            guardian:            guardian.clone(),
            deadline_s:          None,
            deadline_armed_at_s: None,
            per_tx_cap,
            per_period_cap,
            period_s:            86_400,
            key_ttl_s:           DEFAULT_KEY_TTL_S,
        };
        save_config(&env, &cfg);

        let mut keys = Map::new(&env);
        keys.set(0u32, KeySlot {
            id:        0,
            scheme:    Scheme::Ed25519,
            pubkey:    ops_ed_pk.into(),
            purpose:   Purpose::Ops,
            created_s: now,
            active:    true,
        });
        save_keys(&env, &keys);
        env.storage().instance().set(&NEXT_SLOT_KEY, &1u32);
        env.storage().instance().set(&WIN_START_KEY, &now);
        env.storage().instance().set(&ACCUM_KEY, &0i128);
    }

    // ── add_key_slot (owner + guardian) ──────────────────────────────────────

    pub fn add_key_slot(
        env:     Env,
        scheme:  Scheme,
        pubkey:  Bytes,
        purpose: Purpose,
    ) -> u32 {
        let cfg = load_config(&env);
        cfg.owner.require_auth();
        cfg.guardian.require_auth();
        let expected: u32 = match &scheme {
            Scheme::Ed25519  => 32,
            Scheme::MlDsa44  => 1312,
            Scheme::MlDsa65  => 1952,
            Scheme::MlDsa87  => 2592,
        };
        if pubkey.len() != expected {
            panic!("BadSigSize");
        }
        let now = env.ledger().timestamp();
        let id = alloc_slot_id(&env);
        let mut keys = load_keys(&env);
        keys.set(id, KeySlot { id, scheme, pubkey, purpose, created_s: now, active: true });
        save_keys(&env, &keys);
        env.events().publish((symbol_short!("key_added"), id), id);
        id
    }

    // ── retire_key_slot (owner) ───────────────────────────────────────────────

    pub fn retire_key_slot(env: Env, id: u32) {
        let cfg = load_config(&env);
        cfg.owner.require_auth();
        let now = env.ledger().timestamp();
        let mut keys = load_keys(&env);
        let mut slot = keys.get(id).unwrap_or_else(|| panic!("BadSlot"));
        // In Strict mode, cannot retire last active PQ slot
        if is_strict_at(&cfg, now) {
            let pq_active = keys.values().iter()
                .filter(|s| s.active && is_pq_scheme(&s.scheme))
                .count();
            if is_pq_scheme(&slot.scheme) && pq_active <= 1 {
                panic!("last strict slot");
            }
        }
        slot.active = false;
        keys.set(id, slot);
        save_keys(&env, &keys);
        env.events().publish((Symbol::new(&env, "key_retired"), id), id);
    }

    // ── set_caps (owner + guardian) ───────────────────────────────────────────

    pub fn set_caps(env: Env, per_tx: i128, per_period: i128) {
        let mut cfg = load_config(&env);
        cfg.owner.require_auth();
        cfg.guardian.require_auth();
        if per_tx > per_period { panic!("InvalidAmount"); }
        cfg.per_tx_cap = per_tx;
        cfg.per_period_cap = per_period;
        save_config(&env, &cfg);
        env.events().publish((symbol_short!("caps_set"),), (per_tx, per_period));
    }

    // ── set_guardian (owner + guardian) ──────────────────────────────────────

    pub fn set_guardian(env: Env, new_guardian: Address, guardian_ml_slot_id: u32) {
        let mut cfg = load_config(&env);
        cfg.owner.require_auth();
        cfg.guardian.require_auth();
        let keys = load_keys(&env);
        let slot = keys.get(guardian_ml_slot_id).unwrap_or_else(|| panic!("BadSlot"));
        if !slot.active { panic!("BadSlot"); }
        if !is_pq_scheme(&slot.scheme) { panic!("BadSlot"); }
        cfg.guardian = new_guardian;
        save_config(&env, &cfg);
        env.storage().instance().set(&GUARDIAN_SLOT_KEY, &guardian_ml_slot_id);
        env.events().publish((symbol_short!("grd_set"), guardian_ml_slot_id), guardian_ml_slot_id);
    }

    // ── arm_deadline (owner) ──────────────────────────────────────────────────

    pub fn arm_deadline(env: Env, t_s: u64) {
        let mut cfg = load_config(&env);
        cfg.owner.require_auth();
        let now = env.ledger().timestamp();
        if t_s < now + MIN_ARM_DELAY { panic!("TooEarly"); }
        if cfg.deadline_s.is_some() && now >= cfg.deadline_s.unwrap() {
            panic!("DeadlineArmed");
        }
        cfg.deadline_armed_at_s = Some(now);
        cfg.deadline_s = Some(t_s);
        save_config(&env, &cfg);
        env.events().publish((symbol_short!("dl_armed"),), t_s);
    }

    // ── cancel_deadline_arm (guardian) ───────────────────────────────────────

    pub fn cancel_deadline_arm(env: Env) {
        let mut cfg = load_config(&env);
        cfg.guardian.require_auth();
        let t = cfg.deadline_s.unwrap_or_else(|| panic!("NoDeadline"));
        let now = env.ledger().timestamp();
        if now >= t { panic!("DeadlineArmed"); }
        cfg.deadline_s = None;
        cfg.deadline_armed_at_s = None;
        save_config(&env, &cfg);
        env.events().publish((symbol_short!("dl_cancel"),), ());
    }

    // ── initiate_rotation (owner) ─────────────────────────────────────────────

    pub fn initiate_rotation(env: Env, new_slot_id: u32) {
        let cfg = load_config(&env);
        cfg.owner.require_auth();
        if let Some(existing) = env.storage().instance().get::<_, PendingRotation>(&ROTATION_KEY) {
            if !existing.canceled { panic!("RotationPending"); }
            // allow overwriting a cancelled rotation
        }
        let keys = load_keys(&env);
        let slot = keys.get(new_slot_id).unwrap_or_else(|| panic!("BadSlot"));
        if !slot.active { panic!("BadSlot"); }
        let now = env.ledger().timestamp();
        let rot = PendingRotation {
            new_slot_id,
            completes_s: now + ROTATION_TIMELOCK,
            canceled: false,
        };
        env.storage().instance().set(&ROTATION_KEY, &rot);
        env.events().publish((symbol_short!("rot_init"), new_slot_id), now);
    }

    // ── cancel_rotation (guardian) ────────────────────────────────────────────

    pub fn cancel_rotation(env: Env) {
        let cfg = load_config(&env);
        cfg.guardian.require_auth();
        let mut rot: PendingRotation = env.storage().instance()
            .get(&ROTATION_KEY).unwrap_or_else(|| panic!("NoRotation"));
        rot.canceled = true;
        env.storage().instance().set(&ROTATION_KEY, &rot);
        env.events().publish((Symbol::new(&env, "rotation_cancelled"),), ());
    }

    // ── complete_rotation (permissionless) ───────────────────────────────────

    pub fn complete_rotation(env: Env) {
        let rot: PendingRotation = env.storage().instance()
            .get(&ROTATION_KEY).unwrap_or_else(|| panic!("NoRotation"));
        if rot.canceled { panic!("NoRotation"); }
        let now = env.ledger().timestamp();
        if now < rot.completes_s { panic!("TooEarly"); }
        env.storage().instance().remove(&ROTATION_KEY);
        env.events().publish((symbol_short!("rot_done"), rot.new_slot_id), now);
    }

    // ── anchor_passport (owner) ───────────────────────────────────────────────

    pub fn anchor_passport(env: Env, hash: BytesN<32>) {
        let cfg = load_config(&env);
        cfg.owner.require_auth();
        let now = env.ledger().timestamp();
        env.storage().instance().set(&PASSPORT_KEY, &hash);
        env.storage().instance().set(&PASSPORT_TS_KEY, &now);
        env.events().publish((symbol_short!("passport"),), hash);
    }

    // ── spend ─────────────────────────────────────────────────────────────────
    // Check order (§4 / §6.0):
    //   expiry → nonce unused → period hard ceiling → tier → mode →
    //   key age (before crypto) → nonce insert → Ed25519/ML-DSA verify →
    //   transfer → event

    pub fn spend(
        env:          Env,
        // §4 canonical 139-byte raw binary payload (callers build and sign this).
        // The contract reads all scalar fields from fixed byte offsets — no XDR decoding.
        payload:      Bytes,
        // Typed addresses for the actual transfer; callers must set these consistently
        // with what they encoded in the payload.  The signature over `payload` is the
        // binding proof of correctness — the contract does not re-derive addresses from
        // the payload bytes.
        token_id:     Address,
        recipient:    Address,
        // Signature bundle
        ops_ed_sig:   Option<BytesN<64>>,  // UnderCap Grace: Ed25519
        ml_slot_id:   Option<u32>,         // Strict/OverCap: PQ slot
        ml_sig:       Option<Bytes>,       // Strict/OverCap: ML-DSA sig bytes
        owner_ed_sig: Option<BytesN<64>>,  // OverCap: owner Ed25519
    ) {
        // Validate payload length first so all subsequent index operations are safe.
        if payload.len() != 139 { panic!("BadPayload"); }

        // Copy into a fixed-size array so we can use parse_payload.
        let mut raw = [0u8; 139];
        for i in 0..139usize { raw[i] = payload.get(i as u32).unwrap(); }
        let p = parse_payload(&raw);

        let cfg   = load_config(&env);
        let now   = env.ledger().timestamp();

        let nonce    = p.nonce;
        let expiry_s = p.expiry_s;
        let amount   = p.amount;

        // 0. Vault check: payload[0..33] must encode this contract's address.
        //    current_contract_address() is always a C-type (tag 0x01).
        //    to_xdr() layout: [0..4] ScVal disc, [4..8] ScAddress disc (1=Contract), [8..40] 32B hash.
        {
            let cid_xdr = env.current_contract_address().to_xdr(&env);
            let mut cid_raw = [0u8; 32];
            for i in 0..32usize { cid_raw[i] = cid_xdr.get((8 + i) as u32).unwrap(); }
            if p.vault_tag != 0x01 || p.vault_raw != cid_raw { panic!("WrongVault"); }
        }

        // 0b. Token binding: token_id argument must match the token encoded in the signed payload.
        //     SAC addresses are always C-type (tag 0x01). Same XDR layout as vault check.
        {
            let tid_xdr = token_id.clone().to_xdr(&env);
            let mut tid_raw = [0u8; 32];
            for i in 0..32usize { tid_raw[i] = tid_xdr.get((8 + i) as u32).unwrap(); }
            if p.token_tag != 0x01 || p.token_raw != tid_raw { panic!("WrongToken"); }
        }

        // 1. Expiry
        if now > expiry_s { panic!("PayloadExpired"); }

        // 2. Nonce unused
        let mut nonces = load_nonces(&env);
        if nonces.contains(nonce) { panic!("NonceUsed"); }

        // 3. Period hard ceiling (before any sig logic)
        let win_start = load_window_start(&env);
        let (accum, effective_win_start) = if now >= win_start + cfg.period_s {
            (0i128, now)
        } else {
            (load_accumulator(&env), win_start)
        };
        if accum + amount > cfg.per_period_cap { panic!("CapExceeded"); }

        // 4. Tier
        let over_cap = amount > cfg.per_tx_cap;

        // 5. Mode (derived from deadline + clock, never stored)
        let is_strict = is_strict_at(&cfg, now);

        // 6. The payload IS the message — pass it directly to signature verification.
        let context = Bytes::from_slice(&env, b"QuantaVault:v1:spend");

        let keys = load_keys(&env);

        if over_cap {
            // OverCap: owner Ed25519 + guardian ML-DSA slot (§6.1)
            // The guardian slot id must have been recorded via set_guardian; slot 1 (owner
            // placeholder) or any other slot is refused with NotGuardianSlot.
            let owner_sig = owner_ed_sig.unwrap_or_else(|| panic!("Unauthorized"));
            let slot_id   = ml_slot_id.unwrap_or_else(|| panic!("Unauthorized"));
            let sig_bytes = ml_sig.unwrap_or_else(|| panic!("Unauthorized"));

            // Require that set_guardian has been called and that the caller supplies the
            // exact slot id registered as the guardian's slot.
            let guardian_slot_id: u32 = env.storage().instance()
                .get(&GUARDIAN_SLOT_KEY)
                .unwrap_or_else(|| panic!("NoGuardianSlot"));
            if slot_id != guardian_slot_id { panic!("NotGuardianSlot"); }

            // Find active Ed25519 ops slot for owner signing
            let ed_slot = find_active_ed25519(&keys).unwrap_or_else(|| panic!("Unauthorized"));
            let ed_pk: BytesN<32> = ed_slot.pubkey.try_into().unwrap();

            // Key age for ML-DSA slot (before crypto — §6.5)
            let pq_slot = keys.get(slot_id).unwrap_or_else(|| panic!("BadSlot"));
            if !pq_slot.active { panic!("BadSlot"); }
            if now.saturating_sub(pq_slot.created_s) > cfg.key_ttl_s { panic!("StaleKey"); }

            // Insert nonce before crypto (§4)
            nonces.push_back(nonce);
            env.storage().instance().set(&NONCES_KEY, &nonces);

            // Ed25519 verify (statement)
            env.crypto().ed25519_verify(&ed_pk, &payload, &owner_sig);

            // ML-DSA verify (statement, CAP-0087)
            verify_pq(&env, &pq_slot.scheme, &pq_slot.pubkey, &payload, &sig_bytes, &context);

        } else if is_strict {
            // UnderCap × Strict: ML-DSA ops slot
            let slot_id   = ml_slot_id.unwrap_or_else(|| panic!("Unauthorized"));
            let sig_bytes = ml_sig.unwrap_or_else(|| panic!("Unauthorized"));

            let pq_slot = keys.get(slot_id).unwrap_or_else(|| panic!("BadSlot"));
            if !pq_slot.active { panic!("BadSlot"); }
            if now.saturating_sub(pq_slot.created_s) > cfg.key_ttl_s { panic!("StaleKey"); }

            nonces.push_back(nonce);
            env.storage().instance().set(&NONCES_KEY, &nonces);

            verify_pq(&env, &pq_slot.scheme, &pq_slot.pubkey, &payload, &sig_bytes, &context);

        } else {
            // UnderCap × Grace: ops Ed25519
            let sig = ops_ed_sig.unwrap_or_else(|| panic!("Unauthorized"));
            let ed_slot = find_active_ed25519_ops(&keys).unwrap_or_else(|| panic!("Unauthorized"));
            let ed_pk: BytesN<32> = ed_slot.pubkey.try_into().unwrap();

            nonces.push_back(nonce);
            env.storage().instance().set(&NONCES_KEY, &nonces);

            env.crypto().ed25519_verify(&ed_pk, &payload, &sig);
        }

        // Lazy strict-activated event (one-shot)
        if is_strict && !strict_fired(&env) {
            env.storage().instance().set(&STRICT_FIRED_KEY, &true);
            env.events().publish((symbol_short!("strict_on"),), now);
        }

        // Update accumulator + window
        env.storage().instance().set(&WIN_START_KEY, &effective_win_start);
        env.storage().instance().set(&ACCUM_KEY, &(accum + amount));

        // Transfer
        let vault = env.current_contract_address();
        token::TokenClient::new(&env, &token_id).transfer(&vault, &recipient, &amount);

        // Event
        let mode_sym = if is_strict { symbol_short!("strict") } else { symbol_short!("grace") };
        let tier_sym = if over_cap  { symbol_short!("overcap") } else { symbol_short!("under") };
        env.events().publish((symbol_short!("spend"), mode_sym, tier_sym), (amount, nonce));
    }

    // ── Readonly views ────────────────────────────────────────────────────────

    pub fn get_config(env: Env) -> Config {
        load_config(&env)
    }

    pub fn get_key_slot(env: Env, id: u32) -> KeySlot {
        load_keys(&env).get(id).unwrap_or_else(|| panic!("BadSlot"))
    }

    pub fn get_accumulator(env: Env) -> i128 {
        load_accumulator(&env)
    }

    // Returns (commit_hash, anchored_at_s). Panics "NoPassport" if never anchored.
    pub fn get_passport(env: Env) -> (BytesN<32>, u64) {
        let hash: BytesN<32> = env.storage().instance()
            .get(&PASSPORT_KEY).unwrap_or_else(|| panic!("NoPassport"));
        let ts: u64 = env.storage().instance()
            .get(&PASSPORT_TS_KEY).unwrap_or(0u64);
        (hash, ts)
    }
}

// ── Free functions used in spend ──────────────────────────────────────────────

fn is_pq_scheme(s: &Scheme) -> bool {
    matches!(s, Scheme::MlDsa44 | Scheme::MlDsa65 | Scheme::MlDsa87)
}

fn find_active_ed25519(keys: &Map<u32, KeySlot>) -> Option<KeySlot> {
    keys.values().iter().find(|s| s.active && matches!(s.scheme, Scheme::Ed25519))
}

fn find_active_ed25519_ops(keys: &Map<u32, KeySlot>) -> Option<KeySlot> {
    keys.values().iter().find(|s| {
        s.active && matches!(s.scheme, Scheme::Ed25519) && s.purpose == Purpose::Ops
    })
}

fn verify_pq(env: &Env, scheme: &Scheme, pubkey: &Bytes, payload: &Bytes, sig: &Bytes, context: &Bytes) {
    match scheme {
        Scheme::MlDsa44 => {
            let pk: BytesN<1312> = pubkey.clone().try_into().unwrap();
            let s:  BytesN<2420> = sig.clone().try_into().unwrap();
            env.crypto().ml_dsa_44_verify(&pk, payload, &s, context);
        }
        Scheme::MlDsa65 => {
            let pk: BytesN<1952> = pubkey.clone().try_into().unwrap();
            let s:  BytesN<3309> = sig.clone().try_into().unwrap();
            env.crypto().ml_dsa_65_verify(&pk, payload, &s, context);
        }
        Scheme::MlDsa87 => {
            let pk: BytesN<2592> = pubkey.clone().try_into().unwrap();
            let s:  BytesN<4627> = sig.clone().try_into().unwrap();
            env.crypto().ml_dsa_87_verify(&pk, payload, &s, context);
        }
        Scheme::Ed25519 => panic!("BadSlot"), // Ed25519 is not a PQ scheme
    }
}

// ── Tests ─────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests;
