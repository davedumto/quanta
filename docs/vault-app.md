# QuantaVault Demo App (interactive vault app)

Status: v3, 14 Dec 2026. Supersedes v2 (13 Dec). Changes from v2 are marked CHANGED.
Companions: README.md (claims), docs/TECHNICAL.md §11a (build spec), docs/THREAT_MODEL.md (what the app demonstrates).

Persona: Family pot. The app is a family savings pot on Stellar. The owner is a parent. The guardian is a second trusted adult. The pot pays school fees. (README/threat model may still use treasury-issuer framing; demo copy follows the family pot.)

## 1. What this app is, and is not

One sentence: an interactive, zero-build web client that puts a real QuantaVault contract in the judge's hands. The judge connects, attacks it, and watches it hold, under a banner that says exactly what it is.

| It IS | It is NOT |
|---|---|
| A working client of the QuantaVault protocol: reads state, signs testnet transactions, replays the demo's attacks | A wallet product or custody service |
| Proof the protocol embeds: one contract, different configs | New contract logic. The app only calls §5 operations that already exist |
| An interactive surface on the same engine as the terminal demo | A mainnet service. Testnet only, with the banner on the first screen |
| The judge's hands-on path: "try to break it yourself" | A replacement for `make demo`. The terminal remains ground truth |

Branding (first-class requirement):
- Persistent badge on every screen: **Powered by QuantaVault**
- Hero line on the first screen: **Running on the Quanta protocol.**
- The same two strings appear verbatim in the README demo section, the slides, and the video script (one wording, three surfaces).
- Accuracy guard: "Quanta protocol" means the QuantaVault contract system (contract and tooling). We never imply a separate chain or L1.

## 2. Design principles

| # | Principle | Consequence |
|---|---|---|
| D1 | The app operates the demo pot and nothing else | Wallet and signing are in scope only against a QuantaVault instance on testnet, only with throwaway keys |
| D2 | Never blocks the terminal demo | `make demo` is ground truth. App failure must not affect the demo |
| D3 | First screen shows the testnet banner | Same wording as the terminal and video: kit unaudited, no real funds |
| D4 | Honesty footer on every screen | "Illustrative story · testnet values · no real money · every transaction real" (family pot persona, decided in §11 row 1) |
| D5 | Zero new contract logic | Every action maps 1:1 to an existing §5 operation (table in §4) |
| D6 | Next.js stack, no CDN runtime code | Next.js app in `web/`, built and served by `make app`. No CDN for runtime code. Vendored dependencies only where the stack requires them. |
| D7 | Every result has a receipt | Transaction hash and explorer link on every result. Rejections show the actual on-chain error |
| D8 | Dual-mode resilience | Live mode (RPC reachable) switches to narrated mode (`story-data.js`) automatically |
| D9 | CHANGED: every interactive beat has a tested signer before it is promised | A button is shown as live only after its signing path has passed a test. Otherwise it is shown as a recorded beat, labeled as such |

## 3. Scope tiers

| Tier | Name | What | When | Gate |
|---|---|---|---|---|
| 0 | Terminal demo (`make demo`) | Real lifecycle, writes EVIDENCE.md and `web/story-data.js` | Ongoing | Ground truth, always first |
| 1A | Vault app: live actions | Play-pot deploy, demo wallet, live state, 3 attack buttons (Drain, Raise, Swap/Cancel) | After Tier 0 steps 1–6 are green and Day 9 closure is accepted | Starts only when the gate is met |
| 1B | Vault app: school fees and graduation | School fees success (needs in-browser ML-DSA), strict-mode rejection display, passport QR and verify | After the ML-DSA size test passes (see §10) | Cut-line: 26 Dec |
| 2 | Dashboard | Multi-pot state overview | Cut from the hackathon | Out |
| 3 | Post-hackathon | Freighter, i18n, PWA, real rails, recovery UX | Never in the judging path | Out |

CHANGED: Freighter moves to post-hackathon. The judge needs nothing installed.

## 4. Screens and live actions

### 4.1 Shell (all screens)

- Testnet banner (top, always): testnet only, unaudited kit, no real money
- Badge (header, always): Powered by QuantaVault
- Honesty footer (bottom, always): illustrative story · testnet values · no real money · every transaction real
- Quantum countdown chip: live tick to the graduation deadline
- Wallet chip: connected demo key (role: Ops, Owner, or Guardian), labeled "demo key · testnet · throwaway"

### 4.2 The spine: 7 scenes

| # | Scene | Result | Spec step |
|---|---|---|---|
| 1 | The pot (rules card, keys, address) | none | 3 |
| 2 | Money in (funded transaction) | success | 3 |
| 3 | The drain attempt | rejected | 1 / 5 |
| 4 | The raise (set_caps by owner alone) | rejected | 1b |
| 5 | The swap (hostile rotation, guardian cancels) | canceled | 2 |
| 6 | School fees (hybrid two-key spend) | success | 6 (+6b) |
| 7 | Graduation (countdown, strict rejection, ML-DSA success) | rejected, then success | 8–10, 12–13 |

Scenes 6 and 7 use ML-DSA signing. Their status depends on §10.

### 4.3 Live actions: the judge becomes the attacker

Each button signs with in-page throwaway keys against the play pot (§6) and shows the real on-chain result, either success or the actual trap message.

| Button | Judge does | Expected chain result | Spec step | Threat IDs | Status |
|---|---|---|---|---|---|
| Drain as Ops (amount above per-tx threshold) | Signs with ops key | REJECTED: over-cap needs owner and ML-DSA | 1 / 5 | T1, T9 | Live (1A) |
| Raise the ceiling | set_caps as owner alone | TRAP: guardian auth missing | 1b | T10 | Live (1A) |
| Swap the lock, then Cancel | Hostile rotation starts; guardian cancels in-window | CANCELED | 2 | T11 | Live (1A) |
| Pay school fees | Two-step hybrid sign (owner Ed25519 plus ML-DSA) | SUCCESS with transaction hash | 6 / 6b | T9 (legitimate path) | Gated by §10 |
| Spend after graduation | Ed25519-only spend after the deadline | REJECTED (strict), then ML-DSA succeeds | 8–10 | T20, T21 | Gated by §10 |

CHANGED: the school-fees signer is the owner's key, not a "parent" key. The contract requires owner Ed25519 plus an active ML-DSA slot on over-cap spends (TECHNICAL.md §6.1), so the UI must name the owner, not a parent role.

### 4.4 Passport (Tier 1B)

- Rules snapshot and SHA-256 digest, with a vendored QR code (no CDN)
- Verify button: recomputes the digest and compares it with the anchor on-chain
- Copy-hash button, and a pointer to `make verify-passport` as the independent check

## 5. Data contract

`demo.mjs` writes:

```javascript
window.STORY = {
  network, network_passphrase, banner, contract_id,
  deadline: { armed_at_s, activates_at_s, mode },
  passport: { json_url, sha256, anchor_tx },
  sizes:    { ed25519_bytes: 64, mldsa65_bytes: 3309 },
  scenes: [ { id, title, narration, tx_hash, explorer_url,
              result: "success" | "rejected", amount, asset,
              ts_s, step_ref } ]
}
```

CHANGED: timestamps are in seconds (`_s`), matching TECHNICAL.md §3 after the S0b sign-off.

Plus `web/session.js`, written by `make app` (testnet only, throwaway):

```javascript
window.SESSION = { contract_id, network_passphrase,
                   keys: { ops, owner, guardian }, play_pot: true }
```

- `story-data.js` and `session.js` are placed in `web/public/` and loaded with a script tag from the public path (`/story-data.js`, `/session.js`).
- `file://` loading is no longer supported.
- Keys in `session.js` are the throwaway Friendbot-funded demo keys. The file header and the UI label them as throwaway.
- A missing or stale file shows "run make demo first" and drops to narrated mode. The app never invents data (D7, D8).

## 6. The play pot

After the recorded demo runs, its deadline has graduated: strict mode is active and Ed25519 spends fail. A judge replaying school fees would then fail for the wrong reason. So:

- `make app` provisions a fresh play pot, using the same deploy path as the demo: Friendbot, `stellar contract deploy`, then rules configured. The deadline window is set so the judge can replay every pre-graduation beat.
- The recorded demo instance is the display spine (scenes, transaction hashes, EVIDENCE.md).
- The play pot is the operate target. Its transactions are also real, hash-linked, and printed to the console.
- Zero new contract logic: it is the demo's deploy script, run again (D5).

CHANGED: `make app` must check Friendbot and RPC reachability before provisioning, and print a clear failure message if either is down. Provisioning should be done before the demo, not on stage.

## 7. Tech stack

| Choice | Why |
|---|---|
| Next.js app in `web/` (same stack as landing page) | One stack for landing and demo. Judges can still view source in the repo |
| Vendored Stellar JS SDK, pinned 17.4.0, one file in `web/vendor/` | Builds and signs Soroban transactions in the browser. No CDN |
| In-page throwaway demo keys from `session.js` | Judges need nothing installed |
| Narrated fallback from `story-data.js` | D8: RPC unreachable switches to narrated mode |
| QR library vendored in the repo | Offline passport QR |
| `make app` = provision play pot, then `next build` and `next start` | One command. Uses the existing Next.js toolchain in `web/` |
| Inline SVG, system fonts | Works in the sandboxed preview |
| In-browser ML-DSA (wasm) | CHANGED: required for school fees and graduation success. Not optional. Size and load time tested first (§10) |

## 8. Demo-day runbook

1. `make demo`: terminal lifecycle, writes EVIDENCE.md (ground truth first, D2).
2. `make verify-passport`: independent check on stage.
3. `make app`: provisions the play pot, then runs `next start`.
4. Walk scenes 1 to 7 narrated against the terminal output.
5. Hand over the keyboard. The judge clicks Drain, Raise, Swap and Cancel, and School Fees if live. Each result is a testnet transaction with a hash.
6. Scan the passport QR from the judge's phone (if Tier 1B is live).

CHANGED: add a **pre-flight step** the morning of the demo: run `make app`, click every live button once, confirm each returns a hash or the expected trap, and confirm narrated mode loads with the network disconnected.

Fallback ladder: live actions fail, then narrated mode (D8), then terminal only. The terminal demo never depends on the app, in either direction.

## 9. Honesty and compliance

| Rule | Mechanism |
|---|---|
| Testnet banner | First screen, always visible (D3) |
| Honesty footer | All four clauses, every screen (D4) |
| Throwaway keys disclosed | `session.js` header comment and UI label "demo key · testnet · throwaway" |
| Friendbot disclosed | Scene 2 states testnet XLM is printed for the demo |
| No "first", "best", or "safest" | Same wording as README and video |
| Every action has a receipt | Transaction hash and explorer link. Rejections show the real trap text (D7) |
| Branding accuracy | "Powered by QuantaVault" and "Running on the Quanta protocol." No chain or L1 implication (§1) |
| Recorded beats are labeled | CHANGED: any beat not signed live is labeled "recorded from terminal run" in the UI |

## 10. ML-DSA gate and schedule

CHANGED: in-browser ML-DSA moves from "cut first" to a gate that is tested before the rest of Tier 1B is built.

### 10.1 ML-DSA size and load test (first task)

Measure the in-browser ML-DSA-65 signing module:
- Compressed wasm or JS size, in KB
- Time to load on a mid-range laptop and a mid-range phone, on a throttled connection
- Time to sign one payload
- Pass criteria: total load under 2 MB and signing under 2 seconds on the laptop profile. Record the actual numbers, not the target.

### 10.1a Result (22 Dec 2026)

Measured with `node tools/ml-dsa-size-load-gate.mjs` (three runs). Machine: Intel Core i7-7500U at 2.70 GHz, Node 24.14.0, Windows. The module measured is ML-DSA-65 from `@noble/post-quantum` with its `@noble/hashes` dependencies.

| Measure | Run 1 | Run 2 | Run 3 | Limit |
|---|---|---|---|---|
| Gzipped bundle size | 16.6 KB | 16.6 KB | 16.6 KB | under 2 MB |
| Cold import time | 59 ms | 34 ms | 27 ms | n/a |
| Laptop load (Fast 3G transfer + import) | 71 ms | 46 ms | 39 ms | under 2000 ms |
| Phone load (Slow 3G transfer + import) | 145 ms | 120 ms | 112 ms | no limit set |
| Sign one 139-byte payload | 11.8 ms | 23.3 ms | 13.6 ms | under 2000 ms |

Signature size 3309 bytes; the signature verified in every run. All pass criteria are met with a wide margin.

What this does not show: the numbers come from Node on a laptop, not from a browser. The transfer times are computed from the gzipped size and a fixed bandwidth, not measured on a throttled connection. The phone figure is a calculation, and no mid-range phone was tested. The size counts the noble sources only, not the application bundle. Treat the result as strong evidence that size and signing time are not a problem, and run the same signing in a real mobile browser before claiming a phone figure.

### 10.2 Outcome decides the school-fees beat

| Result | School fees | Graduation success |
|---|---|---|
| Pass | Live two-step signing in the browser | Live ML-DSA signing |
| Fail | Recorded beat from the terminal run, labeled as such | Recorded beat, labeled as such |

Either way, the video and the README must describe the beat accurately.

### 10.3 Schedule

- Tier 1A starts after Tier 0 steps 1–6 are green and Day 9 is accepted. Target: Days 10–11.
- The ML-DSA size test runs in parallel with Tier 1A, since it doesn't depend on the app.
- Tier 1B starts only if the size test passes. Otherwise it becomes recorded beats only.
- Hard cut-line: 26 Dec. The app freezes at whatever tier is green. Video and submission (27–29 Dec) never move for the app.
- Cut order: 1B to recorded beats, then narrated-only (D8 automatic), then the app off entirely. Terminal demo, EVIDENCE.md, README, and video are never cut.

## 11. Open decisions

| # | Decision | Owner | Needed by |
|---|---|---|---|
| 1 | Persona: family pot (parent = owner, second trusted adult = guardian) | CTO | 15 Dec (done) |
| 2 | ML-DSA gate outcome (§10.1) | Engineer, with CTO review | 17 Dec (result recorded in §10.1a: pass) |
| 3 | Whether school fees is live or recorded (follows §10.2) | CTO | 18 Dec (live: the guardian signs ML-DSA-65 in the browser; see §10.1a for the limits of the measurement) |

## 12. Roadmap (post-hackathon)

- Freighter as default, plus hardware wallets. Drop in-page keys.
- Real rails: USDC, remittance in and out.
- Multi-pot dashboard.
- i18n and PWA with event notifications.
- Recovery UX for threat-model G3, G4, and G6, once the contract paths exist.
- In-browser ML-DSA as the default graduation signer.

## 13. Traceability

| This document | Feeds |
|---|---|
| §4 actions and TECHNICAL §5 ops catalog, §11 steps | D5: zero new contract logic |
| §4 threat IDs and THREAT_MODEL §11 | The app demonstrates the model |
| §9 honesty and README sources, video script | One wording, three surfaces |
| §3 and §10 cut order and TECHNICAL §15 | Schedule honesty |
| §1 branding and README demo section | Badge and hero strings verbatim |

## 14. Changelog

- v4 (15 Dec 2026): Owner decision: demo app uses the same Next.js stack as the landing page in `web/`. D6 updated from no-build-step static files to Next.js app in `web/`, built and served by `make app` with no CDN runtime code and vendored dependencies only where required. §7 updated to Next.js stack and `make app` runs `next build` then `next start` (not `python3 -m http.server`). §5 updated: `story-data.js` and `session.js` move to `web/public/` and load via script tags from `/story-data.js` and `/session.js`; `file://` loading is no longer supported. §8 updated: `make app` provisions the play pot, then runs `next start`.
- v4 note (15 Dec 2026): Period ceiling confirmed at 30 XLM (300000000 stroops) to match the deployed vault. No contract change. All amounts use 10,000,000 stroops per XLM.
- 15 Dec 2026: persona set to family pot. Copy, roles, and scene 7 pill updated. No contract change.
- v3 (14 Dec 2026): ML-DSA gate added (§10) and school-fees signer changed to owner (§4.3). Freighter moved to post-hackathon. Pre-flight step added (§8). Recorded beats must be labeled (§9). Timestamps changed to seconds (§5). D9 added. Persona marked TBD. Open decisions listed (§11).
- v2 (13 Dec 2026): app is interactive; play pot added; Freighter optional in Tier 1B.
- v1 (13 Dec 2026): narrated only.