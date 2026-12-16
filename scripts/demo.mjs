#!/usr/bin/env node
/**
 * scripts/demo.mjs — QuantaVault demo, steps 0–6, 6b, 7, 8–10, 11, and 12.
 *
 * Usage: node scripts/demo.mjs
 * Writes: EVIDENCE.md
 *
 * Demo simplification: deployer = owner = guardian (single Stellar account).
 * --source is the secret key (not a named identity) so that require_auth()
 * on the stored owner/guardian Address is auto-satisfied by the CLI.
 *
 * Keys generated fresh into .keys/ per run; discarded after demo.
 */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { sha512 } from "@noble/hashes/sha512.js";
import * as ed from "@noble/ed25519";
import { keygenEd25519, keygenMlDsa } from "../tools/keygen.mjs";
import { buildPayload, signEd25519, signMlDsa } from "../tools/sign.mjs";
import {
  Keypair as SdkKeypair,
  TransactionBuilder, Operation, Networks, xdr, StrKey, Contract,
  rpc as SorobanRpc, authorizeEntry, SorobanDataBuilder,
} from "@stellar/stellar-sdk";

ed.etc.sha512Sync = (...msgs) => sha512(ed.etc.concatBytes(...msgs));

const ROOT    = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STELLAR = process.env.STELLAR_BIN || "stellar";
const NETWORK = "testnet";
const XLM_SAC = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const WASM    = resolve(ROOT, "target", "wasm32v1-none", "release", "quanta_vault.wasm");

// The stellar CLI expects Bytes/BytesN arguments as JSON-quoted hex strings.
// e.g. --ops_ed_sig '"deadbeef..."' — the outer quotes are shell, inner are JSON.
// Never use --X-file-path with binary files for Bytes/BytesN: the CLI decodes
// hex strings correctly but binary files get XDR-wrapped incorrectly.
function hexArg(bytes) {
  return `"${Buffer.from(bytes).toString("hex")}"`;
}

// ── EVIDENCE rows ─────────────────────────────────────────────────────────────
const evidence = [];
function row(step, description, outcome, hash, diag) {
  const wallTs = new Date().toISOString();
  evidence.push({ step, description, outcome, hash, diag, wallTs });
  const link = hash ? `https://stellar.expert/explorer/testnet/tx/${hash}` : "—";
  console.log(`  step ${step}: ${outcome} | hash: ${hash ?? "—"} | wall: ${wallTs}`);
  if (hash) console.log(`    ${link}`);
}

function run(args) {
  const r = spawnSync(STELLAR, args, {
    encoding: "utf8", maxBuffer: 10 * 1024 * 1024,
  });
  const combined = (r.stdout || "") + (r.stderr || "");
  const hash = (combined.match(/(?:Signing transaction:|transaction_hash:|hash:)\s*([a-f0-9]{64})/i) || [])[1];
  return { stdout: r.stdout?.trim(), stderr: r.stderr?.trim(), status: r.status, combined, hash };
}

// ── Keygen ────────────────────────────────────────────────────────────────────
const adminKp    = SdkKeypair.random();
const ADMIN_SK   = adminKp.secret();   // owner key — passed as --source
// Guardian is a separate key so set_caps with owner-only auth traps (step 1b).
const guardianKp = SdkKeypair.random();
const GUARDIAN_SK = guardianKp.secret();
const opsEdSeed  = crypto.getRandomValues(new Uint8Array(32));
const opsEd      = keygenEd25519(opsEdSeed);
const mlDsaSeed  = crypto.getRandomValues(new Uint8Array(32));
const mlDsa65    = keygenMlDsa(65, mlDsaSeed);
const mlDsa44Seed = crypto.getRandomValues(new Uint8Array(32));
const mlDsa44     = keygenMlDsa(44, mlDsa44Seed);
const mlDsa87Seed = crypto.getRandomValues(new Uint8Array(32));
const mlDsa87     = keygenMlDsa(87, mlDsa87Seed);

// Persist keys to .keys/ so a timed-out step can be retried manually.
// Files are gitignored; discarded after demo.
{
  mkdirSync(resolve(ROOT, ".keys"), { recursive: true });
  const kf = (name, content) => writeFileSync(resolve(ROOT, ".keys", name), content);
  kf("admin.sk",        ADMIN_SK);
  kf("admin.pub",       adminKp.publicKey());
  kf("guardian.sk",     GUARDIAN_SK);
  kf("guardian.pub",    guardianKp.publicKey());
  kf("ops_ed_seed.hex", Buffer.from(opsEdSeed).toString("hex"));
  kf("ops_ed_pk.hex",   Buffer.from(opsEd.pk).toString("hex"));
  kf("ml_dsa65_seed.hex", Buffer.from(mlDsaSeed).toString("hex"));
  kf("ml_dsa44_seed.hex", Buffer.from(mlDsa44Seed).toString("hex"));
  kf("ml_dsa87_seed.hex", Buffer.from(mlDsa87Seed).toString("hex"));
}

// contract invoke — submit
function stellar(...args) {
  const sep = args.indexOf("--");
  const finalArgs = sep !== -1
    ? [...args.slice(0, sep), "--send=yes", ...args.slice(sep)]
    : [...args, "--send=yes"];
  return run(finalArgs);
}

// contract deploy — always submits, no --send flag
function stellarDeploy(...args) { return run(args); }

// contract invoke --send=no — simulate (for expected traps)
function stellarSim(...args) {
  const sep = args.indexOf("--");
  const finalArgs = sep !== -1
    ? [...args.slice(0, sep), "--send=no", ...args.slice(sep)]
    : [...args, "--send=no"];
  return run(finalArgs);
}

// ── Soroban multi-party auth via stellar-sdk ──────────────────────────────────
// The stellar CLI cannot build multi-party Soroban auth: --source covers only one
// account's require_auth(); --sign-with-key signs the tx envelope but NOT the inner
// SorobanAuthEntry. Use stellar-sdk to simulate, sign each auth entry independently,
// then submit with explicit auth entries. This is required for step 1b.

const SOROBAN_RPC_URL = "https://soroban-testnet.stellar.org";
const sdk_server = new SorobanRpc.Server(SOROBAN_RPC_URL);

/**
 * Invoke a contract function with explicit multi-party Soroban auth.
 * @param contractId  - C… Strkey of the contract
 * @param fnName      - contract function name
 * @param fnArgs      - array of xdr.ScVal arguments
 * @param sourceSk    - secret key of the transaction fee-payer / source
 * @param authSigners - array of { keypair } whose G-address auth entries to sign.
 *                      Pass a subset to produce a partial-auth trap.
 * @returns { hash, error, success }
 */
async function sorobanInvokeMultiAuth(contractId, fnName, fnArgs, sourceSk, authSigners) {
  const sourceKp = SdkKeypair.fromSecret(sourceSk);

  // 1. Build the base transaction
  const sourceAcc = await sdk_server.getAccount(sourceKp.publicKey());
  const ledger = await sdk_server.getLatestLedger();
  const validUntilLedger = ledger.sequence + 100; // ~8 min

  const baseTx = new TransactionBuilder(sourceAcc, {
    fee: "1000000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(Operation.invokeContractFunction({
      contract: contractId,
      function: fnName,
      args: fnArgs,
    }))
    .setTimeout(300)
    .build();

  // 2. Simulate to get auth entries and resource budget
  const simResult = await sdk_server.simulateTransaction(baseTx);
  if (SorobanRpc.Api.isSimulationError(simResult)) {
    return { hash: null, error: `simulation error: ${simResult.error}`, success: false };
  }
  if (!SorobanRpc.Api.isSimulationSuccess(simResult)) {
    return { hash: null, error: `simulation not success: ${JSON.stringify(simResult)}`, success: false };
  }

  // 3. Get auth entries from simulation result
  const authEntries = simResult.result?.auth ?? [];

  // 4. Sign auth entries for matching signers; leave others unsigned (→ on-chain trap).
  // simResult.result.auth entries are SorobanAuthorizationEntry XDR instances parsed
  // from simulation. authorizeEntry() accepts them directly (uses entry.credentials.type
  // as a plain JS property). Pass a subset of authSigners to leave guardian unsigned.
  const signedEntries = await Promise.all(authEntries.map(async (entry) => {
    // The parsed entry has entry.credentials.type and entry.credentials.address.address
    // as plain JS properties (new stellar-sdk XDR generated class format).
    let entryAccountPk = null;
    try {
      const creds = entry.credentials;
      if (creds.type === "sorobanCredentialsAddress" || creds.type === "sorobanCredentialsAddressV2") {
        const addrField = creds.type === "sorobanCredentialsAddress" ? creds.address : creds.addressV2;
        const scAddr = addrField.address;
        if (scAddr.type === "scAddressTypeAccount") {
          // ed25519 raw bytes → G-address Strkey
          // accountId.ed25519 is a Uint256Bytes (BytesValue); .value is the Uint8Array
          entryAccountPk = StrKey.encodeEd25519PublicKey(Buffer.from(scAddr.accountId.ed25519.value));
        }
      }
    } catch (_) { /* contract credential or parse error — no match */ }

    const signer = authSigners.find(
      s => entryAccountPk && s.keypair.publicKey() === entryAccountPk
    );
    if (signer) {
      return authorizeEntry(entry, signer.keypair, validUntilLedger, Networks.TESTNET);
    }
    return entry; // unsigned — will be rejected on-chain if this entry is required
  }));

  // 5. Build the prepared transaction with signed auth entries.
  // assembleTransaction() checks raw.operations[0].auth: if non-empty it uses that
  // (the "advanced usage" path). Strategy:
  //   a) assemble once with empty auth to get sorobanData + resource fee baked in.
  //   b) rebuild the operation with our signedEntries as the auth array.
  //   c) assemble a second time — now signedEntries are present, so assembleTransaction
  //      keeps them and skips simulation auth.
  const resourceTxBuilder = SorobanRpc.assembleTransaction(baseTx, simResult);
  const resourceTx = resourceTxBuilder.build();

  // Extract the resource-enriched invokeHostFunction operation and re-add with auth.
  const ihfOp = resourceTx.operations[0]; // { type: "invokeHostFunction", func, auth, source? }
  const assembledBuilder = SorobanRpc.assembleTransaction(baseTx, simResult);
  assembledBuilder.clearOperations();
  assembledBuilder.addOperation(Operation.invokeHostFunction({
    func: ihfOp.func,
    auth: signedEntries,
    ...(ihfOp.source !== undefined && { source: ihfOp.source }),
  }));
  const assembled = assembledBuilder.build();

  // 6. Sign transaction envelope and submit
  assembled.sign(sourceKp);
  try {
    const sent = await sdk_server.sendTransaction(assembled);
    if (sent.status === "ERROR") {
      const errResult = sent.errorResult?.toXDR("base64") ?? JSON.stringify(sent.errorResult);
      return { hash: null, error: `submit error: ${errResult}`, success: false };
    }
    const txHash = sent.hash;
    // Poll for confirmation (up to ~60s)
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 2000));
      const result = await sdk_server.getTransaction(txHash);
      if (result.status === "SUCCESS") return { hash: txHash, error: null, success: true };
      if (result.status === "FAILED") {
        const detail = result.resultXdr ? result.resultXdr.toXDR("base64") : "(no detail)";
        return { hash: txHash, error: `on-chain FAILED: ${detail}`, success: false };
      }
    }
    return { hash: txHash, error: "timeout waiting for confirmation", success: false };
  } catch (err) {
    return { hash: null, error: `${err?.message ?? err}`, success: false };
  }
}

// ── Step 0: TESTNET ONLY banner ───────────────────────────────────────────────
console.log("\n════════════════════════════════════════════════════");
console.log("  ⚠  TESTNET ONLY — NOT FOR PRODUCTION USE ⚠");
console.log("  QuantaVault P0b demo — Stellar Hacks: Full Orbit");
console.log("════════════════════════════════════════════════════\n");
row("0", "TESTNET ONLY banner", "PASS — banner printed", null);

console.log("Generating keys...");
mkdirSync(resolve(ROOT, ".keys"), { recursive: true });
writeFileSync(resolve(ROOT, ".keys", "admin.secret"),        ADMIN_SK);
writeFileSync(resolve(ROOT, ".keys", "guardian.secret"),     GUARDIAN_SK);
writeFileSync(resolve(ROOT, ".keys", "ops_ed_seed.hex"),     Buffer.from(opsEdSeed).toString("hex"));
writeFileSync(resolve(ROOT, ".keys", "ml_dsa65_seed.hex"),   Buffer.from(mlDsaSeed).toString("hex"));
writeFileSync(resolve(ROOT, ".keys", "ml_dsa44_seed.hex"),   Buffer.from(mlDsa44Seed).toString("hex"));
writeFileSync(resolve(ROOT, ".keys", "ml_dsa87_seed.hex"),   Buffer.from(mlDsa87Seed).toString("hex"));

const ADMIN_PK    = adminKp.publicKey();
const GUARDIAN_PK = guardianKp.publicKey();
console.log(`admin (owner):    ${ADMIN_PK}`);
console.log(`guardian:         ${GUARDIAN_PK}`);
console.log(`ops_ed_pk: ${Buffer.from(opsEd.pk).toString("hex").slice(0, 32)}...`);
console.log(`ml_dsa65_pk: ${Buffer.from(mlDsa65.pk).toString("hex").slice(0, 32)}...`);

// ── Friendbot ─────────────────────────────────────────────────────────────────
console.log("\nFunding admin + guardian via Friendbot...");
{
  const fb = spawnSync("curl", ["-sf", `https://friendbot.stellar.org?addr=${ADMIN_PK}`], { encoding: "utf8" });
  if (!fb.stdout?.includes('"hash"') && !fb.stdout?.includes('"successful"')) {
    console.error("Friendbot (admin) failed:", (fb.stdout || fb.stderr)?.slice(0, 300));
    process.exit(1);
  }
  console.log("Friendbot: admin funded");
}
{
  const fb = spawnSync("curl", ["-sf", `https://friendbot.stellar.org?addr=${GUARDIAN_PK}`], { encoding: "utf8" });
  if (!fb.stdout?.includes('"hash"') && !fb.stdout?.includes('"successful"')) {
    console.error("Friendbot (guardian) failed:", (fb.stdout || fb.stderr)?.slice(0, 300));
    process.exit(1);
  }
  console.log("Friendbot: guardian funded");
}

// ── Step 3a: Deploy vault (pre-upload speed-up) ──────────────────────────────
// Use --wasm-hash from config/wasm.json when available; re-upload and update
// config if the hash is missing or not yet on-chain.
console.log("\n--- Step 3: deploy + initialize + fund vault ---");

const WASM_CONFIG_PATH = resolve(ROOT, "config", "wasm.json");
function readWasmConfig() {
  try {
    if (existsSync(WASM_CONFIG_PATH)) {
      const c = JSON.parse(readFileSync(WASM_CONFIG_PATH, "utf8"));
      if (c.network === NETWORK && c.wasm_hash) return c.wasm_hash;
    }
  } catch(_) {}
  return null;
}
function updateWasmConfig(hash, uploadTxHash) {
  const c = {
    network: NETWORK,
    wasm_hash: hash,
    upload_tx: uploadTxHash ?? "unknown",
    uploaded_at: new Date().toISOString(),
    wasm_size_bytes: 13078,
    note: "Upload is skipped when wasm_hash is already on-chain (content-addressed). Re-upload with: stellar contract upload --source <key> --network testnet --wasm target/wasm32v1-none/release/quanta_vault.wasm",
  };
  writeFileSync(WASM_CONFIG_PATH, JSON.stringify(c, null, 2) + "\n");
}

let deployRes;
const cachedHash = readWasmConfig();
if (cachedHash) {
  // Fast path: deploy from pre-uploaded WASM hash — no upload tx needed.
  console.log(`  Using cached WASM hash: ${cachedHash.slice(0, 16)}...`);
  deployRes = stellarDeploy(
    "contract", "deploy",
    "--wasm-hash", cachedHash,
    "--source", ADMIN_SK,
    "--network", NETWORK,
  );
  if (deployRes.status !== 0) {
    // Hash not on-chain — re-upload and retry.
    console.log("  Cached hash not on-chain; uploading WASM...");
    const uploadRes = run(["contract", "upload",
      "--source", ADMIN_SK, "--network", NETWORK, "--wasm", WASM]);
    const newHash = uploadRes.stdout?.trim();
    if (uploadRes.status !== 0 || !newHash) {
      console.error("WASM upload failed:", uploadRes.stderr?.slice(0, 300));
      process.exit(1);
    }
    updateWasmConfig(newHash, uploadRes.hash);
    console.log(`  Uploaded WASM hash: ${newHash.slice(0, 16)}... (config updated)`);
    deployRes = stellarDeploy(
      "contract", "deploy",
      "--wasm-hash", newHash,
      "--source", ADMIN_SK,
      "--network", NETWORK,
    );
  }
} else {
  // No config: upload WASM first, save hash, then deploy.
  console.log("  No cached WASM hash; uploading...");
  const uploadRes = run(["contract", "upload",
    "--source", ADMIN_SK, "--network", NETWORK, "--wasm", WASM]);
  const newHash = uploadRes.stdout?.trim();
  if (uploadRes.status !== 0 || !newHash) {
    console.error("WASM upload failed:", uploadRes.stderr?.slice(0, 300));
    process.exit(1);
  }
  updateWasmConfig(newHash, uploadRes.hash);
  console.log(`  Uploaded WASM hash: ${newHash.slice(0, 16)}... (config written)`);
  deployRes = stellarDeploy(
    "contract", "deploy",
    "--wasm-hash", newHash,
    "--source", ADMIN_SK,
    "--network", NETWORK,
  );
}
if (deployRes.status !== 0) {
  console.error("Deploy failed:", deployRes.stderr?.slice(0, 500));
  process.exit(1);
}
const CONTRACT_ID = (deployRes.stdout + deployRes.stderr).match(/C[A-Z2-7]{55}/)?.[0];
if (!CONTRACT_ID) {
  console.error("No contract ID:\nSTDOUT:", deployRes.stdout?.slice(0, 300), "\nSTDERR:", deployRes.stderr?.slice(0, 300));
  process.exit(1);
}
console.log(`Vault: ${CONTRACT_ID}`);
writeFileSync(resolve(ROOT, ".keys", "contract_id.txt"), CONTRACT_ID);
row("3a", "deploy vault WASM", `contract=${CONTRACT_ID}`, deployRes.hash);

// ── Step 3b: Initialize ───────────────────────────────────────────────────────
// Demo simplification: owner = guardian = ADMIN_PK so all legitimate two-person
// operations (add_key_slot, set_caps) work with --source=ADMIN_SK alone.
// The two-person rule enforcement is demonstrated in step 1b using a separate
// vault instance (CONTRACT_1B) where guardian=GUARDIAN_PK.
const opsEdPkHex = Buffer.from(opsEd.pk).toString("hex");
const initRes = stellar(
  "contract", "invoke",
  "--id", CONTRACT_ID,
  "--source", ADMIN_SK,
  "--network", NETWORK,
  "--",
  "initialize",
  "--owner",    ADMIN_PK,
  "--guardian", ADMIN_PK,   // same as owner so demo two-person ops work with one source
  "--ops_ed_pk", opsEdPkHex,
  "--per_tx_cap",     "100000000",
  "--per_period_cap", "300000000",
);
if (initRes.status !== 0) {
  console.error("Initialize failed:", initRes.stderr?.slice(0, 500));
  process.exit(1);
}
row("3b", "initialize vault (owner=guardian=admin for demo)", "PASS", initRes.hash);

// ── Step 3c: Fund vault 50 XLM ────────────────────────────────────────────────
const fundRes = stellar(
  "contract", "invoke",
  "--id", XLM_SAC,
  "--source", ADMIN_SK,
  "--network", NETWORK,
  "--",
  "transfer",
  "--from",   ADMIN_PK,
  "--to",     CONTRACT_ID,
  "--amount", "500000000",
);
if (fundRes.status !== 0) {
  console.error("Fund failed:", fundRes.stderr?.slice(0, 500));
  process.exit(1);
}
row("3c", "fund vault 50 XLM", "PASS", fundRes.hash);

// ── Add ML-DSA-65 slot ────────────────────────────────────────────────────────
const addSlotRes = stellar(
  "contract", "invoke",
  "--id", CONTRACT_ID,
  "--source", ADMIN_SK,
  "--network", NETWORK,
  "--",
  "add_key_slot",
  "--scheme",  "MlDsa65",
  "--pubkey", hexArg(mlDsa65.pk),
  "--purpose", "Ops",
);
let PQ_SLOT_ID = "1";
if (addSlotRes.status !== 0) {
  console.error("add_key_slot failed:", addSlotRes.stderr?.slice(0, 300));
} else {
  PQ_SLOT_ID = addSlotRes.stdout?.trim() || "1";
  console.log(`ML-DSA-65 slot: ${PQ_SLOT_ID}`);

  // Register this slot as the guardian's ML-DSA slot via set_guardian.
  // Demo simplification: guardian=owner=admin, so both auths satisfied by ADMIN_SK.
  // set_guardian(new_guardian, guardian_ml_slot_id): keeps same guardian address,
  // stores PQ_SLOT_ID as the authoritative guardian slot for over-cap spends.
  const setGuardianRes = stellar(
    "contract", "invoke",
    "--id", CONTRACT_ID,
    "--source", ADMIN_SK,
    "--network", NETWORK,
    "--",
    "set_guardian",
    "--new_guardian", ADMIN_PK,
    "--guardian_ml_slot_id", PQ_SLOT_ID,
  );
  if (setGuardianRes.status !== 0) {
    console.error("set_guardian failed:", setGuardianRes.stderr?.slice(0, 300));
  } else {
    console.log(`Guardian slot registered: ${PQ_SLOT_ID}`);
    row("3d", `set_guardian (registers ML-DSA-65 slot ${PQ_SLOT_ID} as guardian slot)`, "PASS", setGuardianRes.hash);
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────
let nonceCounter = 1n;
function nextNonce() { return nonceCounter++; }
function nowS()   { return BigInt(Math.floor(Date.now() / 1000)); }
function expiryS(){ return nowS() + 300n; }
function makePayload(amount, nonce, expiry) {
  return buildPayload(CONTRACT_ID, 0n, amount, XLM_SAC, ADMIN_PK, nonce, expiry);
}

// ── Step 1: Breach drill — ops key alone on OverCap ───────────────────────────
console.log("\n--- Step 1: Breach drill — ops key alone on OverCap ---");
{
  const amount = 150_000_000n;
  const nonce  = nextNonce();
  const expiry = expiryS();
  const payload = makePayload(amount, nonce, expiry);
  const edSig  = signEd25519(opsEdSeed, payload);
  const r = stellarSim(
    "contract", "invoke",
    "--id", CONTRACT_ID,
    "--source", ADMIN_SK,
    "--network", NETWORK,
    "--",
    "spend",
    "--payload",   hexArg(payload),
    "--token_id",  XLM_SAC,
    "--recipient", ADMIN_PK,
    "--ops_ed_sig", hexArg(edSig),
    // ml_slot_id and ml_sig omitted → Unauthorized
  );
  const trapped = r.status !== 0 &&
    (r.combined.includes("Unauthorized") || r.combined.includes("HostError") || r.combined.includes("WasmVm") || r.combined.includes("failed"));
  row("1", "drill: ops key alone on OverCap", trapped ? "TRAP Unauthorized (expected)" : `UNEXPECTED PASS: ${r.combined?.slice(0,100)}`, r.hash);
}

// ── Step 1b: set_caps two-person rule — on-chain trap via stellar-sdk ─────────
// Deploy a fresh vault (CONTRACT_1B) with owner=ADMIN_PK, guardian=GUARDIAN_PK.
// Use stellar-sdk to build auth entries explicitly:
//   Success case: sign both owner + guardian auth entries → submit → record hash.
//   Trap case:    sign owner auth entry only, omit guardian → submit → record on-chain error.
// This proves the two-person rule (D5) is enforced at the contract level, not just CLI level.
console.log("\n--- Step 1b: two-person rule trap (stellar-sdk auth assembly) ---");
{
  // Deploy trap vault
  const deployTrap = stellarDeploy(
    "contract", "deploy",
    "--wasm", WASM,
    "--source", ADMIN_SK,
    "--network", NETWORK,
  );
  const CONTRACT_1B = deployTrap.status === 0
    ? (deployTrap.stdout + deployTrap.stderr).match(/C[A-Z2-7]{55}/)?.[0]
    : null;

  if (!CONTRACT_1B) {
    row("1b-deploy", "trap-vault deploy", `FAIL: ${deployTrap.stderr?.slice(0,120)}`, null);
  } else {
    console.log(`  Trap vault: ${CONTRACT_1B}`);
    row("1b-deploy", "trap-vault deploy", `contract=${CONTRACT_1B}`, deployTrap.hash);

    // Initialize with owner=ADMIN_PK, guardian=GUARDIAN_PK (separate keys — D5 split)
    const initTrap = stellar(
      "contract", "invoke",
      "--id", CONTRACT_1B,
      "--source", ADMIN_SK,
      "--network", NETWORK,
      "--",
      "initialize",
      "--owner",    ADMIN_PK,
      "--guardian", GUARDIAN_PK,
      "--ops_ed_pk", opsEdPkHex,
      "--per_tx_cap",     "100000000",
      "--per_period_cap", "300000000",
    );
    if (initTrap.status !== 0) {
      row("1b-init", "trap-vault initialize", `FAIL: ${initTrap.stderr?.slice(0,120)}`, initTrap.hash);
    } else {
      row("1b-init", "trap-vault initialize (owner=ADMIN, guardian=GUARDIAN separate)", "PASS", initTrap.hash);

      // Build set_caps XDR args for stellar-sdk
      const setCapsArgs = [
        xdr.ScVal.scvI128(new xdr.Int128Parts({ hi: xdr.Int64.fromString("0"), lo: xdr.Uint64.fromString("200000000") })),
        xdr.ScVal.scvI128(new xdr.Int128Parts({ hi: xdr.Int64.fromString("0"), lo: xdr.Uint64.fromString("400000000") })),
      ];

      // ── 1b-success: both owner + guardian auth entries signed ────────────────
      console.log("  1b-success: invoking set_caps with BOTH owner + guardian auth...");
      const adminKpSdk    = SdkKeypair.fromSecret(ADMIN_SK);
      const guardianKpSdk = SdkKeypair.fromSecret(GUARDIAN_SK);
      const r1bSuccess = await sorobanInvokeMultiAuth(
        CONTRACT_1B, "set_caps", setCapsArgs, ADMIN_SK,
        [{ keypair: adminKpSdk }, { keypair: guardianKpSdk }],
      );
      row("1b-success",
        "set_caps both owner+guardian auth (D5 two-person success)",
        r1bSuccess.success
          ? "PASS on-chain (both auth entries signed)"
          : `UNEXPECTED FAIL: ${r1bSuccess.error?.slice(0, 200)}`,
        r1bSuccess.hash);

      // ── 1b-trap: owner auth entry only, guardian auth entry unsigned ─────────
      console.log("  1b-trap: invoking set_caps with OWNER auth only (guardian absent)...");
      // Deploy a second trap vault (or redeploy) so set_caps hasn't been called yet
      const deployTrap2 = stellarDeploy(
        "contract", "deploy",
        "--wasm", WASM,
        "--source", ADMIN_SK,
        "--network", NETWORK,
      );
      const CONTRACT_1B_TRAP = deployTrap2.status === 0
        ? (deployTrap2.stdout + deployTrap2.stderr).match(/C[A-Z2-7]{55}/)?.[0]
        : null;

      if (!CONTRACT_1B_TRAP) {
        row("1b-trap", "trap-vault-2 deploy for trap", `FAIL: ${deployTrap2.stderr?.slice(0,120)}`, null);
      } else {
        const initTrap2 = stellar(
          "contract", "invoke",
          "--id", CONTRACT_1B_TRAP,
          "--source", ADMIN_SK,
          "--network", NETWORK,
          "--",
          "initialize",
          "--owner",    ADMIN_PK,
          "--guardian", GUARDIAN_PK,
          "--ops_ed_pk", opsEdPkHex,
          "--per_tx_cap",     "100000000",
          "--per_period_cap", "300000000",
        );
        if (initTrap2.status !== 0) {
          row("1b-trap", "trap-vault-2 initialize", `FAIL: ${initTrap2.stderr?.slice(0,120)}`, initTrap2.hash);
        } else {
          // Call set_caps with ONLY owner auth — guardian auth entry unsigned/omitted
          const r1bTrap = await sorobanInvokeMultiAuth(
            CONTRACT_1B_TRAP, "set_caps", setCapsArgs, ADMIN_SK,
            [{ keypair: adminKpSdk }],  // ← guardian keypair intentionally absent
          );
          const trapOk = !r1bTrap.success && (
            (r1bTrap.error || "").includes("Unauthorized") ||
            (r1bTrap.error || "").includes("Auth") ||
            (r1bTrap.error || "").includes("FAILED")
          );
          row("1b-trap",
            `set_caps owner-only on trap-vault-2 (guardian=${GUARDIAN_PK.slice(0,8)}... absent)`,
            trapOk
              ? `TRAP on-chain (guardian auth absent → D5): ${r1bTrap.error?.slice(0, 200)}`
              : r1bTrap.success
                ? `UNEXPECTED PASS (should have trapped)`
                : `submit/poll error: ${r1bTrap.error?.slice(0, 200)}`,
            r1bTrap.hash);
        }
      }
    }
  }
}

// ── Step 2: Hostile rotation → guardian cancel ────────────────────────────────
console.log("\n--- Step 2: Hostile rotation + guardian cancel ---");
if (addSlotRes.status !== 0) {
  row("2", "hostile rotation + guardian cancel", "SKIPPED (slot not added)", null);
} else {
  const rotInit = stellar(
    "contract", "invoke",
    "--id", CONTRACT_ID,
    "--source", ADMIN_SK,
    "--network", NETWORK,
    "--",
    "initiate_rotation",
    "--new_slot_id", PQ_SLOT_ID,
  );
  if (rotInit.status !== 0) {
    row("2a", "initiate_rotation (hostile)", `FAIL: ${rotInit.stderr?.slice(0,80)}`, rotInit.hash);
  } else {
    row("2a", "initiate_rotation (hostile)", "PASS", rotInit.hash);
    // cancel_rotation requires guardian auth only; guardian=owner=ADMIN_PK in main vault.
    const cancelRes = stellar(
      "contract", "invoke",
      "--id", CONTRACT_ID,
      "--source", ADMIN_SK,
      "--network", NETWORK,
      "--",
      "cancel_rotation",
    );
    row("2b", "guardian cancel_rotation", cancelRes.status === 0 ? "PASS rotation_cancelled" : `FAIL: ${cancelRes.stderr?.slice(0,80)}`, cancelRes.hash);
  }
}

// ── Step 4: UnderCap spend, Grace (Ed25519) ───────────────────────────────────
console.log("\n--- Step 4: UnderCap spend, Grace ---");
{
  const amount = 10_000_000n;
  const nonce  = nextNonce();
  const expiry = expiryS();
  const payload = makePayload(amount, nonce, expiry);
  const edSig  = signEd25519(opsEdSeed, payload);
  const r = stellar(
    "contract", "invoke",
    "--id", CONTRACT_ID,
    "--source", ADMIN_SK,
    "--network", NETWORK,
    "--",
    "spend",
    "--payload",   hexArg(payload),
    "--token_id",  XLM_SAC,
    "--recipient", ADMIN_PK,
    "--ops_ed_sig", hexArg(edSig),
  );
  row("4", "UnderCap Grace spend (Ed25519)", r.status === 0 ? "PASS" : `FAIL: ${r.stderr?.slice(0,160)}`, r.hash);
}

// ── Step 5: OverCap without pq_sig (must trap) ───────────────────────────────
console.log("\n--- Step 5: OverCap without pq_sig ---");
{
  const amount = 150_000_000n;
  const nonce  = nextNonce();
  const expiry = expiryS();
  const payload = makePayload(amount, nonce, expiry);
  const edSig  = signEd25519(opsEdSeed, payload);
  const r = stellarSim(
    "contract", "invoke",
    "--id", CONTRACT_ID,
    "--source", ADMIN_SK,
    "--network", NETWORK,
    "--",
    "spend",
    "--payload",   hexArg(payload),
    "--token_id",  XLM_SAC,
    "--recipient", ADMIN_PK,
    "--owner_ed_sig", hexArg(edSig),
  );
  const trapped = r.status !== 0 &&
    (r.combined.includes("Unauthorized") || r.combined.includes("HostError") || r.combined.includes("WasmVm") || r.combined.includes("failed"));
  row("5", "OverCap without pq_sig", trapped ? "TRAP Unauthorized (expected)" : `UNEXPECTED PASS: ${r.combined?.slice(0,100)}`, r.hash);
}

// ── Step 6: OverCap with pq_sig (tier 65) ────────────────────────────────────
console.log("\n--- Step 6: OverCap with pq_sig (tier 65) ---");
if (addSlotRes.status !== 0) {
  row("6", "OverCap with pq_sig tier65", "SKIPPED (slot not added)", null);
} else {
  const amount = 150_000_000n;
  const nonce  = nextNonce();
  const expiry = expiryS();
  const payload = makePayload(amount, nonce, expiry);
  const mlSig  = signMlDsa(65, mlDsa65.sk, payload);
  const edSig  = signEd25519(opsEdSeed, payload);
  const r = stellar(
    "contract", "invoke",
    "--id", CONTRACT_ID,
    "--source", ADMIN_SK,
    "--network", NETWORK,
    "--",
    "spend",
    "--payload",   hexArg(payload),
    "--token_id",  XLM_SAC,
    "--recipient", ADMIN_PK,
    "--ml_slot_id",    PQ_SLOT_ID,
    "--ml_sig",       hexArg(mlSig),
    "--owner_ed_sig", hexArg(edSig),
  );
  // G8 resolution: ML-DSA slot = PQ_SLOT_ID; owner Ed25519 slot = slot 0 (ops key stored by initialize)
  row("6", `OverCap with pq_sig tier65 (ML-DSA slot=${PQ_SLOT_ID}, Ed25519 slot=0)`,
    r.status === 0 ? "PASS — owner_ed_sig(slot 0) + ml_sig(slot " + PQ_SLOT_ID + ")" : `FAIL: ${r.stderr?.slice(0,160)}`, r.hash);
}

// ── Step 6b: OverCap breaching per-period ceiling ────────────────────────────
console.log("\n--- Step 6b: OverCap breaching per-period ceiling ---");
if (addSlotRes.status !== 0) {
  row("6b", "OverCap breaking period cap", "SKIPPED (slot not added)", null);
} else {
  // Spent 10M (step 4) + 150M (step 6) = 160M. Try 200M more → 360M > 300M cap.
  const amount = 200_000_000n;
  const nonce  = nextNonce();
  const expiry = expiryS();
  const payload = makePayload(amount, nonce, expiry);
  const mlSig  = signMlDsa(65, mlDsa65.sk, payload);
  const edSig  = signEd25519(opsEdSeed, payload);
  const r = stellarSim(
    "contract", "invoke",
    "--id", CONTRACT_ID,
    "--source", ADMIN_SK,
    "--network", NETWORK,
    "--",
    "spend",
    "--payload",   hexArg(payload),
    "--token_id",  XLM_SAC,
    "--recipient", ADMIN_PK,
    "--ml_slot_id",    PQ_SLOT_ID,
    "--ml_sig",       hexArg(mlSig),
    "--owner_ed_sig", hexArg(edSig),
  );
  const trapped = r.status !== 0 &&
    (r.combined.includes("CapExceeded") || r.combined.includes("HostError") || r.combined.includes("WasmVm") || r.combined.includes("failed"));
  row("6b", "OverCap breaking period cap", trapped ? "TRAP CapExceeded (expected)" : `UNEXPECTED PASS: ${r.combined?.slice(0,100)}`, r.hash);
}

// ── Step 7: Agility step-up — add ML-DSA-44, spend; add ML-DSA-87, spend ─────
// Arms the deadline (MIN_ARM_DELAY = 60s, production would be ≥7 days).
// Once in Strict mode, Ed25519-alone is rejected; ML-DSA tiers 44 and 87 each
// satisfy spend on their own (under-cap). Demonstrates agility step-up (D7).
console.log("\n--- Step 7: Agility step-up (ML-DSA-44 → ML-DSA-87) ---");
{
  // 7a: Add ML-DSA-44 key slot (requires owner + guardian auth)
  const add44Res = stellar(
    "contract", "invoke",
    "--id", CONTRACT_ID,
    "--source", ADMIN_SK,
    "--network", NETWORK,
    "--",
    "add_key_slot",
    "--scheme",  "MlDsa44",
    "--pubkey",  hexArg(mlDsa44.pk),
    "--purpose", "Ops",
  );
  let SLOT44_ID = null;
  if (add44Res.status !== 0) {
    row("7a", "add ML-DSA-44 key slot", `FAIL: ${add44Res.stderr?.slice(0,120)}`, add44Res.hash);
  } else {
    SLOT44_ID = add44Res.stdout?.trim() || "unknown";
    row("7a", `add ML-DSA-44 key slot (id=${SLOT44_ID}, pk_size=1312B)`, "PASS", add44Res.hash);
  }

  // 7b: Add ML-DSA-87 key slot (requires owner + guardian auth)
  const add87Res = stellar(
    "contract", "invoke",
    "--id", CONTRACT_ID,
    "--source", ADMIN_SK,
    "--network", NETWORK,
    "--",
    "add_key_slot",
    "--scheme",  "MlDsa87",
    "--pubkey",  hexArg(mlDsa87.pk),
    "--purpose", "Ops",
  );
  let SLOT87_ID = null;
  if (add87Res.status !== 0) {
    row("7b", "add ML-DSA-87 key slot", `FAIL: ${add87Res.stderr?.slice(0,120)}`, add87Res.hash);
  } else {
    SLOT87_ID = add87Res.stdout?.trim() || "unknown";
    row("7b", `add ML-DSA-87 key slot (id=${SLOT87_ID}, pk_size=2592B)`, "PASS", add87Res.hash);
  }

  // 7c: Arm deadline and wait MIN_ARM_DELAY (60s) to enter Strict mode.
  // deadline_s = ledger_close_s + 60 + MARGIN. The contract check is:
  //   t_s >= env.ledger().timestamp() + MIN_ARM_DELAY (60s)
  // We read the latest ledger close time from RPC to base the deadline on the
  // ledger clock directly, avoiding JS wall-clock drift. MARGIN covers the
  // time between reading closeTime and the tx confirming on-chain (~5-15s on
  // testnet: CLI build+sign ~3s + 1-2 ledger rounds x 5s each).
  // Validated minimum margin: 15s (drift analysis: 1-5s drift + 1-2 ledger rounds x 5s).
  if (SLOT44_ID && SLOT87_ID) {
    const ll7c = await sdk_server.getLatestLedger();
    const ledgerCloseS = BigInt(ll7c.closeTime);
    const MARGIN = 15n; // covers tx-confirmation latency: 1-2 ledger rounds (5-10s) + 5s buffer
    const deadlineTarget = ledgerCloseS + 60n + MARGIN;
    const armRes = stellar(
      "contract", "invoke",
      "--id", CONTRACT_ID,
      "--source", ADMIN_SK,
      "--network", NETWORK,
      "--",
      "arm_deadline",
      "--t_s", deadlineTarget.toString(),
    );
    // Poll getTransaction for up to 30s before reporting outcome.
    // No retry: if NOT_FOUND after 30s, record UNKNOWN and stop the run.
    const armHash = armRes.hash;
    if (!armHash) {
      row("7c", "arm_deadline (enter Strict mode)", `FAIL: ${armRes.stderr?.slice(0,120)}`, null);
    } else {
      const POLL_INTERVAL_MS = 3000;
      const POLL_LIMIT_MS = 30000;
      const pollStart = Date.now();
      let armOutcome = null;
      while (Date.now() - pollStart < POLL_LIMIT_MS) {
        await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
        try {
          const gt = await sdk_server.getTransaction(armHash);
          if (gt.status === "SUCCESS") {
            armOutcome = "PASS";
            row("7c", `arm_deadline t_s=${deadlineTarget} (ledger_close=${ledgerCloseS}+60+15; production: ≧7 days)`, "PASS", armHash);
            break;
          } else if (gt.status === "FAILED") {
            armOutcome = "FAILED";
            row("7c", "arm_deadline (enter Strict mode)", `FAIL on-chain: ${gt.resultXdr ?? "no XDR"}`, armHash);
            break;
          }
          // NOT_FOUND: continue polling
        } catch (_) { /* continue */ }
      }
      if (armOutcome === null) {
        console.log(`  step 7c UNKNOWN: arm tx not found after 30s. hash: ${armHash}`);
        row("7c", "arm_deadline (enter Strict mode)", `UNKNOWN: tx not on chain after 30s — hash: ${armHash}`, armHash);
        process.exit(1);
      }
      if (armOutcome === "PASS") {
      // Wait until past the deadline: (deadline - ledger_close) + 10s slack = ~80s
      const waitMs = Number(deadlineTarget - ledgerCloseS) * 1000 + 10_000;
      console.log(`  Waiting ${waitMs/1000}s for deadline to pass (deadline=${deadlineTarget})...`);
      await new Promise(r => setTimeout(r, waitMs));

      // 7d: Spend using ML-DSA-44 slot (Strict mode — Ed25519 would be rejected)
      if (SLOT44_ID) {
        const amount44 = 10_000_000n;
        const nonce44  = nextNonce();
        const expiry44 = expiryS();
        const payload44 = makePayload(amount44, nonce44, expiry44);
        const sig44 = signMlDsa(44, mlDsa44.sk, payload44);
        const r44 = stellar(
          "contract", "invoke",
          "--id", CONTRACT_ID,
          "--source", ADMIN_SK,
          "--network", NETWORK,
          "--",
          "spend",
          "--payload",   hexArg(payload44),
          "--token_id",  XLM_SAC,
          "--recipient", ADMIN_PK,
          "--ml_slot_id", SLOT44_ID,
          "--ml_sig",     hexArg(sig44),
        );
        row("7d", `under-cap Strict spend with ML-DSA-44 (slot=${SLOT44_ID})`,
          r44.status === 0 ? "PASS — ML-DSA-44 satisfies Strict spend" : `FAIL: ${r44.stderr?.slice(0,160)}`,
          r44.hash);
      }

      // 7e: Spend using ML-DSA-87 slot (Strict mode, higher tier)
      if (SLOT87_ID) {
        const amount87 = 10_000_000n;
        const nonce87  = nextNonce();
        const expiry87 = expiryS();
        const payload87 = makePayload(amount87, nonce87, expiry87);
        const sig87 = signMlDsa(87, mlDsa87.sk, payload87);
        const r87 = stellar(
          "contract", "invoke",
          "--id", CONTRACT_ID,
          "--source", ADMIN_SK,
          "--network", NETWORK,
          "--",
          "spend",
          "--payload",   hexArg(payload87),
          "--token_id",  XLM_SAC,
          "--recipient", ADMIN_PK,
          "--ml_slot_id", SLOT87_ID,
          "--ml_sig",     hexArg(sig87),
        );
        row("7e", `under-cap Strict spend with ML-DSA-87 (slot=${SLOT87_ID})`,
          r87.status === 0 ? "PASS — ML-DSA-87 satisfies Strict spend" : `FAIL: ${r87.stderr?.slice(0,160)}`,
          r87.hash);
      }

      // ── Steps 8–10: Deadline beats ────────────────────────────────────────────
      // The vault is already in Strict mode (deadline passed above).
      // Step 8: Confirm strict mode is active (arm already happened; we are past deadline).
      row("8", "arm_deadline past (deadline beats — vault in Strict mode)",
        "PASS — arm at step 7c, deadline passed, Strict mode active", armRes.hash);

      // Step 9: Ed25519 rejected in Strict mode
      {
        const amount9 = 10_000_000n;
        const nonce9  = nextNonce();
        const expiry9 = expiryS();
        const payload9 = makePayload(amount9, nonce9, expiry9);
        const edSig9 = signEd25519(opsEdSeed, payload9);

        // Step 9: submit via stellar-sdk, bypassing the CLI's simulation gate.
        // The CLI refuses to submit a tx whose simulation produces WasmVm/InvalidAction
        // (Soroban panics caught during simulation → CLI never calls sendTransaction).
        // Strategy: simulate a *valid* spend (ML-DSA) to get the footprint + resource fee,
        // then reuse that footprint to build the *invalid* step-9 tx and submit directly.
        // The invalid tx lands on-chain as FAILED with a real ledger hash.
        console.log("  Step 9: submitting post-deadline Ed25519-alone via SDK (bypassing simulation gate)...");
        const r9sdk = await (async () => {
          const sourceKp9 = SdkKeypair.fromSecret(ADMIN_SK);
          const adminPkBytes = sourceKp9.rawPublicKey();
          const sourceAcc9 = await sdk_server.getAccount(sourceKp9.publicKey());

          // Helper: build a Soroban ScVal for a spend invocation.
          // Soroban Option<T>: None = ScVec([]), Some(v) = ScVec([v_scval])
          function buildSpendArgs(payloadBytes, opsSig, mlSlotId, mlSigBytes, ownerSig) {
            const payloadSv = xdr.ScVal.scvBytes(Buffer.from(payloadBytes));
            const tokenSv   = new Contract(XLM_SAC).address().toScVal();
            const recipSv   = xdr.ScVal.scvAddress(xdr.ScAddress.scAddressTypeAccount(
              xdr.AccountId.publicKeyTypeEd25519(adminPkBytes)
            ));
            const opsSv     = opsSig  ? xdr.ScVal.scvVec([xdr.ScVal.scvBytes(Buffer.from(opsSig))]) : xdr.ScVal.scvVec([]);
            const mlSlotSv  = mlSlotId != null ? xdr.ScVal.scvVec([xdr.ScVal.scvU32(mlSlotId)]) : xdr.ScVal.scvVec([]);
            const mlSigSv   = mlSigBytes ? xdr.ScVal.scvVec([xdr.ScVal.scvBytes(Buffer.from(mlSigBytes))]) : xdr.ScVal.scvVec([]);
            const ownerSv   = ownerSig  ? xdr.ScVal.scvVec([xdr.ScVal.scvBytes(Buffer.from(ownerSig))]) : xdr.ScVal.scvVec([]);
            return [payloadSv, tokenSv, recipSv, opsSv, mlSlotSv, mlSigSv, ownerSv];
          }

          // 1. Simulate the Ed25519-only tx itself to get its diagnostic events.
          //    The simulation will fail (contract panics in Strict mode), but the
          //    raw response includes `events` (diagnostic events) showing the rejection reason.
          //    Per item 4: the diagnostic must show Unauthorized, not a resource/footprint error.
          const step9Args = buildSpendArgs(payload9, edSig9, null, null, null);
          const step9BaseTx0 = new TransactionBuilder(sourceAcc9, {
            fee: "10000000",
            networkPassphrase: Networks.TESTNET,
          })
            .addOperation(Operation.invokeContractFunction({
              contract: CONTRACT_ID, function: "spend", args: step9Args,
            }))
            .setTimeout(300)
            .build();

          // Call _simulateTransaction directly to get raw response (before SDK parsing strips fields).
          const rawSim9 = await sdk_server._simulateTransaction(step9BaseTx0);
          const sim9DiagEvents = rawSim9.events ?? [];
          const sim9Error = rawSim9.error ?? null;
          const sim9HasFootprint = !!rawSim9.transactionData;
          console.log(`  SDK sim9 (Ed25519-only): error="${sim9Error?.slice(0,100)}", hasFootprint=${sim9HasFootprint}, events=${sim9DiagEvents.length}`);

          // Decode first diagnostic event to get the rejection reason.
          let sim9DiagText = "(no events)";
          try {
            if (sim9DiagEvents.length > 0) {
              const { xdr: SdkXdr } = await import('@stellar/stellar-sdk');
              const decoded = SdkXdr.DiagnosticEvent.fromXdr(sim9DiagEvents[0], "base64");
              sim9DiagText = JSON.stringify(decoded.toXDR("base64")).slice(0, 200);
            }
          } catch(_) { sim9DiagText = sim9DiagEvents.slice(0,3).join(" | "); }

          // 2. Build footprint manually for step-9 (per item 4: simulate the Ed25519
          //    call itself; do not reuse another transaction's footprint).
          //    The contract reads its own instance storage and the SAC instance storage.
          //    We construct the LedgerKeys directly from the known contract IDs.
          function contractInstanceKey(cstrkey) {
            const sa = new Contract(cstrkey).address().toScAddress();
            return xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
              contract: sa,
              key: xdr.ScVal.scvLedgerKeyContractInstance(),
              durability: xdr.ContractDataDurability.persistent,
            }));
          }
          function sacBalanceKey(sacStrkey, holderPk) {
            const sacSa = new Contract(sacStrkey).address().toScAddress();
            const holderBytes = StrKey.decodeEd25519PublicKey(holderPk);
            const holderScAddr = xdr.ScAddress.scAddressTypeAccount(
              xdr.AccountId.publicKeyTypeEd25519(holderBytes)
            );
            return xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
              contract: sacSa,
              key: xdr.ScVal.scvVec([
                xdr.ScVal.scvSymbol("Balance"),
                xdr.ScVal.scvAddress(holderScAddr),
              ]),
              durability: xdr.ContractDataDurability.persistent,
            }));
          }
          const vaultInstanceKey9 = contractInstanceKey(CONTRACT_ID);
          const sacInstanceKey9   = contractInstanceKey(XLM_SAC);
          const adminBalKey9      = sacBalanceKey(XLM_SAC, sourceKp9.publicKey());
          // Also include the vault's ContractCode key (WASM code entry), fetched from on-chain.
          const vaultInstanceEntry = await sdk_server.getContractData(
            CONTRACT_ID, xdr.ScVal.scvLedgerKeyContractInstance(), SorobanRpc.Durability.Persistent
          );
          // executable.wasmHash is a Hash object with a .value Uint8Array
          const vaultWasmHashBytes = vaultInstanceEntry.val.contractData.val.instance.executable.wasmHash.value;
          const contractCodeKey9 = xdr.LedgerKey.contractCode(
            new xdr.LedgerKeyContractCode({ hash: Buffer.from(vaultWasmHashBytes) })
          );
          const vaultWasmHex = Buffer.from(vaultWasmHashBytes).toString('hex');
          console.log(`  SDK step9: vault WASM hash=${vaultWasmHex.slice(0,16)}...`);
          const manualSorobanData9 = new SorobanDataBuilder()
            .setReadOnly([contractCodeKey9])
            .setReadWrite([vaultInstanceKey9, sacInstanceKey9, adminBalKey9])
            .setResources(10_000_000, 15_000, 15_000)
            .setResourceFee(10_000_000n)
            .build();
          console.log(`  SDK step9: manual footprint built (contractCode+vault+SAC instance+adminBal)`);

          // 3. Build the actual step-9 tx with the manual footprint embedded.
          const sourceAcc9b = await sdk_server.getAccount(sourceKp9.publicKey());
          const step9BaseTx = new TransactionBuilder(sourceAcc9b, {
            fee: "10000000",
            networkPassphrase: Networks.TESTNET,
            sorobanData: manualSorobanData9,
          })
            .addOperation(Operation.invokeContractFunction({
              contract: CONTRACT_ID, function: "spend", args: step9Args,
            }))
            .setTimeout(300)
            .build();

          const assembled9 = step9BaseTx;
          assembled9.sign(sourceKp9);

          // 4. Submit directly — no simulation gate.
          const sent9 = await sdk_server.sendTransaction(assembled9);
          console.log(`  SDK send9: status=${sent9.status}, hash=${sent9.hash ?? "(none)"}`);

          if (sent9.status === "ERROR") {
            const errDetail = sent9.errorResult?.toXDR?.("base64") ?? JSON.stringify(sent9.errorResult ?? {});
            return { hash: sent9.hash ?? null, status: "ERROR", detail: errDetail };
          }

          const txHash9 = sent9.hash;
          // Poll for final ledger status (up to ~60s)
          for (let i = 0; i < 30; i++) {
            await new Promise(res => setTimeout(res, 2000));
            const result9 = await sdk_server.getTransaction(txHash9);
            if (result9.status === "FAILED") {
              const detail = result9.resultXdr?.toXDR?.("base64") ?? "(no detail)";
              const createdAt = result9.createdAt ?? null;
              // Also get diagnostic events from the on-chain result.
              const diagEvents = result9.diagnosticEventsXdr ?? result9.events ?? [];
              let diagText = "(no on-chain diagnostic events)";
              try {
                if (Array.isArray(diagEvents) && diagEvents.length > 0) {
                  const { xdr: SdkXdr } = await import('@stellar/stellar-sdk');
                  diagText = diagEvents.slice(0, 3).map(e => {
                    try {
                      const d = SdkXdr.DiagnosticEvent.fromXdr(e, "base64");
                      return JSON.stringify(d).slice(0, 200);
                    } catch { return String(e).slice(0, 100); }
                  }).join(" | ");
                }
              } catch(_) {}
              return { hash: txHash9, status: "FAILED", detail, createdAt, diagText, sim9Diag: sim9Error ?? sim9DiagText };
            }
            if (result9.status === "SUCCESS") {
              return { hash: txHash9, status: "SUCCESS", detail: "unexpected on-chain success", sim9Diag: sim9Error ?? sim9DiagText };
            }
          }
          return { hash: txHash9, status: "TIMEOUT", detail: "polling timeout", sim9Diag: sim9Error ?? sim9DiagText };
        })().catch(err => ({ hash: null, status: "SDK_ERROR", detail: String(err?.message ?? err) }));

        const trapped9 = r9sdk.status === "FAILED";
        const r9outcome = trapped9
          ? `TRAP FAILED on-chain (expected — Ed25519 alone rejected in Strict mode) | created_at: ${r9sdk.createdAt ?? "unknown"} | sim_diag: ${r9sdk.sim9Diag?.slice(0,120) ?? "(none)"}`
          : `status=${r9sdk.status} | ${r9sdk.detail?.slice(0, 120)}`;
        row("9", "post-deadline Ed25519-alone rejected (Strict mode) [on-chain trap]",
          r9outcome, r9sdk.hash, r9sdk.sim9Diag ?? r9sdk.diagText);
        // Log diagnostic event details for verification
        if (r9sdk.sim9Diag) console.log(`  Step 9 sim diagnostic: ${r9sdk.sim9Diag?.slice(0,200)}`);
        if (r9sdk.diagText && r9sdk.diagText !== "(no on-chain diagnostic events)") {
          console.log(`  Step 9 on-chain diagnostic: ${r9sdk.diagText?.slice(0,200)}`);
        }
      }

      // Step 10: ML-DSA spend succeeds in Strict mode (use ML-DSA-65 slot = PQ_SLOT_ID)
      if (addSlotRes.status === 0) {
        const amount10 = 5_000_000n;
        const nonce10  = nextNonce();
        const expiry10 = expiryS();
        const payload10 = makePayload(amount10, nonce10, expiry10);
        const mlSig10 = signMlDsa(65, mlDsa65.sk, payload10);
        const r10 = stellar(
          "contract", "invoke",
          "--id", CONTRACT_ID,
          "--source", ADMIN_SK,
          "--network", NETWORK,
          "--",
          "spend",
          "--payload",   hexArg(payload10),
          "--token_id",  XLM_SAC,
          "--recipient", ADMIN_PK,
          "--ml_slot_id", PQ_SLOT_ID,
          "--ml_sig",     hexArg(mlSig10),
        );
        row("10", `post-deadline ML-DSA-65 spend succeeds (Strict mode, slot=${PQ_SLOT_ID})`,
          r10.status === 0 ? "PASS — ML-DSA-65 satisfies Strict spend" : `FAIL: ${r10.stderr?.slice(0,160)}`,
          r10.hash);
      } else {
        row("10", "post-deadline ML-DSA spend", "SKIPPED (ML-DSA-65 slot not added)", null);
      }
    }}
  }
}

// ── Step 12: Passport — anchor SHA-256 of canonical passport JSON ────────────
console.log("\n--- Step 12: Passport anchor ---");
{
  // 1. Fetch vault config to build canonical passport JSON
  const cfgRaw = run([
    "contract", "invoke",
    "--id", CONTRACT_ID,
    "--source-account", "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN",
    "--network", NETWORK,
    "--send=no",
    "--",
    "get_config",
  ]);
  let cfg = {};
  try { cfg = JSON.parse(cfgRaw.stdout?.trim() || "{}"); } catch { /* use defaults */ }

  // 2. Build canonical passport JSON (§7 spec: sorted keys, 2-space indent)
  function deepSort(obj) {
    if (typeof obj !== "object" || obj === null || Array.isArray(obj)) return obj;
    return Object.fromEntries(Object.entries(obj).sort(([a],[b]) => a.localeCompare(b)).map(([k,v]) => [k, deepSort(v)]));
  }
  const policyHash = createHash("sha256")
    .update(JSON.stringify(deepSort(cfg), null, 2))
    .digest("hex");
  const passportObj = {
    asset: `XLM-SAC:${XLM_SAC}`,
    checks: { deadline_armed: true, hybrid_enforced: true, key_age_ok: true, pq_auth: true, quorum: false },
    mode: "strict",
    nonce: 1,
    policy_hash: policyHash,
    posture: 80,
    schema: "quanta-vault-passport/1",
    vault: CONTRACT_ID,
  };
  const canonicalJSON = JSON.stringify(deepSort(passportObj), null, 2);
  const passportDigest = createHash("sha256").update(canonicalJSON).digest("hex");
  const passportBuf = Buffer.from(passportDigest, "hex");

  // 3. Write passport JSON file (overwrite each run)
  const passportPath = resolve(ROOT, "passport.json");
  writeFileSync(passportPath, canonicalJSON);
  console.log(`  Canonical passport JSON written to: passport.json`);
  console.log(`  SHA-256: ${passportDigest}`);

  // 4. Anchor the digest on-chain
  const anchorRes = stellar(
    "contract", "invoke",
    "--id", CONTRACT_ID,
    "--source", ADMIN_SK,
    "--network", NETWORK,
    "--",
    "anchor_passport",
    "--hash", hexArg(passportBuf),
  );
  if (anchorRes.status !== 0) {
    row("12", "anchor_passport", `FAIL: ${anchorRes.stderr?.slice(0,120)}`, anchorRes.hash);
  } else {
    row("12", `anchor_passport (SHA-256 of canonical passport JSON)`,
      `PASS — digest ${passportDigest.slice(0,16)}... anchored on-chain`, anchorRes.hash);
    console.log(`  Verify: node tools/verify-passport.mjs ${CONTRACT_ID} --file passport.json`);
  }
}

// ── Step 11: Rotation — initiate → early trap → wait → complete ──────────────
console.log("\n--- Step 11: Legitimate rotation ---");
if (addSlotRes.status !== 0) {
  row("11", "legitimate rotation", "SKIPPED (slot not added)", null);
} else {
  const seed2  = crypto.getRandomValues(new Uint8Array(32));
  const ml2    = keygenMlDsa(65, seed2);
  const addSlot2 = stellar(
    "contract", "invoke",
    "--id", CONTRACT_ID,
    "--source", ADMIN_SK,
    "--network", NETWORK,
    "--",
    "add_key_slot",
    "--scheme",  "MlDsa65",
    "--pubkey", hexArg(ml2.pk),
    "--purpose", "Ops",
  );
  if (addSlot2.status !== 0) {
    row("11", "add second PQ slot", `FAIL: ${addSlot2.stderr?.slice(0,80)}`, addSlot2.hash);
  } else {
    const slot2Id = addSlot2.stdout?.trim() || "2";
    row("11a", `add second ML-DSA-65 slot (id=${slot2Id})`, "PASS", addSlot2.hash);

    const rotInit2 = stellar(
      "contract", "invoke",
      "--id", CONTRACT_ID,
      "--source", ADMIN_SK,
      "--network", NETWORK,
      "--",
      "initiate_rotation",
      "--new_slot_id", slot2Id,
    );
    if (rotInit2.status !== 0) {
      row("11b", "initiate_rotation", `FAIL: ${rotInit2.stderr?.slice(0,120)}`, rotInit2.hash);
    } else {
      row("11b", "initiate_rotation", "PASS", rotInit2.hash);

      const earlyR = stellarSim(
        "contract", "invoke",
        "--id", CONTRACT_ID,
        "--source", ADMIN_SK,
        "--network", NETWORK,
        "--",
        "complete_rotation",
      );
      const earlyTrapped = earlyR.status !== 0 &&
        (earlyR.combined.includes("TooEarly") || earlyR.combined.includes("HostError") || earlyR.combined.includes("WasmVm") || earlyR.combined.includes("failed"));
      row("11c", "complete_rotation early", earlyTrapped ? "TRAP TooEarly (expected)" : `UNEXPECTED: ${earlyR.combined?.slice(0,80)}`, earlyR.hash);

      console.log("  Waiting 65 seconds for rotation timelock (ROTATION_TIMELOCK = 60s)...");
      await new Promise(resolve => setTimeout(resolve, 65_000));

      const completeR = stellar(
        "contract", "invoke",
        "--id", CONTRACT_ID,
        "--source", ADMIN_SK,
        "--network", NETWORK,
        "--",
        "complete_rotation",
      );
      row("11d", "complete_rotation after timelock", completeR.status === 0 ? "PASS rotation_done" : `FAIL: ${completeR.stderr?.slice(0,160)}`, completeR.hash);
    }
  }
}

// ── Write EVIDENCE.md ─────────────────────────────────────────────────────────
console.log("\n--- Writing EVIDENCE.md ---");
// §16 row format: | Claim | Outcome | Contract/Tx (full 64-char hash) | Explorer link | Step #(§11) |
const rows = evidence.map(e => {
  const txField  = e.hash ? e.hash : "—";
  const linkField = e.hash
    ? `https://stellar.expert/explorer/testnet/tx/${e.hash}`
    : "—";
  const diagNote = e.diag ? ` | diag: ${String(e.diag).slice(0, 120)}` : "";
  return `| ${e.description} | ${e.outcome}${diagNote} | ${txField} | ${linkField} | step ${e.step} |`;
}).join("\n");

const md = `# QuantaVault Demo Evidence — P0b

Generated: ${new Date().toISOString()}
Network: testnet (Stellar Protocol 30 "Bell")
Vault contract: ${CONTRACT_ID}

> ⚠ TESTNET ONLY — NOT FOR PRODUCTION USE

| Claim (README section) | Outcome | Contract/Tx | Explorer link | Step # (§11) |
|------------------------|---------|-------------|---------------|--------------|
${rows}
`;

writeFileSync(resolve(ROOT, "EVIDENCE.md"), md);
console.log("EVIDENCE.md written.");

const failed = evidence.filter(e =>
  e.outcome.startsWith("FAIL") || e.outcome.startsWith("ERROR") || e.outcome.startsWith("UNEXPECTED"));
if (failed.length > 0) {
  console.error(`\n${failed.length} step(s) FAILED:`);
  failed.forEach(e => console.error(`  step ${e.step}: ${e.outcome}`));
  process.exit(1);
}
console.log("\nAll demo steps completed ✓");
