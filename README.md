# QuantaVault

Post-quantum custody policies for long-lived Stellar treasuries, built on Protocol 30 ("Bell") with CAP-0087 ML-DSA host functions.

> ⚠️ Testnet only. Not audited. No real funds.

For a payment over the per-payment limit, the guardian's ML-DSA signature is now on the transaction itself, made with the guardian's own key on the guardian's device. The owner's browser still holds the owner's own keys, so outside this app flow the owner could still spend without the guardian; the app flow cannot.

The team began building locally on 13 December 2026 at about 18:30 WAT, before the submission window opened at 17:00 WAT on 14 December 2026. The git history begins on the date of the first commit, and earlier work is not in git. The browser app added a USDC option alongside XLM on 15 December 2026 (the patched contract checks that token_id matches the signed payload; the token is still stored on the pot record in this browser, so a pot record is local to one browser).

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

## Make targets

| Target  | What it does |
|---------|-------------|
| `build` | Compile the vault contract |
| `demo`  | Full end-to-end testnet run |
| `test`  | Rust + JS test suites |
| `upload`| Upload wasm to testnet and save hash to config/wasm.json |
| `timing`| Re-run demo and emit per-step timing |
| `clean` | Remove build artifacts |
