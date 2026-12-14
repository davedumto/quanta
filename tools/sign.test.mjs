/**
 * sign.test.mjs — node --test: payload encoding and fixture parity.
 *
 * Key fixture parity assertion: each fixture's payload_hex encodes the stated
 * (vault, op, amount, token, recip, nonce, expiry) exactly as buildPayload() would.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildPayload, signEd25519, signMlDsa, verifyMlDsa, verifyEd25519 } from "./sign.mjs";
import { keygenEd25519, keygenMlDsa } from "./keygen.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURES = resolve(ROOT, "scripts", "fixtures");

function loadFixture(name) {
  return JSON.parse(readFileSync(resolve(FIXTURES, `${name}.json`), "utf8"));
}

// ── Payload encoding ──────────────────────────────────────────────────────────

// §4 fixed-length raw binary: always 139 bytes regardless of address types
test("buildPayload: length is 139 bytes for C+C+C addresses", () => {
  const p = buildPayload(
    "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
    0n, 50_000_000n,
    "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFCT4",
    "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAK3IM",
    1n, 9_999_999_999n,
  );
  assert.equal(p.length, 139);
});

test("buildPayload: length is 139 bytes for C+C+G addresses", () => {
  const p = buildPayload(
    "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
    0n, 50_000_000n,
    "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFCT4",
    "GDTTJ2TMFNRFPXTSGVPEOKVALJGEQ7TLIY6AFHWTA3PS6ANVMNVVRS3E",
    1n, 9_999_999_999n,
  );
  assert.equal(p.length, 139);
});

test("buildPayload: deterministic — same args → same bytes", () => {
  const args = [
    "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
    0n, 50_000_000n,
    "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFCT4",
    "GDTTJ2TMFNRFPXTSGVPEOKVALJGEQ7TLIY6AFHWTA3PS6ANVMNVVRS3E",
    1n, 9_999_999_999n,
  ];
  const a = buildPayload(...args);
  const b = buildPayload(...args);
  assert.deepEqual(a, b);
});

test("buildPayload: different nonce → different bytes", () => {
  const base = [
    "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
    0n, 50_000_000n,
    "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFCT4",
    "GDTTJ2TMFNRFPXTSGVPEOKVALJGEQ7TLIY6AFHWTA3PS6ANVMNVVRS3E",
  ];
  const a = buildPayload(...base, 1n, 9_999_999_999n);
  const b = buildPayload(...base, 2n, 9_999_999_999n);
  assert.notDeepEqual(a, b);
});

// ── Fixture parity: payload_hex matches re-built payload ──────────────────────

for (const name of ["ed25519", "tier44", "tier65", "tier87"]) {
  test(`fixture ${name}: payload_hex matches buildPayload(fixture constants)`, () => {
    const f = loadFixture(name);
    const rebuilt = buildPayload(
      f.vault, BigInt(f.op), BigInt(f.amount),
      f.token, f.recip,
      BigInt(f.nonce), BigInt(f.expiry_s),
    );
    assert.equal(
      Buffer.from(rebuilt).toString("hex"),
      f.payload_hex,
      `payload_hex mismatch in ${name}.json`,
    );
  });
}

// ── Fixture parity: sig verifies against payload_hex ─────────────────────────

test("fixture ed25519: sig verifies against stored payload", () => {
  const f = loadFixture("ed25519");
  const pk  = Buffer.from(f.pk_hex, "hex");
  const sig = Buffer.from(f.sig_hex, "hex");
  const msg = Buffer.from(f.payload_hex, "hex");
  assert.equal(verifyEd25519(pk, msg, sig), true);
});

test("fixture ed25519: tampered payload fails verify", () => {
  const f = loadFixture("ed25519");
  const pk  = Buffer.from(f.pk_hex, "hex");
  const sig = Buffer.from(f.sig_hex, "hex");
  const msg = Buffer.from(f.payload_hex, "hex");
  msg[0] ^= 0xff;
  assert.equal(verifyEd25519(pk, msg, sig), false);
});

for (const [name, tier] of [["tier44", 44], ["tier65", 65], ["tier87", 87]]) {
  test(`fixture ${name}: sig verifies against stored payload`, () => {
    const f = loadFixture(name);
    const pk  = Buffer.from(f.pk_hex, "hex");
    const sig = Buffer.from(f.sig_hex, "hex");
    const msg = Buffer.from(f.payload_hex, "hex");
    assert.equal(verifyMlDsa(tier, pk, msg, sig), true);
  });

  test(`fixture ${name}: tampered payload fails verify`, () => {
    const f = loadFixture(name);
    const pk  = Buffer.from(f.pk_hex, "hex");
    const sig = Buffer.from(f.sig_hex, "hex");
    const msg = Buffer.from(f.payload_hex, "hex");
    msg[0] ^= 0xff;
    assert.equal(verifyMlDsa(tier, pk, msg, sig), false);
  });
}

// ── Cross-fixture: sigs don't cross-validate ─────────────────────────────────

test("ML-DSA-65 sig does not verify against tier44 pk", () => {
  const f44 = loadFixture("tier44");
  const f65 = loadFixture("tier65");
  // tier44 pk is wrong length for tier65 — expect throw
  const pk44 = Buffer.from(f44.pk_hex, "hex");
  const sig65 = Buffer.from(f65.sig_hex, "hex");
  const msg   = Buffer.from(f65.payload_hex, "hex");
  assert.throws(() => verifyMlDsa(65, pk44, msg, sig65));
});
