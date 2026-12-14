/**
 * tools/ml-dsa-size-load-gate.test.mjs
 *
 * Unit tests for the §10.1 ML-DSA size and load gate harness.
 * Run with: node --test tools/ml-dsa-size-load-gate.test.mjs
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { runGate } from "./ml-dsa-size-load-gate.mjs";

// Run once and share result
let result;
test("gate runs without error", async () => {
  result = await runGate();
  assert.ok(result, "runGate returned a result");
});

test("gzipped bundle size is a positive number", () => {
  assert.ok(result.gzBytes > 0, `gzBytes=${result.gzBytes}`);
  assert.ok(result.gzKB > 0, `gzKB=${result.gzKB}`);
});

test("gzipped bundle size is under 2 MB (2048 KB)", () => {
  assert.ok(
    result.gzKB < 2048,
    `gzKB=${result.gzKB.toFixed(3)} exceeds 2048 KB limit`
  );
});

test("cold import time is a positive finite number", () => {
  assert.ok(Number.isFinite(result.importMs) && result.importMs > 0,
    `importMs=${result.importMs}`);
});

test("simulated laptop total load is computed correctly", () => {
  const expected = result.laptopTransferMs + result.importMs;
  assert.ok(
    Math.abs(result.laptopTotalMs - expected) < 0.001,
    `laptopTotalMs mismatch: ${result.laptopTotalMs} vs ${expected}`
  );
});

test("sign time is a positive finite number", () => {
  assert.ok(Number.isFinite(result.signMs) && result.signMs > 0,
    `signMs=${result.signMs}`);
});

test("sign time is under 2 seconds", () => {
  assert.ok(
    result.signMs < 2000,
    `signMs=${result.signMs.toFixed(3)} exceeds 2000 ms limit`
  );
});

test("signature is valid", () => {
  assert.equal(result.signatureValid, true);
});

test("checks.pass reflects all three sub-checks", () => {
  const expected = result.checks.sizePass && result.checks.loadPass && result.checks.signPass;
  assert.equal(result.checks.pass, expected);
});

test("laptop total load is under 2 seconds (§10.1 pass criterion)", () => {
  assert.ok(
    result.laptopTotalMs < 2000,
    `laptopTotalMs=${result.laptopTotalMs.toFixed(3)} ms exceeds 2000 ms limit`
  );
});
