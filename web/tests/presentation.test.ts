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
// Tokens come from the dark :root block only. globals.css also has a legacy
// light `.demo-site` block that redeclares --ink, --muted and others, so an
// unscoped first-match regex would silently depend on file order.
const rootBlock = (() => {
  const start = css.indexOf(":root {");
  assert.notEqual(start, -1, "Missing :root block");
  return css.slice(start, css.indexOf("}", start));
})();

function token(name: string) {
  const match = rootBlock.match(new RegExp("--" + name + ":\\s*(#[0-9a-f]{6});", "i"));
  assert.ok(match, "Missing direct color token in :root: " + name);
  return match[1];
}

/** Composite `fg` at `alpha` over opaque `bg` (both #rrggbb), returning #rrggbb. */
function tint(fg: string, alpha: number, bg: string) {
  const mix = (i: number) => {
    const a = Number.parseInt(fg.slice(i, i + 2), 16);
    const b = Number.parseInt(bg.slice(i, i + 2), 16);
    return Math.round(a * alpha + b * (1 - alpha)).toString(16).padStart(2, "0");
  };
  return "#" + mix(1) + mix(3) + mix(5);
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

test("status text stays readable on its own 14% tinted banner (app StatusBanner tones)", () => {
  for (const surface of ["ink", "ink-2", "ink-3"]) {
    for (const tone of ["pass", "trap", "pq", "cl"]) {
      const banner = tint(token(tone), 0.14, token(surface));
      for (const fg of ["fg", tone]) {
        const ratio = contrast(token(fg), banner);
        assert.ok(ratio >= 4.5, `${fg} on ${tone} banner over ${surface} is ${ratio.toFixed(2)}:1`);
      }
    }
  }
});

test("token lookup is scoped to :root, not the legacy light .demo-site block", () => {
  assert.notEqual(token("ink"), "#070c0e", "must read the dark --ink, not the .demo-site one");
  assert.equal(token("ink"), "#05070a");
});

test("reduced-motion users get no smooth scroll or looping animation", () => {
  const block = css.split("@media (prefers-reduced-motion: reduce)")[1];
  assert.ok(block, "a reduced-motion block exists");
  assert.match(block, /scroll-behavior:\s*auto/);
  assert.match(block, /animation-duration:\s*0\.001ms/);
  assert.match(block, /\.footer-marquee-track\s*\{\s*animation:\s*none/);
});

test("the site does not import a remote stylesheet or web font", () => {
  assert.ok(css.includes('@import "tailwindcss"'));
  assert.doesNotMatch(css, /(?:url\(\s*["']?|@import\s+["'])https?:/i);
});
