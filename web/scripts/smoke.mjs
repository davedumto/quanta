import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const arg = process.argv[2] ?? "http://127.0.0.1:4273/";
const origin = new URL(arg);
if (origin.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)
  || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) {
  throw new Error("Smoke checks must point to a plain HTTP localhost app root.");
}
const expected = "fc1eb87fdfc694d08d5cec5ebde791c389cc27ac5d04237537b926b6401dd1b8";
const responseOptions = { redirect: "error", signal: AbortSignal.timeout(10_000) };
const fetchLocal = (path) => {
  const target = new URL(path, origin);
  assert.equal(target.origin, origin.origin, "Refusing to request an external asset");
  return fetch(target, responseOptions);
};

const [page, fixture] = await Promise.all([fetchLocal("/"), fetchLocal("/passport-reference.json")]);
assert.equal(page.status, 200);
assert.equal(fixture.status, 200);
assert.match(page.headers.get("content-type") ?? "", /text\/html/);
assert.match(fixture.headers.get("content-type") ?? "", /application\/json/);
const html = await page.text();
assert.match(html, /QuantaVault \| Treasury wallet preview/);
assert.match(html, /Ready to preview/);
const headline = html.match(/<h1(?:\s[^>]*)?>(.*?)<\/h1>/s);
assert.ok(headline, "Expected a single top-level heading");
assert.equal(headline[1].replace(/<!--.*?-->/gs, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(), "Treasury wallet");
assert.match(html, /separate Testnet transactions/);
assert.match(html, /Under-limit fixtures only/);
assert.match(html, /Recorded transfers, not previews/);
assert.match(html, /Verification details/);
assert.match(html, /Check bundled sample/);
assert.match(html, /No wallet, signing, live vault reads, or broadcasts/);

const headers = page.headers.get("content-security-policy") ?? "";
assert.match(headers, /connect-src 'self'/, "Use the production start command for this check");
assert.match(headers, /form-action 'none'/);
assert.equal(page.headers.get("x-content-type-options"), "nosniff");
assert.equal(page.headers.get("referrer-policy"), "no-referrer");
assert.equal(createHash("sha256").update(Buffer.from(await fixture.arrayBuffer())).digest("hex"), expected);

const js = Array.from(html.matchAll(/<script[^>]+src="([^"]+)"/g), (match) => match[1]);
const styles = Array.from(html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g), (match) => match[1]);
assert.ok(js.length > 0 && styles.length > 0);
const uniqueAssets = [...new Set([...js, ...styles])];
const sizes = await Promise.all(uniqueAssets.map(async (path) => {
  const res = await fetchLocal(path);
  assert.equal(res.status, 200, path + " failed to load");
  return (await res.arrayBuffer()).byteLength;
}));
console.log("PASS locally served HTML, passport fixture, security headers and " + uniqueAssets.length + " same-origin assets.");
console.log("HTML: " + Buffer.byteLength(html) + " bytes; static route assets (uncompressed): " + sizes.reduce((a, b) => a + b, 0) + " bytes.");
