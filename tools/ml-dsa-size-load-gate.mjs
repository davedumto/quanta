#!/usr/bin/env node
/**
 * tools/ml-dsa-size-load-gate.mjs
 *
 * ML-DSA size and load gate — §10.1 of docs/vault-app.md.
 *
 * Measures:
 *   1. Gzipped JS bundle size (KB) of the files needed to sign with
 *      ML-DSA-65 in a browser (@noble/post-quantum + @noble/hashes/sha3
 *      transitive deps, CJS build).
 *   2. Cold import time (ms): time for Node to load the module from disk,
 *      standing in for parse+compile on a mid-range laptop.
 *   3. Simulated load time on a throttled connection:
 *        - Laptop profile:  Chrome "Fast 3G"  = 1,440 KB/s downstream
 *        - Phone  profile:  Chrome "Slow 3G"  =   195 KB/s downstream
 *      Computed as gzippedBytes / bandwidth.
 *   4. Sign time (ms): time to sign one 139-byte payload (§4 canonical
 *      format) with ml_dsa65.
 *
 * Pass criteria (§10.1):
 *   - Total load (simulated transfer + cold import) under 2,000 ms on
 *     the laptop profile.
 *   - Sign time under 2,000 ms.
 *
 * Outputs a JSON result object to stdout and a human-readable summary
 * to stderr.
 */

import { createRequire } from "module";
import { createReadStream } from "fs";
import { createGzip } from "zlib";
import { resolve as resolvePath } from "path";
import { pipeline } from "stream/promises";
import { Writable } from "stream";
import { fileURLToPath, pathToFileURL } from "url";
import fs from "fs";
import path from "path";
import { performance } from "perf_hooks";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PQ_ROOT = resolvePath(
  __dirname,
  "./node_modules/@noble/post-quantum"
);
const HASHES_ROOT = resolvePath(__dirname, "node_modules/@noble/hashes");

// Files that a bundler would include for ml_dsa65 (CJS, no tree-shaking)
const BUNDLE_FILES = [
  resolvePath(PQ_ROOT, "ml-dsa.js"),
  resolvePath(PQ_ROOT, "_crystals.js"),
  resolvePath(PQ_ROOT, "utils.js"),
  resolvePath(HASHES_ROOT, "sha3.js"),
  resolvePath(HASHES_ROOT, "utils.js"),
  resolvePath(HASHES_ROOT, "_assert.js"),
  resolvePath(HASHES_ROOT, "cryptoNode.js"),
].filter(fs.existsSync);

// Bandwidth constants in KB/s
const FAST_3G_KBS = 1440; // Chrome "Fast 3G"
const SLOW_3G_KBS = 195;  // Chrome "Slow 3G"

// §4 canonical payload: 139 bytes
function makePayload() {
  return new Uint8Array(139).fill(0x42);
}

async function gzippedSize(files) {
  let totalBytes = 0;
  for (const f of files) {
    let count = 0;
    const countStream = new Writable({
      write(chunk, _enc, cb) { count += chunk.length; cb(); },
    });
    await pipeline(createReadStream(f), createGzip({ level: 9 }), countStream);
    totalBytes += count;
  }
  return totalBytes;
}

export async function runGate() {
  // 1. Bundle size
  const gzBytes = await gzippedSize(BUNDLE_FILES);
  const gzKB = gzBytes / 1024;

  // 2. Cold import time — load the module once (cold in this process)
  const t0 = performance.now();
  const { ml_dsa65 } = await import(
    pathToFileURL(resolvePath(PQ_ROOT, "ml-dsa.js")).href
  );
  const importMs = performance.now() - t0;

  // 3. Simulated transfer times
  const laptopTransferMs = (gzBytes / (FAST_3G_KBS * 1024)) * 1000;
  const phoneTransferMs  = (gzBytes / (SLOW_3G_KBS  * 1024)) * 1000;

  const laptopTotalMs = laptopTransferMs + importMs;
  const phoneTotalMs  = phoneTransferMs  + importMs;

  // 4. Keygen + sign time
  const kp = ml_dsa65.keygen();
  const payload = makePayload();
  const t1 = performance.now();
  const sig = ml_dsa65.sign(kp.secretKey, payload);
  const signMs = performance.now() - t1;

  // 5. Verify signature is correct
  const valid = ml_dsa65.verify(kp.publicKey, payload, sig);
  if (!valid) throw new Error("Signature verification failed");

  // 6. Pass criteria
  const LOAD_LIMIT_MS = 2000;
  const SIGN_LIMIT_MS = 2000;
  const SIZE_LIMIT_KB = 2048; // 2 MB

  const loadPass = laptopTotalMs < LOAD_LIMIT_MS;
  const signPass = signMs < SIGN_LIMIT_MS;
  const sizePass = gzKB < SIZE_LIMIT_KB;
  const pass = loadPass && signPass && sizePass;

  return {
    bundleFiles: BUNDLE_FILES,
    gzBytes,
    gzKB,
    importMs,
    laptopTransferMs,
    phoneTransferMs,
    laptopTotalMs,
    phoneTotalMs,
    signMs,
    sigBytes: sig.length,
    signatureValid: valid,
    limits: { SIZE_LIMIT_KB, LOAD_LIMIT_MS, SIGN_LIMIT_MS },
    checks: { sizePass, loadPass, signPass, pass },
  };
}

// Run as main
const r = await runGate();
const sep = "─".repeat(60);
process.stderr.write(`\n${sep}\n`);
process.stderr.write(`  ML-DSA size and load gate (§10.1)\n`);
process.stderr.write(`${sep}\n`);
process.stderr.write(`Bundle files included (${r.bundleFiles.length}):\n`);
for (const f of r.bundleFiles) process.stderr.write(`  ${path.relative(process.cwd(), f)}\n`);
process.stderr.write(`\nMeasurements:\n`);
process.stderr.write(`  Gzipped bundle size:      ${r.gzBytes} bytes  (${r.gzKB.toFixed(3)} KB)\n`);
process.stderr.write(`  Cold import time:         ${r.importMs.toFixed(3)} ms\n`);
process.stderr.write(`  Laptop transfer (Fast3G): ${r.laptopTransferMs.toFixed(3)} ms\n`);
process.stderr.write(`  Laptop total load:        ${r.laptopTotalMs.toFixed(3)} ms  [limit: ${r.limits.LOAD_LIMIT_MS} ms]\n`);
process.stderr.write(`  Phone  transfer (Slow3G): ${r.phoneTransferMs.toFixed(3)} ms\n`);
process.stderr.write(`  Phone  total load:        ${r.phoneTotalMs.toFixed(3)} ms\n`);
process.stderr.write(`  Sign one 139-byte payload:${r.signMs.toFixed(3)} ms  [limit: ${r.limits.SIGN_LIMIT_MS} ms]\n`);
process.stderr.write(`  Signature size:           ${r.sigBytes} bytes\n`);
process.stderr.write(`  Signature valid:          ${r.signatureValid}\n`);
process.stderr.write(`\nCriteria (§10.1):\n`);
process.stderr.write(`  Size < 2 MB:              ${r.checks.sizePass ? "PASS" : "FAIL"} (${r.gzKB.toFixed(3)} KB)\n`);
process.stderr.write(`  Laptop total load < 2s:   ${r.checks.loadPass ? "PASS" : "FAIL"} (${r.laptopTotalMs.toFixed(3)} ms)\n`);
process.stderr.write(`  Sign time < 2s:           ${r.checks.signPass ? "PASS" : "FAIL"} (${r.signMs.toFixed(3)} ms)\n`);
process.stderr.write(`\nOutcome:  ${r.checks.pass ? "PASS" : "FAIL"}\n`);
process.stderr.write(`${sep}\n\n`);

process.stdout.write(JSON.stringify(r, null, 2) + "\n");
process.exit(r.checks.pass ? 0 : 1);
