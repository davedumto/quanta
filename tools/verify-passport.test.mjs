import { test, describe } from "node:test";
import assert from "node:assert/strict";

// Unit tests for verify-passport argument validation logic (extracted inline).
// The tool is a CLI script; we test the validation rules here rather than
// spawning a subprocess, which would require a live testnet contract.

function validateArgs(contractId, expectedHex) {
  if (!contractId || !expectedHex) return { ok: false, reason: "missing args" };
  if (!/^[0-9a-fA-F]{64}$/.test(expectedHex)) return { ok: false, reason: "bad hex" };
  if (!contractId.startsWith("C") || contractId.length !== 56) return { ok: false, reason: "bad contract id" };
  return { ok: true };
}

describe("verify-passport arg validation", () => {
  test("accepts valid contract id and 64-char hex", () => {
    const result = validateArgs(
      "CDJUX2UD4A5ZY2PCCJFSAIKMVSCLLX3OYLLVO5NUSIRJO3CZDJ54VDD5",
      "ab".repeat(32),
    );
    assert.equal(result.ok, true);
  });

  test("rejects missing contract id", () => {
    const result = validateArgs(undefined, "ab".repeat(32));
    assert.equal(result.ok, false);
    assert.match(result.reason, /missing/);
  });

  test("rejects missing expected hex", () => {
    const result = validateArgs("CDJUX2UD4A5ZY2PCCJFSAIKMVSCLLX3OYLLVO5NUSIRJO3CZDJ54VDD5", undefined);
    assert.equal(result.ok, false);
    assert.match(result.reason, /missing/);
  });

  test("rejects hex shorter than 64 chars", () => {
    const result = validateArgs(
      "CDJUX2UD4A5ZY2PCCJFSAIKMVSCLLX3OYLLVO5NUSIRJO3CZDJ54VDD5",
      "ab".repeat(31),
    );
    assert.equal(result.ok, false);
    assert.match(result.reason, /bad hex/);
  });

  test("rejects hex longer than 64 chars", () => {
    const result = validateArgs(
      "CDJUX2UD4A5ZY2PCCJFSAIKMVSCLLX3OYLLVO5NUSIRJO3CZDJ54VDD5",
      "ab".repeat(33),
    );
    assert.equal(result.ok, false);
    assert.match(result.reason, /bad hex/);
  });

  test("rejects non-hex characters", () => {
    const result = validateArgs(
      "CDJUX2UD4A5ZY2PCCJFSAIKMVSCLLX3OYLLVO5NUSIRJO3CZDJ54VDD5",
      "zz".repeat(32),
    );
    assert.equal(result.ok, false);
    assert.match(result.reason, /bad hex/);
  });

  test("accepts lowercase hex", () => {
    const result = validateArgs(
      "CDJUX2UD4A5ZY2PCCJFSAIKMVSCLLX3OYLLVO5NUSIRJO3CZDJ54VDD5",
      "deadbeef".repeat(8),
    );
    assert.equal(result.ok, true);
  });

  test("accepts uppercase hex", () => {
    const result = validateArgs(
      "CDJUX2UD4A5ZY2PCCJFSAIKMVSCLLX3OYLLVO5NUSIRJO3CZDJ54VDD5",
      "DEADBEEF".repeat(8),
    );
    assert.equal(result.ok, true);
  });
});

describe("verify-passport hash comparison logic", () => {
  function compareHash(onChain, expected) {
    return onChain.toLowerCase() === expected.toLowerCase();
  }

  test("match returns true when hashes are equal", () => {
    assert.equal(compareHash("ab".repeat(32), "ab".repeat(32)), true);
  });

  test("match is case-insensitive", () => {
    assert.equal(compareHash("ABCD".repeat(16), "abcd".repeat(16)), true);
  });

  test("mismatch returns false", () => {
    assert.equal(compareHash("ab".repeat(32), "cd".repeat(32)), false);
  });

  test("differs by one byte returns false", () => {
    const base = "ab".repeat(32);
    const altered = "ac" + base.slice(2);
    assert.equal(compareHash(base, altered), false);
  });
});
