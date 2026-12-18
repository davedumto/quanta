# QuantaVault web

The public site for QuantaVault, built for Stellar Hacks: Full Orbit. It uses Next.js 16, React 19, Tailwind 4 and Motion. It explains the threat and the policy, lets visitors run the contract's `spend()` rules in an interactive console, and links every claim to the recorded Testnet run in the root `EVIDENCE.md`.

The site is read-only. It connects no wallet, reads no live chain state, and signs or broadcasts nothing.

## Run locally

Use Node 24 LTS (22.18+ works with the TypeScript tests). In the web folder:

```powershell
$env:NEXT_TELEMETRY_DISABLED = "1"
npm.cmd ci --ignore-scripts
npm.cmd run dev -- --port 4273
```

Open **http://127.0.0.1:4273/**. For the compiled app, run `npm.cmd run build`, then `npm.cmd run start -- --port 4273`.

## Sections

| # | Section | What it shows |
|---|---------|---------------|
| — | Hero | A live 3-D module lattice (the hard problem behind ML-DSA) and the vault's key slots after the run |
| 01 | Threat | Why Ed25519 treasuries need a scheduled migration, plus on-chain key and signature sizes |
| 02 | Policy | The Grace/Strict × UnderCap/OverCap signature matrix and the governance guardrails |
| 03 | Console | An interactive `spend()` trace: set the clock, amount, period usage and signatures; recorded paths link their Testnet transaction |
| 04 | Lifecycle | The full migration in nine chapters, each with its step receipts |
| 05 | Proof | Every `EVIDENCE.md` row, filterable, with explorer links |
| 06 | Passport | The anchored policy passport and a local SHA-256 byte check |

## Judge walkthrough

1. Under **Console**, choose the recorded path **4 Grace payout** and run `spend()`. It settles and links step 4.
2. Choose **9 Ed25519 after deadline**. It traps with `Unauthorized`, and links the transaction that failed on-chain.
3. Choose **10 ML-DSA-65 in Strict**. It settles and links step 10. Try ML-DSA-44 and -87 as well (steps 7d and 7e).
4. Choose **6 Hybrid OverCap**, then **6b Break the ceiling**, to see the hybrid rule and the period ceiling.
5. Under **Passport**, select **Check bundled sample** to match the anchored digest byte for byte.

## Checks

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
npm.cmd run smoke
```

Run smoke against the compiled app on localhost. Tests cover the policy mirror against the contract's rules, recorded receipts against `EVIDENCE.md`, exact passport bytes, WCAG AA contrast for every text token, and reduced motion.

## Integration boundary

- `lib/policy.ts` mirrors the authorization order of `spend()` in `contracts/quanta-vault/src/lib.rs`. If the contract changes, update it and `tests/policy.test.ts` together.
- `lib/evidence.ts` holds the recorded run. Keep it in step with `EVIDENCE.md`; the tests fail if a transaction hash is missing from that file.
- `public/passport-reference.json` holds the exact committed bytes. Line endings change the hash.
- A live read adapter (`get_config`, `get_key_slot`, `get_accumulator`, `get_passport`) or a real wallet flow must stay separate from the console, with explicit loading, stale and unreachable states.

## Credits

- Photo in the custody band (`public/media/band-cables.jpg`): Scott Rodgerson, [Unsplash](https://unsplash.com/photos/PSpf_XgOM5w), used under the Unsplash License. Resized to 2400 px and re-encoded without metadata.
- Fonts in `app/fonts/` (Hubot Sans, Instrument Serif, Doto, Martian Mono) are self-hosted under the SIL Open Font License; licence files sit beside them.
