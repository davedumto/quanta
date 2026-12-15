import { StrKey } from "@stellar/stellar-sdk";
import { sha512 } from "@noble/hashes/sha512";
import * as ed from "@noble/ed25519";

// noble ed25519 v2 sync sha512 setup (same as tools/sign.mjs)
ed.etc.sha512Sync = (...msgs: Uint8Array[]) => sha512(ed.etc.concatBytes(...msgs));

const TAG_C = 0x01;
const TAG_G = 0x02;

function encodeAddr(strkey: string): Uint8Array {
  if (StrKey.isValidContract(strkey)) {
    const raw = StrKey.decodeContract(strkey);
    const out = new Uint8Array(33);
    out[0] = TAG_C;
    out.set(raw, 1);
    return out;
  }
  if (StrKey.isValidEd25519PublicKey(strkey)) {
    const raw = StrKey.decodeEd25519PublicKey(strkey);
    const out = new Uint8Array(33);
    out[0] = TAG_G;
    out.set(raw, 1);
    return out;
  }
  throw new Error(`buildSpendPayload: unrecognised address type: ${strkey}`);
}

/**
 * §4 canonical payload bytes — fixed 139-byte raw binary layout.
 * Matches tools/sign.mjs buildPayload().
 */
export function buildSpendPayload(
  vault: string,
  op: bigint | number,
  amount: bigint,
  token: string,
  recipient: string,
  nonce: bigint,
  expiryS: bigint,
): Uint8Array {
  const buf = new DataView(new ArrayBuffer(139));
  const u8 = new Uint8Array(buf.buffer);

  u8.set(encodeAddr(vault), 0);
  u8.set(encodeAddr(token), 33);
  u8.set(encodeAddr(recipient), 66);

  const opBig = BigInt(op);
  buf.setBigUint64(99, opBig & BigInt("0xffffffffffffffff"), false);

  const amtBig = BigInt(amount);
  const mask64 = (BigInt(1) << BigInt(64)) - BigInt(1);
  buf.setBigUint64(107, (amtBig >> BigInt(64)) & mask64, false);
  buf.setBigUint64(115, amtBig & mask64, false);

  buf.setBigUint64(123, BigInt(nonce) & BigInt("0xffffffffffffffff"), false);
  buf.setBigUint64(131, BigInt(expiryS) & BigInt("0xffffffffffffffff"), false);

  return u8;
}

export function signEd25519Seed(seed32: Uint8Array, payloadBytes: Uint8Array): Uint8Array {
  return ed.sign(payloadBytes, seed32);
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().replace(/^0x/, "");
  if (clean.length % 2 !== 0) throw new Error("hex length must be even");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}
