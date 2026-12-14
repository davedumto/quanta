/**
 * sign.mjs — payload builder and signer for QuantaVault.
 *
 * Exports:
 *   buildPayload(vault, op, amount, token, recipient, nonce, expiryS)
 *     → Uint8Array(139)  (§4 fixed-length raw binary — see TECHNICAL.md §4)
 *
 *   signEd25519(sk32, payloadBytes)       → Uint8Array(64)
 *   signMlDsa(tier, sk, payloadBytes)     → Uint8Array
 *   verifyMlDsa(tier, pk, payloadBytes, sig) → boolean
 *   verifyEd25519(pk32, payloadBytes, sig64) → boolean
 *
 * The context string for ML-DSA is always b"QuantaVault:v1:spend".
 */

import { StrKey } from "@stellar/stellar-sdk";
import { sha512 } from "@noble/hashes/sha512.js";
import * as ed from "@noble/ed25519";
import { ML_DSA } from "./keygen.mjs";

ed.etc.sha512Sync = (...msgs) => sha512(ed.etc.concatBytes(...msgs));

const CTX = new TextEncoder().encode("QuantaVault:v1:spend");

// Address type tags (§4): 0x01 = C-address (contract hash), 0x02 = G-address (Ed25519 public key)
const TAG_C = 0x01;
const TAG_G = 0x02;

/**
 * Encode a Stellar Strkey address as 33 bytes: 1-byte type tag + 32-byte key/hash.
 * C-address → tag 0x01 + 32-byte contract hash
 * G-address → tag 0x02 + 32-byte Ed25519 public key
 */
function encodeAddr(strkey) {
  if (StrKey.isValidContract(strkey)) {
    const raw = StrKey.decodeContract(strkey); // Uint8Array(32)
    const out = new Uint8Array(33);
    out[0] = TAG_C;
    out.set(raw, 1);
    return out;
  }
  if (StrKey.isValidEd25519PublicKey(strkey)) {
    const raw = StrKey.decodeEd25519PublicKey(strkey); // Uint8Array(32)
    const out = new Uint8Array(33);
    out[0] = TAG_G;
    out.set(raw, 1);
    return out;
  }
  throw new Error(`buildPayload: unrecognised address type: ${strkey}`);
}

/**
 * Build §4 canonical payload bytes — fixed 139-byte raw binary layout.
 *
 * Layout (139 bytes total):
 *   bytes   0– 32: vault_id   (1-byte tag + 32-byte contract hash)
 *   bytes  33– 65: token_id   (1-byte tag + 32-byte contract hash)
 *   bytes  66– 98: recipient  (1-byte tag + 32-byte key/hash)
 *   bytes  99–106: op_code    (big-endian uint64)
 *   bytes 107–122: amount     (big-endian int128, two's complement)
 *   bytes 123–130: nonce      (big-endian uint64)
 *   bytes 131–138: expiry_s   (big-endian uint64)
 *
 * @param {string} vault      — Strkey (C…) of the vault contract
 * @param {number|bigint} op  — 0 = SPEND
 * @param {bigint} amount     — stroops as BigInt
 * @param {string} token      — Strkey (C…) of the SAC token
 * @param {string} recipient  — Strkey (G… or C…) of the recipient
 * @param {bigint} nonce      — u64
 * @param {bigint} expiryS    — u64 unix seconds
 * @returns {Uint8Array} — always 139 bytes
 */
export function buildPayload(vault, op, amount, token, recipient, nonce, expiryS) {
  const buf = new DataView(new ArrayBuffer(139));
  const u8  = new Uint8Array(buf.buffer);

  // Three 33-byte address fields
  u8.set(encodeAddr(vault),     0);
  u8.set(encodeAddr(token),    33);
  u8.set(encodeAddr(recipient), 66);

  // op_code: uint64 big-endian (bytes 99–106)
  const opBig = BigInt(op);
  buf.setBigUint64(99, opBig & 0xffffffffffffffffn, false);

  // amount: int128 big-endian (bytes 107–122)
  // Write as two u64 halves: high 64 bits then low 64 bits
  const amtBig = BigInt(amount);
  const mask64 = (1n << 64n) - 1n;
  buf.setBigUint64(107, (amtBig >> 64n) & mask64, false); // high
  buf.setBigUint64(115, amtBig & mask64,           false); // low

  // nonce: uint64 big-endian (bytes 123–130)
  buf.setBigUint64(123, BigInt(nonce) & 0xffffffffffffffffn, false);

  // expiry_s: uint64 big-endian (bytes 131–138)
  buf.setBigUint64(131, BigInt(expiryS) & 0xffffffffffffffffn, false);

  return u8;
}

/**
 * @param {Uint8Array} sk32
 * @param {Uint8Array} payloadBytes
 * @returns {Uint8Array}
 */
export function signEd25519(sk32, payloadBytes) {
  return ed.sign(payloadBytes, sk32);
}

/**
 * @param {44|65|87} tier
 * @param {Uint8Array} sk
 * @param {Uint8Array} payloadBytes
 * @returns {Uint8Array}
 */
export function signMlDsa(tier, sk, payloadBytes) {
  const impl = ML_DSA[tier];
  if (!impl) throw new Error(`Unknown tier: ${tier}`);
  return impl.sign(sk, payloadBytes, CTX);
}

/**
 * @param {44|65|87} tier
 * @param {Uint8Array} pk
 * @param {Uint8Array} payloadBytes
 * @param {Uint8Array} sig
 * @returns {boolean}
 */
export function verifyMlDsa(tier, pk, payloadBytes, sig) {
  const impl = ML_DSA[tier];
  if (!impl) throw new Error(`Unknown tier: ${tier}`);
  return impl.verify(pk, payloadBytes, sig, CTX);
}

/**
 * @param {Uint8Array} pk32
 * @param {Uint8Array} payloadBytes
 * @param {Uint8Array} sig64
 * @returns {boolean}
 */
export function verifyEd25519(pk32, payloadBytes, sig64) {
  return ed.verify(sig64, payloadBytes, pk32);
}
