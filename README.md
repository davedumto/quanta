# QuantaVault

Post-quantum custody policies for long-lived Stellar treasuries, built on Protocol 30 ("Bell") with CAP-0087 ML-DSA host functions.

For a payment over the per-payment limit, the guardian's ML-DSA signature is now on the transaction itself, made with the guardian's own key on the guardian's device. The owner's browser still holds the owner's own keys, so outside this app flow the owner could still spend without the guardian; the app flow cannot.

The team began building locally on 13 December 2026 at about 18:30 WAT, before the submission window opened at 17:00 WAT on 14 December 2026. The git history begins on the date of the first commit, and earlier work is not in git. The browser app added a USDC option alongside XLM on 15 December 2026 (the patched contract checks that token_id matches the signed payload; the token is still stored on the pot record in this browser, so a pot record is local to one browser).


## Prerequisites

- Rust toolchain with `wasm32v1-none` target (`rustup target add wasm32v1-none`)
- [Stellar CLI](https://developers.stellar.org/docs/tools/developer-tools/stellar-cli) (`stellar` in PATH)
- Node.js >= 22.18
- Two funded Stellar testnet accounts (owner and guardian); `make demo` generates them automatically via Friendbot

## Build

```bash
stellar contract build          # compiles contracts/quanta-vault to wasm
```

## Tests

```bash
make test
# runs: cargo test -p quanta-vault
#       node --test tools/keygen.test.mjs tools/sign.test.mjs tools/verify-passport.test.mjs
```

## Demo

```bash
make demo    # deploys to testnet, runs the full scenario, prints every tx hash
```

The terminal demo re-deploys the contract and runs all 25 steps live. On-chain evidence from the 22 Dec 2026 run is in [EVIDENCE.md](EVIDENCE.md). The contract ID from that run is `CAI75OQGGB6KNVXKOBDIHQYKJN2K4KCSSIOVKPZEOOE3SBIEDNAPHF3G`.

## Web app

```bash
cd web
npm install
npm run dev      # starts at http://localhost:3000
```

The `/demo` page walks through all 7 scenes with live testnet calls. The `/app` page is the full family-pot dashboard.

## Status: built and not built

Status at the scope freeze. "Built" means it exists in the repository and, for contract paths, appears in the testnet run in [EVIDENCE.md](EVIDENCE.md). Anything not signed live in the browser is a recording of the terminal run.

| Item | Status | Notes |
|------|--------|-------|
| Vault contract: caps, Grace and Strict modes, deadline arming | Built | Tested; testnet transactions in EVIDENCE.md |
| Guardian-required over-limit spends (`set_guardian`) | Built | Over-limit spends need the guardian's ML-DSA slot |
| ML-DSA-44, -65 and -87 key slots | Built (contract) | Each size has an on-chain spend in EVIDENCE.md |
| Key rotation with timelock | Built (contract) | Fixed 60-second timelock in the contract; the demo run exercises initiate, cancel and complete |
| Passport anchoring and verification | Built | `anchor_passport` plus `tools/verify-passport.mjs` |
| `make demo` terminal scenario | Built | Re-run and evidence regeneration are tracked separately |
| Web app: create a pot, fund it, invite a guardian | Built | Testnet only; keys are throwaway |
| Live in-browser ML-DSA-65 signing for over-limit payments | Built | The guardian signs on their own device; ML-DSA-44 and -87 are not signed in the browser |
| Quantum posture dashboard | Not built | |
| 44 to 65 to 87 agility step-up as an app flow | Not built | The contract accepts all three sizes; there is no step-up flow in the app |
| Guardian-change timelock | Not built | `set_guardian` takes effect immediately when owner and guardian both authorise it |
| Recovery flows (threat-model G3, G4, G6) | Not built | Needs contract paths that do not exist yet |
| Demo video | Built | 24-frame walkthrough of all 7 scenes; voiceover script in docs/ |

## Known limitation: Ed25519-only window before the deadline (G7)

Until the PQ deadline passes, a payment at or under the per-payment limit needs only the ops key's Ed25519 signature. The vault is in Grace mode until `arm_deadline` has been called and the deadline time has passed. A party who could forge Ed25519 signatures could spend up to the per-payment limit, and up to the period ceiling in total, without the guardian. Payments over the per-payment limit always need the guardian's ML-DSA signature, in both modes. After the deadline, every spend needs an ML-DSA signature.

This is how the contract works today and this repository does not change it. The testnet run in [EVIDENCE.md](EVIDENCE.md) shows Ed25519 alone accepted under the limit before the deadline (step 4) and rejected after it (step 9).

## Make targets

| Target  | What it does |
|---------|-------------|
| `build` | Compile the vault contract |
| `demo`  | Full end-to-end testnet run |
| `test`  | Rust + JS test suites |
| `upload`| Upload wasm to testnet and save hash to config/wasm.json |
| `timing`| Re-run demo and emit per-step timing |
| `clean` | Remove build artifacts |
