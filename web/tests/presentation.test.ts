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
function token(name: string, scope = css) {
  const match = scope.match(new RegExp("--" + name + ":\\s*(#[0-9a-f]{6});", "i"));
  assert.ok(match, "Missing direct color token: " + name);
  return match[1];
}

test("text tokens meet WCAG AA (4.5:1) on every dark surface", () => {
  for (const surface of ["ink", "ink-2", "ink-3"]) {
    for (const fg of ["fg", "muted", "faint", "pq", "cl", "pass", "trap"]) {
      const ratio = contrast(token(fg), token(surface));
      assert.ok(ratio >= 4.5, `${fg} on ${surface} is ${ratio.toFixed(2)}:1`);
    }
  }
  assert.ok(contrast(token("ink"), token("fg")) >= 4.5, "primary button text");
  assert.ok(contrast(token("focus"), token("ink")) >= 3, "keyboard focus remains visible");
});

test("text tokens meet WCAG AA (4.5:1) on every light paper surface", () => {
  const paper = css.split(/\n\.paper \{/)[1]?.split("}")[0];
  assert.ok(paper, "Missing .paper token block");
  for (const surface of ["ink", "ink-2", "ink-3"]) {
    for (const fg of ["fg", "muted", "faint", "pq", "cl", "pass", "trap", "violet"]) {
      const ratio = contrast(token(fg, paper), token(surface, paper));
      assert.ok(ratio >= 4.5, `paper: ${fg} on ${surface} is ${ratio.toFixed(2)}:1`);
    }
  }
  assert.ok(contrast(token("ink", paper), token("fg", paper)) >= 4.5, "paper: primary button text");
});

test("reduced-motion users get no smooth scroll or looping animation", () => {
  const block = css.split("@media (prefers-reduced-motion: reduce)")[1];
  assert.ok(block, "a reduced-motion block exists");
  assert.match(block, /scroll-behavior:\s*auto/);
  assert.match(block, /animation-duration:\s*0\.001ms/);
  assert.match(block, /\.marquee-track\s*\{\s*animation:\s*none/);
});

test("the site does not import a remote stylesheet or web font", () => {
  assert.ok(css.includes('@import "tailwindcss"'));
  assert.doesNotMatch(css, /(?:url\(\s*["']?|@import\s+["'])https?:/i);
});
