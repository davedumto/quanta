import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

function channel(n: number) {
  const value = n / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string) {
  return [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
    const start = index * 2 + 1;
    return sum + weight * channel(Number.parseInt(hex.slice(start, start + 2), 16));
  }, 0);
}

function contrast(a: string, b: string) {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function token(name: string) {
  const match = css.match(new RegExp("--" + name + ":\\s*(#[0-9a-f]{6});", "i"));
  assert.ok(match, "Missing direct color token: " + name);
  return match[1];
}

test("key theme colors retain sufficient text contrast across actual light and dark surfaces", () => {
  const pairs = [
    [token("color-vault-paper"), token("color-vault-ink")],
    [token("muted"), token("surface")],
    [token("meta"), token("raised")],
    [token("color-vault-signal"), "#203426"],
    [token("color-vault-fault"), "#35271f"],
    [token("color-vault-cyan"), token("deep")],
    [token("vivid"), token("surface")],
    ["#1c142f", "#cfc2ff"],
    ["#92503d", token("surface")],
    ["#21674f", token("surface")],
  ];
  for (const [foreground, background] of pairs) assert.ok(contrast(foreground, background) >= 4.5);
  assert.ok(contrast(token("focus"), token("surface")) >= 3, "keyboard focus remains visible");
});

test("reduced-motion users get neither smooth scroll effects in the wallet", () => {
  const blocks = css.split("@media (prefers-reduced-motion: reduce)").slice(1);
  assert.ok(blocks.some((block) => /^\s*\{\s*html\s*\{\s*scroll-behavior:\s*auto/.test(block)));
  assert.doesNotMatch(css, /@keyframes|\banimation(?:-name)?:/);
});

test("the site does not import a remote stylesheet or web font", () => {
  assert.ok(css.includes('@import "tailwindcss"'));
  assert.doesNotMatch(css, /(?:url\(\s*["']?|@import\s+["'])https?:/i);
});
