"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import { createPot, type CreatePotResult, type CreateProgress, type CreateStep } from "../../../lib/createPot";
import { POT_KEYS_WARNING, appendActivity, hasPot, savePot } from "../../../lib/potStore";
import { readCaps, type PotCaps } from "../../../lib/readPot";
import { formatAmount, formatUnits, parseUnits, type TokenSymbol } from "../../../lib/amounts";
import { REFERENCE_CONTRACT_ID, USDC_SAC, XLM_SAC, explorerTx } from "../../../lib/stellar";
import { ShortIdWithCopy } from "../ui";
import Tick from "../../../components/Tick";
import { usePrefersReducedMotion } from "../../../components/usePrefersReducedMotion";

const TOKEN_SAC: Record<TokenSymbol, string> = { XLM: XLM_SAC, USDC: USDC_SAC };

const WIZARD_STEPS = ["Name and token", "Limits", "Create"] as const;

type CapsState =
  | { status: "loading" }
  | { status: "ready"; caps: PotCaps }
  | { status: "error"; error: string };

type StepState = CreateProgress & { status: CreateProgress["status"] | "idle" };

const EMPTY_STEPS: Record<CreateStep, StepState | undefined> = {
  fundParent: undefined,
  fundGuardian: undefined,
  trustline: undefined,
  deploy: undefined,
  initialize: undefined,
  addKeySlot: undefined,
  verify: undefined,
};

type ProgressLine = {
  key: string;
  label: string;
  /** Raw creation steps belonging to this line, in order. */
  steps: CreateStep[];
  /** Step whose hash/explorer link is shown when the line is Done. */
  linkStep: CreateStep;
};

const PROGRESS_LINES: ProgressLine[] = [
  { key: "creating", label: "Creating the pot", steps: ["fundParent", "fundGuardian", "trustline", "deploy"], linkStep: "deploy" },
  { key: "setup", label: "Setting up the vault", steps: ["initialize"], linkStep: "initialize" },
  { key: "second-key", label: "Adding the second key", steps: ["addKeySlot", "verify"], linkStep: "addKeySlot" },
];

export default function NewPotPage() {
  const [busy, setBusy] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [name, setName] = useState("");
  const [token, setToken] = useState<TokenSymbol>("XLM");
  const [perPayment, setPerPayment] = useState("");
  const [perMonth, setPerMonth] = useState("");
  const [limitError, setLimitError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreatePotResult | null>(null);
  const [keysStored, setKeysStored] = useState(false);
  const [caps, setCaps] = useState<CapsState>({ status: "loading" });
  const [steps, setSteps] = useState<Record<CreateStep, StepState | undefined>>(EMPTY_STEPS);
  const [attempted, setAttempted] = useState(false);
  const reducedMotion = usePrefersReducedMotion();

  const loadCaps = useCallback(async () => {
    setCaps({ status: "loading" });
    try {
      const read = await readCaps(REFERENCE_CONTRACT_ID);
      setCaps({ status: "ready", caps: read });
      setPerPayment((prev) => prev || formatUnits(read.perTx));
      setPerMonth((prev) => prev || formatUnits(read.perPeriod));
    } catch (e) {
      setCaps({ status: "error", error: e instanceof Error ? e.message : String(e) });
    }
  }, []);

  useEffect(() => {
    void loadCaps();
  }, [loadCaps]);

  const onProgress = (progress: CreateProgress) => {
    setSteps((prev) => ({ ...prev, [progress.step]: progress }));
  };

  const parsedLimits = (): { perTx: bigint; perPeriod: bigint } | null => {
    try {
      return { perTx: parseUnits(perPayment), perPeriod: parseUnits(perMonth) };
    } catch {
      return null;
    }
  };

  const validateLimits = (): boolean => {
    if (caps.status !== "ready") {
      setLimitError("We could not read the contract limits yet. Try again in a moment.");
      return false;
    }
    let limits: { perTx: bigint; perPeriod: bigint };
    try {
      limits = { perTx: parseUnits(perPayment), perPeriod: parseUnits(perMonth) };
    } catch (e) {
      setLimitError(e instanceof Error ? e.message : "Check the amounts and try again.");
      return false;
    }
    if (limits.perTx <= BigInt(0) || limits.perPeriod <= BigInt(0)) {
      setLimitError("Both limits need to be above zero.");
      return false;
    }
    if (limits.perTx > caps.caps.perTx) {
      setLimitError(`One payment can be at most ${formatAmount(caps.caps.perTx, token)}.`);
      return false;
    }
    if (limits.perPeriod > caps.caps.perPeriod) {
      setLimitError(`One month can be at most ${formatAmount(caps.caps.perPeriod, token)}.`);
      return false;
    }
    if (limits.perTx > limits.perPeriod) {
      setLimitError("The per-payment limit cannot be higher than the monthly limit.");
      return false;
    }
    setLimitError(null);
    return true;
  };

  const onCreate = async () => {
    if (!validateLimits()) {
      setWizardStep(2);
      return;
    }
    const limits = parsedLimits();
    if (!limits) return;
    setBusy(true);
    setAttempted(true);
    setError(null);
    setResult(null);
    setKeysStored(false);
    setSteps(EMPTY_STEPS);
    try {
      const created = await createPot({ token, limits, onProgress });
      setResult(created);
      const trimmedName = name.trim().slice(0, 60);
      savePot({
        version: 1,
        contractId: created.contractId,
        createdAt: created.createdAt,
        ...(trimmedName ? { name: trimmedName } : {}),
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
      // Register the pot in the shared index (labels only, no keys). Failures
      // here never block the pot: the browser record above is still saved.
      void fetch("/api/pots", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          potId: created.contractId,
          name: trimmedName || "Family pot",
          token: created.token,
          tokenSacId: TOKEN_SAC[created.token],
          createdAt: created.createdAt,
          ownerPublicKey: created.parentPublicKey,
        }),
      }).catch(() => {});
      appendActivity(created.contractId, {
        label: "Pot created",
        amountUnits: null,
        token: created.token,
        hash: created.deployHash,
        explorer: explorerTx(created.deployHash),
        at: created.createdAt,
      });
      const stored = hasPot(created.contractId);
      setKeysStored(stored);
      if (!stored) {
        setError(
          "The pot was created, but this browser refused to store its keys (storage may be blocked). The keys for this pot are not available after you leave this page.",
        );
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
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

  const lineStatus = (line: ProgressLine): { text: string; explorer?: string; hash?: string } => {
    const states = line.steps.map((step) => steps[step]);
    const failed = states.find((s) => s?.status === "failed");
    if (failed) return { text: `Failed${failed.error ? ` — ${failed.error}` : ""}` };
    const linkState = steps[line.linkStep];
    const last = states[states.length - 1];
    if (last?.status === "done" && linkState?.status === "done") {
      return { text: "Done", explorer: linkState.explorer, hash: linkState.hash };
    }
    if (states.some((s) => s?.status === "running") || (linkState?.status === "done")) {
      return { text: "Working…" };
    }
    return { text: "Waiting" };
  };

  const limits = parsedLimits();
  const capsReady = caps.status === "ready";

  return (
    <div className="demo-site app-site">
      <div className="testnet-banner" role="status">
        <div className="container testnet-banner-inner">
          <span className="testnet-banner-label">TESTNET ONLY</span>
          <span className="testnet-banner-text">Testnet only. Not audited. No real funds held.</span>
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
          <section className="app-card">
            <p className="app-kicker">Create a family pot</p>
            <h1 className="app-title">Create a pot</h1>
            <p className="app-lead">
              A savings pot with simple rules. You control it, and a second trusted adult is part of the setup.
            </p>

            <ol className="app-steps-nav" aria-label="Creation steps">
              {WIZARD_STEPS.map((label, i) => (
                <li key={label} aria-current={wizardStep === i + 1 ? "step" : undefined}>
                  Step {i + 1}: {label}
                </li>
              ))}
            </ol>

            {wizardStep === 1 && (
              <div>
                <h2 style={{ margin: "4px 0 0", fontFamily: "var(--font-display), Georgia, serif" }}>Name and token</h2>
                <div className="app-field">
                  <label htmlFor="pot-name">Pot name</label>
                  <input
                    id="pot-name"
                    type="text"
                    value={name}
                    placeholder="School fees"
                    disabled={busy}
                    maxLength={40}
                    onChange={(e) => {
                      setName(e.target.value);
                      setNameError(null);
                    }}
                  />
                  <p className="app-field-hint">A short name so you can recognise this pot.</p>
                  {nameError && (
                    <p className="app-status-text" role="alert">{nameError}</p>
                  )}
                </div>

                <div className="app-choice" role="radiogroup" aria-label="Pot token">
                  <label>
                    <input
                      type="radio"
                      name="pot-token"
                      value="XLM"
                      checked={token === "XLM"}
                      disabled={busy}
                      onChange={() => setToken("XLM")}
                    />
                    <span>
                      <span className="app-choice-name">XLM (default)</span>
                      <span className="app-choice-note">Stellar&apos;s own currency. Nothing extra to set up.</span>
                    </span>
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
                    <span>
                      <span className="app-choice-name">USDC</span>
                      <span className="app-choice-note">
                        A dollar-backed coin. We add the permission your account needs to hold it.
                      </span>
                    </span>
                  </label>
                </div>

                <div className="app-status" role="note">
                  <p className="app-status-label">Keys warning</p>
                  <p className="app-status-text">{POT_KEYS_WARNING}</p>
                </div>

                <div className="app-actions">
                  <button
                    className="btn btn-primary"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const trimmed = name.trim();
                      if (trimmed.length < 2 || trimmed.length > 40) {
                        setNameError("Give this pot a name between 2 and 40 characters.");
                        return;
                      }
                      setNameError(null);
                      setWizardStep(2);
                    }}
                  >
                    Continue
                  </button>
                </div>
              </div>
            )}

            {wizardStep === 2 && (
              <div>
                <h2 style={{ margin: "4px 0 0", fontFamily: "var(--font-display), Georgia, serif" }}>Limits</h2>
                {caps.status === "loading" && <p className="muted">Reading the contract limits…</p>}
                {caps.status === "error" && (
                  <>
                    <p className="app-status-text" role="alert">We could not read the contract limits: {caps.error}</p>
                    <div className="app-actions">
                      <button className="btn" type="button" onClick={() => void loadCaps()} disabled={busy}>
                        Try again
                      </button>
                    </div>
                  </>
                )}
                {capsReady && (
                  <>
                    <div className="app-field">
                      <label htmlFor="per-payment-limit">Most for one payment ({token})</label>
                      <input
                        id="per-payment-limit"
                        type="text"
                        inputMode="decimal"
                        value={perPayment}
                        disabled={busy}
                        onChange={(e) => setPerPayment(e.target.value)}
                      />
                      <p className="app-field-hint">
                        {limits ? `Up to ${formatAmount(limits.perTx, token)} per payment. ` : ""}
                        The contract allows up to {formatAmount(caps.caps.perTx, token)}.
                      </p>
                    </div>
                    <div className="app-field">
                      <label htmlFor="monthly-limit">Most in 24 hours ({token})</label>
                      <input
                        id="monthly-limit"
                        type="text"
                        inputMode="decimal"
                        value={perMonth}
                        disabled={busy}
                        onChange={(e) => setPerMonth(e.target.value)}
                      />
                      <p className="app-field-hint">
                        {limits ? `Up to ${formatAmount(limits.perPeriod, token)} per 24 hours. ` : ""}
                        The contract allows up to {formatAmount(caps.caps.perPeriod, token)} per 24 hours.
                      </p>
                    </div>
                  </>
                )}
                {limitError && (
                  <div className="app-status app-error" role="alert" aria-live="polite">
                    <p className="app-status-label">Check the limits</p>
                    <p className="app-status-text">{limitError}</p>
                  </div>
                )}
                <div className="app-actions">
                  <button className="btn" type="button" disabled={busy} onClick={() => setWizardStep(1)}>
                    Back
                  </button>
                  <button
                    className="btn btn-primary"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (validateLimits()) setWizardStep(3);
                    }}
                  >
                    Continue
                  </button>
                </div>
              </div>
            )}

            {wizardStep === 3 && (
              <div>
                <h2 style={{ margin: "4px 0 0", fontFamily: "var(--font-display), Georgia, serif" }}>Create</h2>
                <p className="app-status-text" style={{ marginTop: 10 }}>
                  {name.trim() ? `“${name.trim().slice(0, 60)}”` : "Your pot"} holds {token}
                  {limits ? `, up to ${formatAmount(limits.perTx, token)} per payment and ${formatAmount(limits.perPeriod, token)} per 24 hours` : ""}.
                </p>
                <div className="app-actions">
                  <button className="btn" type="button" disabled={busy} onClick={() => setWizardStep(2)}>
                    Back
                  </button>
                  <button
                    className="btn btn-primary"
                    type="button"
                    onClick={() => void onCreate()}
                    disabled={busy || !capsReady}
                  >
                    {busy ? "Creating your pot…" : "Create pot"}
                  </button>
                </div>
                <p className="muted">This creates real transactions on the test network, entirely from this browser.</p>

                {(attempted || busy) && (
                  <MotionConfig reducedMotion="user">
                    <div style={{ marginTop: 14 }}>
                      <ul className="app-progress-lines" aria-label="Creation progress" style={{ marginTop: 0 }}>
                        {PROGRESS_LINES.map((line) => {
                          const status = lineStatus(line);
                          const failed = status.text.startsWith("Failed");
                          return (
                            <motion.li
                              className="app-progress-line"
                              key={line.key}
                              data-testid={`progress-${line.key}`}
                              animate={failed && !reducedMotion ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }}
                              transition={{ duration: 0.4 }}
                            >
                              <strong>{line.label}</strong>
                              {status.text === "Done" && <Tick />}
                              <span>{status.text}</span>
                              {status.text === "Done" && status.explorer && (
                                <a className="scene-link" href={status.explorer} target="_blank" rel="noopener noreferrer">
                                  View on explorer
                                </a>
                              )}
                              {line.key === "creating" && steps.trustline?.status === "done" && steps.trustline.explorer && (
                                <span>
                                  USDC permission added{" "}
                                  <a className="scene-link" href={steps.trustline.explorer} target="_blank" rel="noopener noreferrer">
                                    View on explorer
                                  </a>
                                </span>
                              )}
                            </motion.li>
                          );
                        })}
                      </ul>
                    </div>
                  </MotionConfig>
                )}

                {error && (
                  <div className="app-status app-error" aria-live="polite">
                    <p className="app-status-label">Something went wrong</p>
                    <p className="app-status-text">{error}</p>
                  </div>
                )}

                {result && (
                  <div style={{ marginTop: 16 }}>
                    <p className="app-kicker">Ready</p>
                    <h3 style={{ margin: "6px 0", fontFamily: "var(--font-display), Georgia, serif" }}>
                      {name.trim() ? name.trim().slice(0, 60) : "Your pot"} is ready
                    </h3>
                    <p className="app-status-text">
                      Token: {result.token}. Pot ID: <ShortIdWithCopy id={result.contractId} />
                    </p>
                    <p className="muted">
                      {keysStored
                        ? "Keys for this pot are saved in this browser. Open the pot to add money or pay school fees."
                        : "Keys for this pot could not be saved in this browser."}
                    </p>
                    <p className="muted">
                      The patched contract checks that the token_id matches the signed payload. The app still stores
                      the token on the pot record in this browser, so a pot record is local to one browser.
                    </p>
                    <div className="app-actions">
                      <Link className="btn btn-primary" href={`/app/pot/${result.contractId}`}>Open pot</Link>
                      <a className="btn" href={`https://stellar.expert/explorer/testnet/contract/${result.contractId}`} target="_blank" rel="noopener noreferrer">
                        View contract on explorer
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}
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
