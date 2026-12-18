import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { getBundledPassportBytes } from "../lib/reference-bytes.ts";
import { EVIDENCE_SOURCE_REVISION } from "../lib/rehearsal.ts";
import {
  comparePassportBytes, MAX_PASSPORT_BYTES, REFERENCE_DIGEST,
} from "../lib/passport.ts";

const root = new URL("../../", import.meta.url);
const publicFile = new URL("../public/passport-reference.json", import.meta.url);
const bundled = readFileSync(publicFile);
const bytes = (value: Uint8Array) => Uint8Array.from(value).buffer;

test("validates the exact bundled example against its pinned checksum", async () => {
  const result = await comparePassportBytes(bytes(bundled), crypto.subtle);
  assert.deepEqual(result, { actual: REFERENCE_DIGEST, matched: true });
});

test("checks the committed source blob when Git history is present", (context) => {
  let committed: Buffer;
  try {
    committed = execFileSync("git", ["show", EVIDENCE_SOURCE_REVISION + ":passport.json"], {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch {
    context.skip("Git or the pinned revision is unavailable (e.g. source ZIP or shallow checkout).");
    return;
  }
  assert.deepEqual(bundled, committed);
});

test("a CRLF reformat changes the bytes and fails the exact match", async () => {
  const changed = new TextEncoder().encode(bundled.toString("utf8").replace(/\r?\n/g, "\r\n"));
  const result = await comparePassportBytes(bytes(changed), crypto.subtle);
  assert.notEqual(result.actual, REFERENCE_DIGEST);
  assert.equal(result.matched, false);
});

test("empty and oversized files receive actionable validation", async () => {
  await assert.rejects(comparePassportBytes(new ArrayBuffer(0), crypto.subtle), /non-empty/);
  await assert.rejects(comparePassportBytes(new ArrayBuffer(MAX_PASSPORT_BYTES + 1), crypto.subtle), /128 KiB/);
});

test("unavailable Web Crypto reports a secure-context requirement", async () => {
  await assert.rejects(comparePassportBytes(bytes(bundled), undefined), /localhost or HTTPS/);
});

test("the browser sample equals the downloadable file byte for byte", async () => {
  const reference = getBundledPassportBytes();
  assert.deepEqual(Buffer.from(reference), bundled);
  assert.equal((await comparePassportBytes(reference, crypto.subtle)).matched, true);
});


test("the web Git attribute prevents Windows from modifying the reference bytes", () => {
  const attributes = readFileSync(new URL("../.gitattributes", import.meta.url), "utf8");
  assert.match(attributes, /^\/public\/passport-reference\.json -text\r?$/m);
});