# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

QuantaVault: post-quantum custody policies for Stellar treasuries (Protocol 30, CAP-0087 ML-DSA host functions). **Testnet only, unaudited.** Three parts:

- `contracts/quanta-vault/` — Soroban contract (`src/lib.rs`, tests in `src/tests.rs`). Only workspace member in the root `Cargo.toml`.
- `tools/` and `scripts/` — Node ESM tooling (own `package.json` each): `keygen`, `sign`, `verify-passport`, the ML-DSA size/load gate, and `scripts/demo.mjs`, the end-to-end testnet scenario.
- `web/` — Next.js app (the "family pot" demo client; spec in `docs/vault-app.md`).

`make demo` / `EVIDENCE.md` are ground truth for contract behavior; the web app must never break or contradict the terminal demo. The README documents when the team began building and when features landed. Check it before editing its history-sensitive claims.

## Commands

Root (Makefile):
- `make build` — `stellar contract build` (wasm at `target/wasm32v1-none/release/quanta_vault.wasm`)
- `make test` — `cargo test -p quanta-vault` plus `node --test tools/keygen.test.mjs tools/sign.test.mjs tools/verify-passport.test.mjs`
- `make demo` — runs `scripts/demo.mjs` on testnet using the hash in `config/wasm.json`; re-uploads if stale. Needs the Stellar CLI and funded testnet keys.
- `make upload` — upload wasm and rewrite `config/wasm.json`
- Single Rust test: `cargo test -p quanta-vault <test_name>`
- Single tools test: `node --test tools/sign.test.mjs`

Web (run from `web/`, Node >= 22.18):
- `npm run dev` / `npm run build` (uses `--webpack`) / `npm run lint` / `npm run typecheck`
- `npm test` — runs `vitest run` (`__tests__/`, jsdom) **and then** `node --test` on `tests/*.test.ts`. The two directories use different runners: `tests/` is excluded from Vitest.
- Single Vitest file: `npx vitest run __tests__/pot-store.test.ts`; single node test: `node --test tests/policy.test.ts`
- `node db/migrate.mjs` — apply `db/migration.sql` to `TURSO_DATABASE_URL` (default `file:./local.db`), with `TURSO_AUTH_TOKEN` for remote databases.
- `npm run smoke`

## Architecture

**Spend policy (contract + clients must agree).** Payments under the cap need only the owner's Ed25519 signature (a "grace" period). Payments over the per-payment cap need the owner's Ed25519 signature plus a guardian ML-DSA signature, in auth-slot order: Ed25519 slot 0, ML-DSA slot 1. After an armed deadline, the vault is in Strict mode and Ed25519 alone is rejected. Key slots can hold ML-DSA-44, -65 or -87. Rotation is timelocked. `set_caps` needs owner and guardian auth. The spend payload is bound to `token_id`; the web client builds it in `web/lib/payload.ts`, and the contract and server verification must match it. The ML-DSA signing context string is `QuantaVault:v1:spend`, defined in `web/lib/server/guardianSig.ts`. Changing the payload layout means updating the contract, `tools/`, `web/lib/payload.ts` and the server verifier together.

**Web app (`web/`).**
- Routes: `/` landing, `/demo` (recorded and live story), `/app` (dark dashboard with sidebar: `app/app/`, with `new/` and `pot/`), `/invite`, and API routes under `app/api/{pots,invites,payments,pending-payments}`.
- Pot records are split. Chain state is read through `lib/readPot.ts` and `lib/stellar.ts`. A pot's token and name are stored in the server DB (libSQL/Turso via `lib/server/db.ts`, which also embeds its own copy of the migration SQL; keep it in step with `db/migration.sql`). Browser-held keys and the wallet live in `lib/wallet.ts`, `lib/walletKit.ts` and `lib/potStore.ts`.
- `lib/api.ts` is the typed client for the app's own API routes. `lib/server/horizon.ts` verifies payments against Horizon, and `lib/server/guardianSig.ts` checks guardian ML-DSA signatures against the on-chain slot key.
- Balances are batched, cached and retried (`balanceLoader.ts`, `balanceRetry.ts`, `useBalances.ts`, `useVisiblePolling.ts`); polling must not overlap and must back off on failure.
- The guardian signs with their own ML-DSA key on their own device (`guardianKey.ts`, the invite flow), so the owner's browser never holds it.

**Next.js caveat.** `web/AGENTS.md` warns that this Next.js version has breaking changes. Read `web/node_modules/next/dist/docs/` before writing Next-specific code.

**Other.** `tools/browser-gate/` is a vendored bundle used for the in-browser ML-DSA size/load gate. `passport.json` is the canonical passport whose SHA-256 gets anchored on-chain by `anchor_passport`. The release profile is size-optimized (`opt-level = "z"`, `panic = "abort"`) to keep the wasm small.
