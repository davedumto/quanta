/**
 * keygen.test.mjs — node --test: key generation round-trip tests.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { keygenEd25519, keygenMlDsa } from "./keygen.mjs";
import { verifyEd25519, verifyMlDsa, signEd25519, signMlDsa, buildPayload } from "./sign.mjs";

const VAULT  = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM";
const TOKEN  = "GDTTJ2TMFNRFPXTSGVPEOKVALJGEQ7TLIY6AFHWTA3PS6ANVMNVVRS3E";
const RECIP  = "GB6VTRLCHXKAU5FKJVNDFLDELU5T7FO25LSMEK7CKR3N22SIN5ZYFLMX";
const payload = buildPayload(VAULT, 0n, 50_000_000n, TOKEN, RECIP, 1n, 9_999_999_999n);

test("keygenEd25519: pk is 32 bytes", () => {
  const { pk } = keygenEd25519(new Uint8Array(32).fill(0x02));
  assert.equal(pk.length, 32);
});

test("keygenEd25519: same seed → same pk", () => {
  const seed = new Uint8Array(32).fill(0x07);
  const a = keygenEd25519(seed);
  const b = keygenEd25519(seed);
  assert.deepEqual(a.pk, b.pk);
});

test("keygenEd25519: different seeds → different pks", () => {
  const a = keygenEd25519(new Uint8Array(32).fill(0x01));
  const b = keygenEd25519(new Uint8Array(32).fill(0x02));
  assert.notDeepEqual(a.pk, b.pk);
});

for (const tier of [44, 65, 87]) {
  test(`keygenMlDsa(${tier}): pk is correct size`, () => {
    const sizes = { 44: 1312, 65: 1952, 87: 2592 };
    const { pk } = keygenMlDsa(tier, new Uint8Array(32).fill(0x01));
    assert.equal(pk.length, sizes[tier]);
  });

  test(`keygenMlDsa(${tier}): sk is correct size`, () => {
    const sizes = { 44: 2560, 65: 4032, 87: 4896 };
    const { sk } = keygenMlDsa(tier, new Uint8Array(32).fill(0x01));
    assert.equal(sk.length, sizes[tier]);
  });

  test(`keygenMlDsa(${tier}): same seed → same pk`, () => {
    const seed = new Uint8Array(32).fill(0x03);
    const a = keygenMlDsa(tier, seed);
    const b = keygenMlDsa(tier, seed);
    assert.deepEqual(a.pk, b.pk);
  });
}

test("keygenEd25519: sign then verify (round-trip)", () => {
  const { sk, pk } = keygenEd25519(new Uint8Array(32).fill(0x02));
  const sig = signEd25519(sk, payload);
  assert.equal(verifyEd25519(pk, payload, sig), true);
});

test("keygenEd25519: wrong msg → verify false", () => {
  const { sk, pk } = keygenEd25519(new Uint8Array(32).fill(0x02));
  const sig = signEd25519(sk, payload);
  const tampered = payload.slice();
  tampered[0] ^= 0xff;
  assert.equal(verifyEd25519(pk, tampered, sig), false);
});

for (const tier of [44, 65, 87]) {
  test(`ML-DSA-${tier}: sign then verify (round-trip)`, () => {
    const { sk, pk } = keygenMlDsa(tier, new Uint8Array(32).fill(0x01));
    const sig = signMlDsa(tier, sk, payload);
    assert.equal(verifyMlDsa(tier, pk, payload, sig), true);
  });

  test(`ML-DSA-${tier}: wrong msg → verify false`, () => {
    const { sk, pk } = keygenMlDsa(tier, new Uint8Array(32).fill(0x01));
    const sig = signMlDsa(tier, sk, payload);
    const tampered = payload.slice();
    tampered[0] ^= 0xff;
    assert.equal(verifyMlDsa(tier, pk, tampered, sig), false);
  });
}
