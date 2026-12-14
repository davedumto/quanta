/**
 * keygen.mjs — deterministic key generation for QuantaVault tools.
 *
 * Exports:
 *   keygenEd25519(seed32)   → { sk: Uint8Array(32), pk: Uint8Array(32) }
 *   keygenMlDsa(tier, seed32) → { sk: Uint8Array, pk: Uint8Array }
 *
 * All seeds are 32-byte Uint8Arrays. For deterministic fixtures use a fixed seed;
 * for real keys use crypto.getRandomValues(new Uint8Array(32)).
 */

import { sha512 } from "@noble/hashes/sha512.js";
import * as ed from "@noble/ed25519";
import { ml_dsa44, ml_dsa65, ml_dsa87 } from "@noble/post-quantum/ml-dsa";

// Wire up sha512 so ed25519 sign() works synchronously.
ed.etc.sha512Sync = (...msgs) => sha512(ed.etc.concatBytes(...msgs));

const ML_DSA = { 44: ml_dsa44, 65: ml_dsa65, 87: ml_dsa87 };

/**
 * @param {Uint8Array} seed32
 * @returns {{ sk: Uint8Array, pk: Uint8Array }}
 */
export function keygenEd25519(seed32) {
  if (seed32.length !== 32) throw new Error("seed must be 32 bytes");
  const pk = ed.getPublicKey(seed32);
  return { sk: seed32, pk };
}

/**
 * @param {44|65|87} tier
 * @param {Uint8Array} seed32
 * @returns {{ sk: Uint8Array, pk: Uint8Array }}
 */
export function keygenMlDsa(tier, seed32) {
  const impl = ML_DSA[tier];
  if (!impl) throw new Error(`Unknown tier: ${tier}. Use 44, 65, or 87.`);
  if (seed32.length !== 32) throw new Error("seed must be 32 bytes");
  const { publicKey, secretKey } = impl.keygen(seed32);
  return { sk: secretKey, pk: publicKey };
}

export { ed, ML_DSA };
