"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createPot, type CreatePotResult, type CreateProgress, type CreateStep } from "../../../lib/createPot";
import { POT_KEYS_WARNING, hasPot, savePot } from "../../../lib/potStore";
import { readCaps, type PotCaps } from "../../../lib/readPot";
import { baseUnitLabel, formatAmount, type TokenSymbol } from "../../../lib/amounts";
import {
  QUANTA_VAULT_WASM_HASH,
  REFERENCE_CONTRACT_ID,
  USDC_ISSUER,
  USDC_SAC,
  XLM_SAC,
  explorerContract,
} from "../../../lib/stellar";

const TOKEN_SAC: Record<TokenSymbol, string> = { XLM: XLM_SAC, USDC: USDC_SAC };

const STEPS: { step: CreateStep; label: string }[] = [
  { step: "fundParent", label: "Fund parent account (Friendbot)" },
  { step: "fundGuardian", label: "Fund guardian account (Friendbot)" },
  { step: "trustline", label: "Add USDC trustline to parent account" },
  { step: "deploy", label: "Deploy vault from existing WASM hash" },
  { step: "initialize", label: "Initialize caps, owner and guardian" },
  { step: "addKeySlot", label: "Register guardian ML-DSA-65 slot" },
  { step: "verify", label: "Verify key slots on testnet" },
];

type CapsState =
  | { status: "loading" }
  | { status: "ready"; caps: PotCaps }
  | { status: "error"; error: string };

type StepState = CreateProgress & { status: CreateProgress["status"] | "idle" };

export default function NewPotPage() {
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState<TokenSymbol>("XLM");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreatePotResult | null>(null);
  const [keysStored, setKeysStored] = useState(false);
  const [caps, setCaps] = useState<CapsState>({ status: "loading" });
  const [steps, setSteps] = useState<Record<CreateStep, StepState | undefined>>({
    fundParent: undefined,
    fundGuardian: undefined,
    trustline: undefined,
    deploy: undefined,
    initialize: undefined,
    addKeySlot: undefined,
    verify: undefined,
  });

  const loadCaps = useCallback(async () => {
    setCaps({ status: "loading" });
    try {
      const read = await readCaps(REFERENCE_CONTRACT_ID);
      setCaps({ status: "ready", caps: read });
    } catch (e: any) {
      setCaps({ status: "error", error: e?.message || String(e) });
    }
  }, []);

  useEffect(() => {
    void loadCaps();
  }, [loadCaps]);

  const onProgress = (progress: CreateProgress) => {
    setSteps((prev) => ({ ...prev, [progress.step]: progress }));
  };

  const onCreate = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    setKeysStored(false);
    setSteps({
      fundParent: undefined,
      fundGuardian: undefined,
      trustline: undefined,
      deploy: undefined,
      initialize: undefined,
      addKeySlot: undefined,
      verify: undefined,
    });
    try {
      const created = await createPot({ token, onProgress });
      setResult(created);
      savePot({
        version: 1,
        contractId: created.contractId,
        createdAt: created.createdAt,
        token: created.token,
        tokenSacId: TOKEN_SAC[created.token],
        parentPublicKey: created.parentPublicKey,
        guardianPublicKey: created.guardianPublicKey,
        guardianMlDsaPublicKeyHex: created.guardianMlDsaPublicKeyHex,
        opsEdPublicKey: created.opsEdPublicKey,
        mlSlotId: created.mlSlotId,
        parentSecret: created.parentSecret,
        guardianEdSecret: created.guardianEdSecret,
        guardianMlDsaSecretHex: created.guardianMlDsaSecretHex,
        opsEdSecret: created.opsEdSecret,
      });
      const stored = hasPot(created.contractId);
      setKeysStored(stored);
      if (!stored) {
        setError(
          "The pot was created on testnet, but this browser refused to store its keys (storage may be blocked). The keys for this pot are not available after you leave this page.",
        );
      }
    } catch (e: any) {
      const message = e?.message || String(e);
      setError(message);
      setSteps((prev) => {
        const running = Object.values(prev).find((step) => step?.status === "running");
        if (!running) return prev;
        return { ...prev, [running.step]: { ...running, status: "failed", error: message } };
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="demo-site app-site">
      <div className="testnet-banner" role="status">
        <div className="container testnet-banner-inner">
          <span className="testnet-banner-label">TESTNET ONLY</span>
          <span className="testnet-banner-text">Unaudited kit. No real money. Demo keys are throwaway.</span>
        </div>
      </div>

      <header className="site-header demo-header">
        <div className="container header-inner">
          <div className="wordmark">
            <Link className="wordmark-name" href="/">QuantaVault</Link>
            <span className="wordmark-tag">Family pot</span>
          </div>
          <div className="demo-header-right">
            <span className="powered-badge">Powered by QuantaVault</span>
            <div className="chip-row">
              <div className="status-chip">
                <span className="status-chip-label">Network</span>
                <span className="status-chip-value">Stellar testnet</span>
              </div>
              <div className="status-chip">
                <span className="status-chip-label">Wallet</span>
                <span className="status-chip-value">Keys in this browser · testnet · throwaway</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="app-main">
        <div className="container app-stack">
          <div className="app-grid">
            <section className="app-card">
              <p className="app-kicker">Create a family pot</p>
              <h1 className="app-title">A savings pot with rules</h1>
              <p className="app-lead">
                This creates a real QuantaVault on Stellar testnet, entirely from this browser. The parent (owner)
                controls the pot. A second trusted adult (guardian) is required for sensitive changes. Caps limit how
                much can leave.
              </p>

              <div className="app-token-choice" role="radiogroup" aria-label="Pot token">
                <label>
                  <input
                    type="radio"
                    name="pot-token"
                    value="XLM"
                    checked={token === "XLM"}
                    disabled={busy}
                    onChange={() => setToken("XLM")}
                  />
                  XLM (default)
                </label>
                <label>
                  <input
                    type="radio"
                    name="pot-token"
                    value="USDC"
                    checked={token === "USDC"}
                    disabled={busy}
                    onChange={() => setToken("USDC")}
                  />
                  USDC
                </label>
              </div>
              <p className="muted" style={{ marginTop: 8 }}>
                {token === "XLM"
                  ? "XLM is the native testnet asset. No trustline is needed."
                  : `USDC is Circle testnet USDC (issuer ${USDC_ISSUER}). A USDC trustline lets the parent account hold it; the vault contract does not need one.`}
              </p>

              <div className="app-status" role="note" style={{ marginBottom: 14 }}>
                <p className="app-status-label">Keys warning</p>
                <p className="app-status-text">{POT_KEYS_WARNING}</p>
              </div>

              <dl className="app-meta">
                <div className="app-meta-row">
                  <dt>Per-transaction cap</dt>
                  <dd className="mono">
                    {caps.status === "ready"
                      ? `${formatAmount(caps.caps.perTx, token)} (${caps.caps.perTx.toString()} ${baseUnitLabel(token)})`
                      : caps.status === "loading"
                        ? "Reading reference contract..."
                        : "Unavailable"}
                  </dd>
                </div>
                <div className="app-meta-row">
                  <dt>Period ceiling</dt>
                  <dd className="mono">
                    {caps.status === "ready"
                      ? `${formatAmount(caps.caps.perPeriod, token)} (${caps.caps.perPeriod.toString()} ${baseUnitLabel(token)})`
                      : caps.status === "loading"
                        ? "Reading reference contract..."
                        : "Unavailable"}
                  </dd>
                </div>
                <div className="app-meta-row">
                  <dt>Period length</dt>
                  <dd className="mono">
                    {caps.status === "ready" ? `${caps.caps.periodS.toString()} seconds` : "—"}
                  </dd>
                </div>
                <div className="app-meta-row">
                  <dt>Caps source</dt>
                  <dd className="mono">
                    {caps.status === "ready"
                      ? `read from testnet reference contract ${REFERENCE_CONTRACT_ID} (ledger ${caps.caps.ledger})`
                      : caps.status === "error"
                        ? `reference contract read failed: ${caps.error}`
                        : "reading..."}
                  </dd>
                </div>
                <div className="app-meta-row"><dt>Network</dt><dd className="mono">Stellar testnet</dd></div>
                <div className="app-meta-row"><dt>Contract WASM hash</dt><dd className="mono">{QUANTA_VAULT_WASM_HASH}</dd></div>
                <div className="app-meta-row"><dt>Reference contract</dt><dd className="mono">{REFERENCE_CONTRACT_ID}</dd></div>
              </dl>

              {caps.status === "error" && (
                <div className="app-actions" style={{ marginTop: 12 }}>
                  <button className="btn" type="button" onClick={() => void loadCaps()} disabled={busy}>
                    Retry caps read
                  </button>
                  <span className="muted">Creation needs the reference contract&apos;s caps.</span>
                </div>
              )}

              <div className="app-actions">
                <button
                  className="btn btn-primary"
                  onClick={() => void onCreate()}
                  disabled={busy || caps.status !== "ready"}
                  type="button"
                >
                  {busy ? "Creating pot..." : "Create pot"}
                </button>
                <span className="muted">
                  Generates all keys in this browser, funds with Friendbot and submits real testnet transactions.
                </span>
              </div>
            </section>

            <section className="app-card">
              <p className="app-kicker">Progress</p>
              <h2 style={{ margin: "8px 0 10px", fontFamily: "var(--font-display), Georgia, serif" }}>
                Live on testnet
              </h2>
              <dl className="app-meta">
                {STEPS.filter(({ step }) => step !== "trustline" || token === "USDC").map(({ step, label }) => {
                  const state = steps[step];
                  const status = state?.status ?? "idle";
                  return (
                    <div className="app-meta-row" key={step} data-testid={`step-${step}`}>
                      <dt>{label}</dt>
                      <dd className="mono">
                        {status === "idle" && "Waiting"}
                        {status === "running" && "Submitting..."}
                        {status === "failed" && `Failed: ${state?.error || "unknown error"}`}
                        {status === "done" && (
                          <>
                            Done{state?.detail ? ` · ${state.detail}` : ""}
                            {state?.hash && (
                              <>
                                {" · "}
                                <span>{state.hash}</span>
                                {" · "}
                                <a className="scene-link" href={state.explorer} target="_blank" rel="noopener noreferrer">
                                  Open explorer
                                </a>
                              </>
                            )}
                          </>
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>

              {error && (
                <div className="app-status app-error" aria-live="polite" style={{ marginTop: 14 }}>
                  <p className="app-status-label">Error</p>
                  <p className="app-status-text">{error}</p>
                </div>
              )}

              {result && (
                <div style={{ marginTop: 16 }}>
                  <p className="app-kicker">Result</p>
                  <dl className="app-meta">
                    <div className="app-meta-row"><dt>Contract ID</dt><dd className="mono">{result.contractId}</dd></div>
                    <div className="app-meta-row"><dt>Token</dt><dd className="mono">{result.token} · SAC {TOKEN_SAC[result.token]}</dd></div>
                    <div className="app-meta-row">
                      <dt>Contract (explorer)</dt>
                      <dd>
                        <a className="scene-link" href={explorerContract(result.contractId)} target="_blank" rel="noopener noreferrer">
                          Open contract
                        </a>
                      </dd>
                    </div>
                    <div className="app-meta-row">
                      <dt>Pot page</dt>
                      <dd><Link className="scene-link" href={`/app/pot/${result.contractId}`}>Open pot</Link></dd>
                    </div>
                    <div className="app-meta-row"><dt>Deploy tx hash</dt><dd className="mono">{result.deployHash}</dd></div>
                    <div className="app-meta-row"><dt>Initialize tx hash</dt><dd className="mono">{result.initializeHash}</dd></div>
                    <div className="app-meta-row"><dt>Add key slot tx hash</dt><dd className="mono">{result.addSlotHash}</dd></div>
                    <div className="app-meta-row">
                      <dt>Guardian ML-DSA-65 slot</dt>
                      <dd className="mono">slot {result.mlSlotId}, active, verified by read-back</dd>
                    </div>
                    <div className="app-meta-row"><dt>Parent (public address)</dt><dd className="mono">{result.parentPublicKey}</dd></div>
                    <div className="app-meta-row"><dt>Guardian (public address)</dt><dd className="mono">{result.guardianPublicKey}</dd></div>
                    <div className="app-meta-row"><dt>Ops (public address)</dt><dd className="mono">{result.opsEdPublicKey}</dd></div>
                  </dl>
                  <p className="muted" style={{ marginTop: 12 }}>
                    {keysStored
                      ? "Keys for this pot are saved in this browser. Open the pot to fund it or pay school fees."
                      : "Keys for this pot could not be saved in this browser."}
                  </p>
                  <p className="muted">
                    Public addresses are shown; secrets are never displayed. No secret is sent to any server.
                  </p>
                  <p className="muted">
                    The patched contract checks that the token_id matches the signed payload. The app still stores
                    the token on the pot record in this browser, so a pot record is local to one browser.
                  </p>
                </div>
              )}

              {!result && !error && (
                <p className="muted" style={{ marginTop: 14 }}>
                  No pot created yet. Press &quot;Create pot&quot; to create one on testnet.
                </p>
              )}
            </section>
          </div>

          <section className="app-card">
            <p className="app-kicker">This browser</p>
            <h2 style={{ margin: "8px 0 10px", fontFamily: "var(--font-display), Georgia, serif" }}>Where keys live</h2>
            <p className="muted" style={{ marginTop: 0 }}>{POT_KEYS_WARNING}</p>
            <p className="muted" style={{ marginTop: 0 }}>
              Each pot is stored under its own entry keyed by its contract ID. <Link className="scene-link" href="/app">My pots</Link> lists
              every pot saved in this browser.
            </p>
          </section>
        </div>
      </main>

      <footer className="footer demo-footer">
        <div className="container footer-inner demo-footer-inner">
          <div className="footer-brand">
            <p className="footer-name">QuantaVault</p>
            <p className="footer-tag">Post-quantum custody policies for a family&apos;s savings on Stellar.</p>
          </div>
          <div className="footer-meta">
            <p className="footer-banner demo-honesty">Testnet only. Not audited. No real funds held.</p>
            <p className="footer-note">Powered by QuantaVault. Running on the Quanta protocol.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
