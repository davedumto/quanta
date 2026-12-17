# QuantaVault web

A Next.js, React, TypeScript and Tailwind 4 wallet preview for Stellar Hacks: Full Orbit. This UI operates offline. It shows historical Testnet records and a local policy preview, not an account balance or a connected wallet.

## Run locally

Use Node 24 LTS (22.18+ works with the TypeScript tests). In the web folder, run:

```powershell
$env:NEXT_TELEMETRY_DISABLED = "1"
npm.cmd ci --ignore-scripts
npm.cmd run dev -- --port 4273
```

Open **http://127.0.0.1:4273/** on the same device. For the compiled app, run `npm.cmd run build` then `npm.cmd run start -- --port 4273`.

## Judge walkthrough

1. Open **Preview transfer**, and run the **Before cutover** 1 XLM preview with Ed25519. The policy allows it; recorded receipt: step 4.
2. Choose **After cutover**, and run the same amount with Ed25519. Strict blocks it; recorded receipt: step 9. This is a separate historical Testnet transaction.
3. Choose **New key in Strict**, and run the 0.50 XLM preview with ML-DSA-65. Strict allows it; recorded receipt: step 10.
4. Close the dialog with Escape or the close button. **Activity** shows historical transactions. **Verification details** explains the three receipts, scope and policy passport. The bundled passport can be matched locally against the recorded example.

Alternate signatures get a local verdict, not an invented receipt. These examples assume valid keys and payloads and remaining allowance. The contract’s ML-DSA check is distinct from Stellar envelope signing or the co-signing path for larger payments.

## Checks

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
npm.cmd run smoke
```

Run smoke against the compiled preview on localhost. Tests cover recorded and alternate scenarios, receipt provenance, exact passport bytes, key theme contrast and reduced motion. The old plain HTML sketch stays under ignored `prototype/`; it is not the homepage.

## Integration boundary

- `lib/rehearsal.ts` contains fixed local scenarios. Keep read-only production state in a separate adapter, and distinguish stale, loading, not found and unreachable states. Do not activate live wallet controls before the backend and safety design are ready.
- `public/passport-reference.json` contains the exact committed example bytes. Line endings affect the hash. Comparison does not query Stellar or show what is currently stored on-chain.
- A real wallet transfer must not share the local preview control. No wallet connectors, live balance reads, signing or broadcasts are implemented here.
