#!/usr/bin/env node
/**
 * tools/verify-passport.mjs — Verify the on-chain passport anchor.
 *
 * Usage (hex mode):
 *   node tools/verify-passport.mjs <CONTRACT_ID> <expected_hex>
 *
 * Usage (file mode):
 *   node tools/verify-passport.mjs <CONTRACT_ID> --file <passport.json>
 *   Reads the canonical passport JSON, computes SHA-256, and compares to the
 *   on-chain anchor. This is the authoritative verification path (§7).
 *
 * T24 limit: anchor_passport stores a 32-byte opaque hash — it does NOT enforce
 * the document's contents on-chain. Owner auth required to overwrite.
 */

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const STELLAR  = process.env.STELLAR_BIN || "stellar";
const NETWORK  = "testnet";

const [,, contractId, secondArg, thirdArg] = process.argv;
if (!contractId || !secondArg) {
  console.error("Usage: node tools/verify-passport.mjs <CONTRACT_ID> <expected_hex>");
  console.error("       node tools/verify-passport.mjs <CONTRACT_ID> --file <passport.json>");
  process.exit(2);
}

let expectedHex;
if (secondArg === "--file") {
  if (!thirdArg) {
    console.error("--file requires a path argument");
    process.exit(2);
  }
  let jsonContent;
  try {
    jsonContent = readFileSync(thirdArg, "utf8");
  } catch (e) {
    console.error(`Cannot read file: ${thirdArg}: ${e.message}`);
    process.exit(2);
  }
  // Validate it parses as JSON (canonical check)
  try { JSON.parse(jsonContent); } catch (e) {
    console.error(`Invalid JSON in ${thirdArg}: ${e.message}`);
    process.exit(2);
  }
  expectedHex = createHash("sha256").update(jsonContent).digest("hex");
  console.log(`file:           ${thirdArg}`);
  console.log(`file SHA-256:   ${expectedHex}`);
} else {
  expectedHex = secondArg;
  if (!/^[0-9a-fA-F]{64}$/.test(expectedHex)) {
    console.error("expected_hex must be 64 hex characters (32 bytes)");
    process.exit(2);
  }
}

const r = spawnSync(STELLAR, [
  "contract", "invoke",
  "--id", contractId,
  "--source-account", "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN",
  "--network", NETWORK,
  "--send=no",
  "--",
  "get_passport",
], { encoding: "utf8", maxBuffer: 2 * 1024 * 1024 });

if (r.status !== 0) {
  const msg = (r.stdout || "") + (r.stderr || "");
  if (msg.includes("NoPassport")) {
    console.error("FAIL: no passport anchored on this contract");
  } else {
    console.error("FAIL: get_passport call failed:", msg.slice(0, 300));
  }
  process.exit(1);
}

let onChainHex, anchoredAt;
try {
  const parsed = JSON.parse(r.stdout?.trim() || "null");
  if (!Array.isArray(parsed) || parsed.length < 2) throw new Error("unexpected shape");
  const raw = parsed[0];
  onChainHex = typeof raw === "string" ? raw.replace(/^0x/, "") : Buffer.from(raw).toString("hex");
  anchoredAt = parsed[1];
} catch (e) {
  console.error("FAIL: could not parse get_passport output:", r.stdout?.slice(0, 200), e.message);
  process.exit(1);
}

const expected = expectedHex.toLowerCase();
const actual   = onChainHex.toLowerCase();

console.log(`on-chain hash:  ${actual}`);
console.log(`expected hash:  ${expected}`);
console.log(`anchored at:    ${anchoredAt ? new Date(Number(anchoredAt) * 1000).toISOString() : "unknown"}`);

if (actual === expected) {
  console.log("PASS: passport hash matches");
  process.exit(0);
} else {
  console.error("FAIL: passport hash MISMATCH");
  process.exit(1);
}
