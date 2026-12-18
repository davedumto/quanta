import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEMO_PAYOUT_CAP, PASSPORT_TX, evaluate, formatXlm, receiptHref, scenarios,
} from "../lib/rehearsal.ts";
import type { Signature, StageId } from "../lib/rehearsal.ts";

test("all three fixtures match the recorded Grace/Strict spending path", () => {
  assert.deepEqual(scenarios.map((x) => evaluate(x.id, x.preset).allowed), [true, false, true]);
  assert.deepEqual(scenarios.map((x) => formatXlm(x.amountStroops)), ["1.00", "1.00", "0.50"]);
  assert.equal(formatXlm(DEMO_PAYOUT_CAP), "10.00");
});

test("replay alternate signatures change the outcome without creating a receipt", () => {
  const other = (name: Signature): Signature => name === "ed25519" ? "ml-dsa-65" : "ed25519";
  for (const scenario of scenarios) {
    const result = evaluate(scenario.id, other(scenario.preset));
    assert.equal(result.allowed, scenario.receipt.expectation === "rejected");
    assert.equal(result.receipt, null);
  }
});

test("historical receipt and anchor URLs come from the checked-in evidence", () => {
  const source = readFileSync(new URL("../../EVIDENCE.md", import.meta.url), "utf8");
  for (const scenario of scenarios) {
    const result = evaluate(scenario.id, scenario.preset);
    assert.equal(result.receipt?.hash, scenario.receipt.hash);
    assert.ok(source.includes(receiptHref(scenario.receipt.hash)));
  }
  assert.ok(source.includes(receiptHref(PASSPORT_TX)));
});

test("unknown inputs fail closed instead of returning a fabricated approval", () => {
  assert.throws(() => evaluate("future-case" as StageId, "ed25519"), RangeError);
  assert.throws(() => evaluate("grace", "unsupported" as Signature), RangeError);
  assert.throws(() => receiptHref("https://example.com"), RangeError);
});

test("replaying a case does not mutate the fixture or issuance state", () => {
  const outcomes = Array.from({ length: 4 }, () => evaluate("cutover", "ed25519"));
  assert.ok(Object.isFrozen(scenarios));
  assert.ok(Object.isFrozen(scenarios[1]));
  assert.ok(Object.isFrozen(scenarios[1].receipt));
  for (const outcome of outcomes) assert.deepEqual(outcome, outcomes[0]);
});


test("every case keeps its own receipt and recognizable replay label", () => {
  assert.equal(new Set(scenarios.map((item) => item.id)).size, scenarios.length);
  assert.equal(new Set(scenarios.map((item) => item.receipt.hash)).size, scenarios.length);
  assert.equal(new Set(scenarios.map((item) => item.runLabel)).size, scenarios.length);
  for (const item of scenarios) {
    assert.equal(item.id, item.receipt.caseId);
    assert.equal(item.preset, item.receipt.signature);
    assert.ok(item.amountStroops <= DEMO_PAYOUT_CAP);
  }
});