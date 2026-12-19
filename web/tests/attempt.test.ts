import test from "node:test";
import assert from "node:assert/strict";
import { attempt } from "../lib/attempt.ts";
import type { Keys } from "../lib/attempt.ts";

const opens = (strict: boolean, amount: 1 | 15 | 40) =>
  (["ed", "pq", "both"] as Keys[]).filter((keys) => attempt({ strict, amount, keys }).ok);

test("each sentence opens the vault only with the keys the contract asks for", () => {
  assert.deepEqual(opens(false, 1), ["ed", "both"]);
  assert.deepEqual(opens(true, 1), ["pq", "both"]);
  assert.deepEqual(opens(false, 15), ["both"]);
  assert.deepEqual(opens(true, 15), ["both"]);
  assert.deepEqual(opens(false, 40), []);
  assert.deepEqual(opens(true, 40), []);
});

test("only paths from the recorded run link to Testnet", () => {
  const step = (strict: boolean, amount: 1 | 15 | 40, keys: Keys) => attempt({ strict, amount, keys }).recorded?.step;
  assert.equal(step(false, 1, "ed"), "4");
  assert.equal(step(true, 1, "ed"), "9");
  assert.equal(step(true, 1, "pq"), "10");
  assert.equal(step(false, 15, "both"), "6");
  assert.equal(step(true, 1, "both"), undefined);
  assert.equal(step(true, 15, "both"), undefined);
});
