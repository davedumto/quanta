import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Guard: every var(--x) used by the /app stylesheets must be defined in a scope
// that stylesheet can actually see. An undefined custom property does not fail
// loudly: the declaration silently becomes invalid at computed-value time
// (e.g. `background: var(--page-bg)` was transparent for weeks).

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const globals = read("../app/globals.css");
const layout = read("../app/layout.tsx");

/** Body of the first top-level rule whose selector is exactly `selector`. */
function block(css: string, selector: string): string {
  const start = css.search(new RegExp("(^|\\n)" + selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{"));
  assert.notEqual(start, -1, `Missing block: ${selector}`);
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  throw new Error(`Unterminated block: ${selector}`);
}

const declared = (css: string) => new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/gi)].map((m) => m[1]));
const used = (css: string) => [...css.matchAll(/var\(\s*(--[a-z0-9-]+)\s*[,)]/gi)].map((m) => m[1]);

// next/font variables are set on <html> by app/layout.tsx.
const fontVars = new Set([...layout.matchAll(/variable:\s*"(--[a-z0-9-]+)"/g)].map((m) => m[1]));
for (const v of ["--font-geist-sans", "--font-geist-mono"]) fontVars.add(v); // GeistSans / GeistMono

const rootScope = new Set([...declared(block(globals, ":root")), ...declared(block(globals, "@theme inline")), ...fontVars]);
const demoScope = new Set([...rootScope, ...declared(block(globals, ".demo-site"))]);

function undefinedVars(path: string, visible: Set<string>): string[] {
  const css = read(path);
  const scope = new Set([...visible, ...declared(css)]);
  return [...new Set(used(css).filter((name) => !scope.has(name)))].sort();
}

test("app.css (rendered under .demo-site) only uses defined custom properties", () => {
  assert.deepEqual(undefinedVars("../app/app/app.css", demoScope), []);
});

test("pot.css (rendered under .pot-site, dark root tokens) only uses defined custom properties", () => {
  assert.deepEqual(undefinedVars("../app/app/pot/pot.css", rootScope), []);
});

test("qv.css (the dark /app pages, rendered on :root tokens) only uses defined custom properties", () => {
  assert.deepEqual(undefinedVars("../app/app/qv.css", rootScope), []);
});

test("the guard itself detects an undefined property", () => {
  assert.ok(!rootScope.has("--page-bg"));
  assert.ok(used("a { background: var(--page-bg); }").includes("--page-bg"));
});
