/**
 * gen-fixtures.mjs — generate deterministic fixture files for cross-language parity.
 *
 * Run: node tools/gen-fixtures.mjs
 * Writes: scripts/fixtures/{ed25519,tier44,tier65,tier87}.json
 *         Each fixture covers a different recipient address type:
 *           ed25519  → C-address recipient (tag 0x01)
 *           tier44   → G-address recipient, seed 0xAA (tag 0x02)
 *           tier65   → G-address recipient, seed 0xBB (tag 0x02) — different G key
 *           tier87   → G-address recipient, seed 0xAA (same G key as tier44 — cross-check)
 *
 * Raw inputs (vault, token, recip, op, amount, nonce, expiry_s) are stored in each
 * fixture so the Rust parity test can rebuild the 139-byte payload from scratch and
 * assert byte equality — not just verify a stored blob.
 *
 * Address encoding (§4 fixed-length raw binary):
 *   C-address → tag 0x01 + 32-byte contract hash
 *   G-address → tag 0x02 + 32-byte Ed25519 public key
 */

import { writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { StrKey } from "@stellar/stellar-sdk";
import { keygenEd25519, keygenMlDsa } from "./keygen.mjs";
import { buildPayload, signEd25519, signMlDsa, verifyMlDsa, verifyEd25519 } from "./sign.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURES_DIR = resolve(ROOT, "scripts", "fixtures");
mkdirSync(FIXTURES_DIR, { recursive: true });

// ── Deterministic address constants ─────────────────────────────────────────
// VAULT: first contract address produced by env.register(QuantaVault, ()) in a fresh Env::default()
// raw bytes = [0,0,...,0,1] (counter = 1)
const VAULT_C  = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM";
// TOKEN: second counter address, raw bytes = [0,0,...,0,2] (counter = 2)
const TOKEN_C  = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFCT4";

// G-address recipients derived from fixed seeds for reproducibility across runs
function gAddrFromSeed(seedByte) {
  const { pk } = keygenEd25519(new Uint8Array(32).fill(seedByte));
  return StrKey.encodeEd25519PublicKey(pk);
}
// C-recipient: raw bytes = [0,0,...,0,5]
const RECIP_C  = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAK3IM";
const RECIP_G1 = gAddrFromSeed(0xAA); // G-recipient variant 1
const RECIP_G2 = gAddrFromSeed(0xBB); // G-recipient variant 2

const OP     = 0n;
const AMOUNT = 50_000_000n;    // 5 XLM in stroops
const NONCE  = 1n;
const EXPIRY = 9_999_999_999n; // far future — fixtures stay valid indefinitely

// verify RECIP_C is a valid contract strkey
if (!StrKey.isValidContract(RECIP_C)) throw new Error(`RECIP_C not a valid contract strkey: ${RECIP_C}`);
console.log(`VAULT_C:  ${VAULT_C}`);
console.log(`TOKEN_C:  ${TOKEN_C}`);
console.log(`RECIP_C:  ${RECIP_C}`);
console.log(`RECIP_G1: ${RECIP_G1}`);
console.log(`RECIP_G2: ${RECIP_G2}`);

function writeFixture(filename, scheme, recip, signerFn) {
  const payload = buildPayload(VAULT_C, OP, AMOUNT, TOKEN_C, recip, NONCE, EXPIRY);
  if (payload.length !== 139) throw new Error(`${filename}: payload length ${payload.length} != 139`);
  const payloadHex = Buffer.from(payload).toString("hex");

  const { sig, pk, pkHex, sigHex } = signerFn(payload);
  const ok = scheme === "Ed25519"
    ? verifyEd25519(pk, payload, sig)
    : verifyMlDsa(parseInt(scheme.replace("MlDsa","")), pk, payload, sig);
  if (!ok) throw new Error(`${filename} fixture self-verify failed`);

  const fixture = {
    scheme,
    pk_hex: pkHex,
    sig_hex: sigHex,
    payload_hex: payloadHex,
    // Raw inputs stored so Rust can rebuild payload from scratch and assert byte equality
    vault:   VAULT_C,
    token:   TOKEN_C,
    recip,
    op:      Number(OP),
    amount:  Number(AMOUNT),
    nonce:   Number(NONCE),
    expiry_s: Number(EXPIRY),
  };
  writeFileSync(resolve(FIXTURES_DIR, `${filename}.json`), JSON.stringify(fixture, null, 2));
  console.log(`${filename}: pk=${pk.length}B sig=${sig.length}B payload=${payload.length}B recip=${recip.slice(0,8)}… ✓`);
}

// ── Ed25519 — C recipient ────────────────────────────────────────────────────
writeFixture("ed25519", "Ed25519", RECIP_C, (payload) => {
  const seed = new Uint8Array(32).fill(0x02);
  const { sk, pk } = keygenEd25519(seed);
  const sig = signEd25519(sk, payload);
  return { sig, pk, pkHex: Buffer.from(pk).toString("hex"), sigHex: Buffer.from(sig).toString("hex") };
});

// ── ML-DSA-44 — G recipient (seed 0xAA) ─────────────────────────────────────
writeFixture("tier44", "MlDsa44", RECIP_G1, (payload) => {
  const seed = new Uint8Array(32).fill(0x01);
  const { sk, pk } = keygenMlDsa(44, seed);
  const sig = signMlDsa(44, sk, payload);
  return { sig, pk, pkHex: Buffer.from(pk).toString("hex"), sigHex: Buffer.from(sig).toString("hex") };
});

// ── ML-DSA-65 — G recipient (seed 0xBB, different G key) ─────────────────────
writeFixture("tier65", "MlDsa65", RECIP_G2, (payload) => {
  const seed = new Uint8Array(32).fill(0x01);
  const { sk, pk } = keygenMlDsa(65, seed);
  const sig = signMlDsa(65, sk, payload);
  return { sig, pk, pkHex: Buffer.from(pk).toString("hex"), sigHex: Buffer.from(sig).toString("hex") };
});

// ── ML-DSA-87 — G recipient (seed 0xAA, same G key as tier44 — cross-check) ──
writeFixture("tier87", "MlDsa87", RECIP_G1, (payload) => {
  const seed = new Uint8Array(32).fill(0x01);
  const { sk, pk } = keygenMlDsa(87, seed);
  const sig = signMlDsa(87, sk, payload);
  return { sig, pk, pkHex: Buffer.from(pk).toString("hex"), sigHex: Buffer.from(sig).toString("hex") };
});

console.log("\nAll fixtures written to scripts/fixtures/");
