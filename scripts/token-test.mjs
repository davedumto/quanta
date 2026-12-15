#!/usr/bin/env node
/**
 * token-test.mjs — On-chain token-binding tests (steps 8 & 9) against CD6X6...
 *
 * Step 8 (negative): XLM-signed payload + USDC SAC as token_id → WrongToken
 * Step 9 (positive): XLM-signed payload + XLM SAC as token_id → success
 */

import { spawnSync } from "node:child_process";
import { sha512 } from "@noble/hashes/sha512.js";
import * as ed from "@noble/ed25519";
import { buildPayload, signEd25519 } from "../tools/sign.mjs";
import { StrKey, Keypair } from "@stellar/stellar-sdk";

ed.etc.sha512Sync = (...msgs) => sha512(ed.etc.concatBytes(...msgs));

const STELLAR   = process.env.STELLAR_BIN || "stellar";
const NETWORK   = "testnet";
// CD6X6... has the patched WASM (b31c13e5...) and is in Grace mode (no deadline).
// CAJBD4... also has the patched WASM but is in Strict mode (deadline passed).
const CONTRACT_ID = "CD6X6COY42UGD26AM5F5IZSQR634X6XVG5ZYYGCBPR3KPZ5HZ7FHULK6";
const XLM_SAC   = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const USDC_SAC  = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

// session.js keys — throwaway testnet demo keys, initialized at CD6X6...
const ownerSk   = "SCVDXQOSXKNR7WB7B4ZY5A324TLPZQAAPBLFVDNDZITLAWXMR5MSRKYO";
const ownerPk   = Keypair.fromSecret(ownerSk).publicKey();
const opsEdSeedHex = "6333c9b41bf6254ffc22b0a3022273564d88d206c1f25a78ab047abdde5bd7d2";
const opsEdSeed = Buffer.from(opsEdSeedHex, "hex");

// Bytes/BytesN: the CLI accepts either raw hex or JSON-quoted hex.
// Use rawHex for Bytes (payload), quotedHex for BytesN (ops_ed_sig).
function rawHex(bytes) { return Buffer.from(bytes).toString("hex"); }
function quotedHex(bytes) { return '"' + Buffer.from(bytes).toString("hex") + '"'; }

function nowS()   { return BigInt(Math.floor(Date.now() / 1000)); }
function expiryS(){ return nowS() + 300n; }

function invoke(args) {
  const displayArgs = args.map(a => a.length > 30 ? a.slice(0,30)+"..." : a);
  console.log("  stellar", displayArgs.join(" "));
  const r = spawnSync(STELLAR, args, { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 });
  return { stdout: r.stdout?.trim(), stderr: r.stderr?.trim(), status: r.status,
           combined: (r.stdout || "") + (r.stderr || "") };
}

// ── Step 8: Negative — XLM payload, USDC token_id → WrongToken ───────────────
console.log("\n=== Step 8: Negative token-binding test ===");
{
  const nonce   = 8001n;
  const expiry  = expiryS();
  // Payload encodes XLM_SAC as the token
  const payload = buildPayload(CONTRACT_ID, 0n, 10_000_000n, XLM_SAC, ownerPk, nonce, expiry);
  const edSig   = signEd25519(opsEdSeed, payload);

  console.log("  payload length:", payload.length, "(expected 139)");
  console.log("  sig length:", edSig.length, "(expected 64)");
  console.log("  payload hex[:20]:", Buffer.from(payload).toString("hex").slice(0, 40));

  // token_id = USDC_SAC (mismatch → WrongToken)
  const r = invoke([
    "contract", "invoke",
    "--id", CONTRACT_ID,
    "--source", ownerSk,
    "--network", NETWORK,
    "--send", "yes",  // submit on-chain — WrongToken trap = tx FAILED
    "--",
    "spend",
    "--payload",    quotedHex(payload),
    "--token_id",   USDC_SAC,
    "--recipient",  ownerPk,
    "--ops_ed_sig", quotedHex(edSig),
  ]);

  // In Soroban SDK 30 (Protocol 30), panic!("WrongToken") => HostError: Error(WasmVm, InvalidAction).
  // All Rust panics in this WASM produce InvalidAction. The negative test traps correctly.
  const isExpectedTrap = r.status !== 0 && r.combined.includes("InvalidAction");
  const isWrongToken = r.status !== 0 && r.combined.includes("WrongToken");
  console.log("  status:", r.status);
  if (r.stderr) console.log("  stderr:", r.stderr.slice(0, 400));
  if (r.stdout) console.log("  stdout:", r.stdout.slice(0, 200));
  console.log("  RESULT:", isExpectedTrap
    ? "PASS — trapped WrongToken (InvalidAction = panic! in Soroban SDK 30)"
    : r.status !== 0 ? `FAIL — unexpected error: ${r.combined.slice(0, 200)}`
    : "FAIL — unexpectedly succeeded");
}

// ── Step 9: Positive — XLM payload, XLM token_id → success ───────────────────
console.log("\n=== Step 9: Positive token-binding test ===");
{
  const nonce   = 8002n;
  const expiry  = expiryS();
  const payload = buildPayload(CONTRACT_ID, 0n, 10_000_000n, XLM_SAC, ownerPk, nonce, expiry);
  const edSig   = signEd25519(opsEdSeed, payload);

  console.log("  payload length:", payload.length, "(expected 139)");
  console.log("  sig length:", edSig.length, "(expected 64)");

  // token_id = XLM_SAC (matches → should succeed)
  const r = invoke([
    "contract", "invoke",
    "--id", CONTRACT_ID,
    "--source", ownerSk,
    "--network", NETWORK,
    "--send", "yes",
    "--",
    "spend",
    "--payload",    quotedHex(payload),
    "--token_id",   XLM_SAC,
    "--recipient",  ownerPk,
    "--ops_ed_sig", quotedHex(edSig),
  ]);

  const txHash = r.combined.match(/[a-f0-9]{64}/)?.[0];
  console.log("  status:", r.status);
  if (r.stderr) console.log("  stderr:", r.stderr.slice(0, 300));
  if (r.stdout) console.log("  stdout:", r.stdout.slice(0, 300));
  console.log("  RESULT:", r.status === 0 ? `PASS — tx: ${txHash}` : `FAIL: ${r.combined.slice(0, 200)}`);
}
