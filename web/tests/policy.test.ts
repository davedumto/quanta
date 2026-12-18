import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PER_PERIOD_CAP, PER_TX_CAP, simulateSpend } from "../lib/policy.ts";
import type { SpendInput } from "../lib/policy.ts";
import { evidence, txHref } from "../lib/evidence.ts";

const XLM = 10_000_000;
const base: SpendInput = { strict: false, amountStroops: XLM, spentStroops: 0, opsEd: false, ownerEd: false, pq: null, pqStale: false };
const run = (over: Partial<SpendInput>) => simulateSpend({ ...base, ...over });

test("caps match the demo vault initialisation", () => {
  const demo = readFileSync(new URL("../../scripts/demo.mjs", import.meta.url), "utf8");
  assert.ok(demo.includes(`"--per_tx_cap",     "${PER_TX_CAP}"`));
  assert.ok(demo.includes(`"--per_period_cap", "${PER_PERIOD_CAP}"`));
});

test("Grace under cap needs the ops Ed25519 key, and ML-DSA alone is not enough", () => {
  assert.equal(run({ opsEd: true }).ok, true);
  assert.equal(run({ pq: "ml-dsa-65" }).trap, "Unauthorized");
});

test("Strict under cap rejects Ed25519 alone and accepts every ML-DSA level", () => {
  assert.equal(run({ strict: true, opsEd: true }).trap, "Unauthorized");
  for (const pq of ["ml-dsa-44", "ml-dsa-65", "ml-dsa-87"] as const) assert.equal(run({ strict: true, pq }).ok, true);
});

test("OverCap is hybrid in both modes", () => {
  for (const strict of [false, true]) {
    const amountStroops = 15 * XLM;
    assert.equal(run({ strict, amountStroops, ownerEd: true }).trap, "Unauthorized");
    assert.equal(run({ strict, amountStroops, pq: "ml-dsa-65" }).trap, "Unauthorized");
    assert.equal(run({ strict, amountStroops, opsEd: true, pq: "ml-dsa-65" }).trap, "Unauthorized");
    assert.equal(run({ strict, amountStroops, ownerEd: true, pq: "ml-dsa-65" }).ok, true);
  }
});

test("the period ceiling traps before any signature check", () => {
  const r = run({ amountStroops: 20 * XLM, spentStroops: 16 * XLM, ownerEd: true, pq: "ml-dsa-65" });
  assert.equal(r.trap, "CapExceeded");
  assert.equal(r.checks.find((c) => c.id === "auth")?.status, "skip");
  assert.equal(run({ amountStroops: 10 * XLM, spentStroops: 20 * XLM, opsEd: true }).ok, true, "exactly at the ceiling is allowed");
});

test("stale ML-DSA slots trap with StaleKey", () => {
  assert.equal(run({ strict: true, pq: "ml-dsa-65", pqStale: true }).trap, "StaleKey");
});

test("recorded paths point at transactions listed in EVIDENCE.md", () => {
  const source = readFileSync(new URL("../../EVIDENCE.md", import.meta.url), "utf8");
  const cases: Partial<SpendInput>[] = [
    { opsEd: true },
    { amountStroops: 15 * XLM, ownerEd: true, pq: "ml-dsa-65" },
    { strict: true, opsEd: true },
    { strict: true, pq: "ml-dsa-44" },
    { strict: true, pq: "ml-dsa-65" },
    { strict: true, pq: "ml-dsa-87" },
  ];
  for (const c of cases) {
    const tx = run(c).recorded?.tx;
    assert.ok(tx, JSON.stringify(c));
    assert.ok(source.includes(txHref(tx)));
  }
  for (const row of evidence) if (row.tx) assert.ok(source.includes(txHref(row.tx)), row.step);
});

test("invalid amounts fail closed", () => {
  assert.throws(() => run({ amountStroops: 0 }), RangeError);
  assert.throws(() => run({ spentStroops: -1 }), RangeError);
});
