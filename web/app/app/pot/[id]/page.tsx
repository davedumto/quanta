"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { readKeySlots, readPotState, type KeySlot, type PotState } from "../../../../lib/readPot";
import { clearPot, loadPot, type StoredPot } from "../../../../lib/potStore";
import {
  FUND_AMOUNT_UNITS,
  SCHOOL_FEES_UNITS,
  fundPot,
  paySchoolFees,
  type ActionResult,
} from "../../../../lib/potActions";
import { baseUnitLabel, formatAmount, type TokenSymbol } from "../../../../lib/amounts";

function ActionResultView({
  title,
  result,
  token,
  balanceLabel = "Balance",
}: {
  title: string;
  result: ActionResult;
  token: TokenSymbol | null;
  balanceLabel?: string;
}) {
  const tone = result.status === "SUCCESS" ? "app-success" : result.status === "FAILED" ? "app-error" : "";
  return (
    <div className={`app-status ${tone}`} aria-live="polite" style={{ marginTop: 12 }}>
      <p className="app-status-label" style={{ textTransform: "none" }}>
        {result.submitted ? "Live on testnet." : "Simulation stopped — not submitted."}
      </p>
      <p className="app-status-text">
        {title}: <strong>{result.status}</strong>
        {result.error ? ` — ${result.error}` : ""}
      </p>
      {result.prep && (
        <dl className="app-meta" style={{ marginTop: 10 }}>
          <div className="app-meta-row">
            <dt>{result.prep.label}</dt>
            <dd className="mono">
              {result.prep.hash} ·{" "}
              <a className="scene-link" href={result.prep.explorer} target="_blank" rel="noopener noreferrer">
                Open transaction
              </a>
            </dd>
          </div>
        </dl>
      )}
      {result.status === "SUCCESS" && result.hash && (
        <dl className="app-meta" style={{ marginTop: 10 }}>
          <div className="app-meta-row"><dt>Transaction hash</dt><dd className="mono">{result.hash}</dd></div>
          <div className="app-meta-row">
            <dt>Explorer</dt>
            <dd>
              <a className="scene-link" href={result.explorer} target="_blank" rel="noopener noreferrer">
                Open transaction
              </a>
            </dd>
          </div>
          {result.balance !== undefined && (
            <div className="app-meta-row">
              <dt>{balanceLabel}</dt>
              <dd className="mono">
                {formatAmount(result.balance, token)} ({result.balance.toString()} {baseUnitLabel(token)})
              </dd>
            </div>
          )}
          {result.accumulator !== undefined && (
            <div className="app-meta-row">
              <dt>Pot used this period</dt>
              <dd className="mono">
                {formatAmount(result.accumulator, token)} ({result.accumulator.toString()} {baseUnitLabel(token)})
              </dd>
            </div>
          )}
          {result.schoolPublicKey && (
            <div className="app-meta-row"><dt>School account (public)</dt><dd className="mono">{result.schoolPublicKey}</dd></div>
          )}
        </dl>
      )}
    </div>
  );
}

function PotPageInner() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : Array.isArray(params?.id) ? params.id[0] : "";
  const [state, setState] = useState<PotState | null>(null);
  const [keySlots, setKeySlots] = useState<KeySlot[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pot, setPot] = useState<StoredPot | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearMessage, setClearMessage] = useState<string | null>(null);
  const [fundBusy, setFundBusy] = useState(false);
  const [payBusy, setPayBusy] = useState(false);
  const [fundResult, setFundResult] = useState<ActionResult | null>(null);
  const [payResult, setPayResult] = useState<ActionResult | null>(null);

  useEffect(() => {
    setPot(loadPot(id));
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    if (!id) return;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const read = await readPotState(id);
        if (!cancelled) setState(read);
        try {
          const slots = await readKeySlots(id);
          if (!cancelled) setKeySlots(slots);
        } catch {
          if (!cancelled) setKeySlots([]);
        }
      } catch (e: any) {
        if (!cancelled) setError(e?.message || String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  const token: TokenSymbol | null = pot?.token ?? null;

  const refreshState = async () => {
    try {
      const read = await readPotState(id);
      setState(read);
    } catch {
      // Keep the last good read; the action receipt still reports what happened.
    }
  };

  const onFund = async () => {
    if (!pot || pot.contractId !== id) return;
    setFundBusy(true);
    setFundResult(null);
    const result = await fundPot({
      contractId: id,
      parentSecret: pot.parentSecret,
      token: pot.token,
      tokenSacId: pot.tokenSacId,
    });
    setFundResult(result);
    if (result.status === "SUCCESS") await refreshState();
    setFundBusy(false);
  };

  const onPaySchoolFees = async () => {
    if (!pot || pot.contractId !== id) return;
    setPayBusy(true);
    setPayResult(null);
    const result = await paySchoolFees({
      contractId: id,
      parentSecret: pot.parentSecret,
      opsEdSecret: pot.opsEdSecret,
      guardianMlDsaSecretHex: pot.guardianMlDsaSecretHex,
      mlSlotId: pot.mlSlotId,
      token: pot.token,
      tokenSacId: pot.tokenSacId,
    });
    setPayResult(result);
    if (result.status === "SUCCESS") {
      // Show the value read from testnet right away, then reconcile with a full
      // re-read of the pot (which may take a few RPC round trips).
      if (result.accumulator !== undefined) {
        const accumulator = result.accumulator;
        setState((prev) => (prev ? { ...prev, accumulator } : prev));
      }
      await refreshState();
    }
    setPayBusy(false);
  };

  const onClearKeys = () => {
    const removed = clearPot(id);
    setPot(null);
    setConfirmClear(false);
    setFundResult(null);
    setPayResult(null);
    setClearMessage(
      removed ? "Keys for this pot were removed from this browser." : "No keys for this pot were stored in this browser.",
    );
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
          <section className="app-card">
            <p className="app-kicker">Family pot status</p>
            <h1 className="app-title">Pot details</h1>
            <p className="app-lead">Live read of this pot from Stellar testnet. No secrets shown.</p>

            <dl className="app-meta">
              <div className="app-meta-row"><dt>Contract ID</dt><dd className="mono">{id || "(missing)"}</dd></div>
              <div className="app-meta-row">
                <dt>Token</dt>
                <dd className="mono">
                  {pot ? `${pot.token} · SAC ${pot.tokenSacId}` : "not recorded in this browser (no keys stored here)"}
                </dd>
              </div>
              <div className="app-meta-row">
                <dt>Contract (explorer)</dt>
                <dd>
                  {id ? (
                    <a className="scene-link" href={`https://stellar.expert/explorer/testnet/contract/${id}`} target="_blank" rel="noopener noreferrer">
                      Open contract
                    </a>
                  ) : "—"}
                </dd>
              </div>
            </dl>

            {loading && <p className="muted" style={{ marginTop: 14 }}>Reading pot from testnet...</p>}
            {error && (
              <div className="app-status app-error" aria-live="polite" style={{ marginTop: 14 }}>
                <p className="app-status-label">Read error</p>
                <p className="app-status-text">Error: {error}</p>
              </div>
            )}

            {state && !error && (
              <dl className="app-meta" style={{ marginTop: 14 }}>
                <div className="app-meta-row">
                  <dt>Per-transaction cap</dt>
                  <dd className="mono">
                    {formatAmount(state.perTxCap, token)} ({state.perTxCap.toString()} {baseUnitLabel(token)})
                  </dd>
                </div>
                <div className="app-meta-row">
                  <dt>Period ceiling</dt>
                  <dd className="mono">
                    {formatAmount(state.perPeriodCap, token)} ({state.perPeriodCap.toString()} {baseUnitLabel(token)})
                  </dd>
                </div>
                <div className="app-meta-row">
                  <dt>Amount used (this period)</dt>
                  <dd className="mono">
                    {formatAmount(state.accumulator, token)} ({state.accumulator.toString()} {baseUnitLabel(token)})
                  </dd>
                </div>
                <div className="app-meta-row">
                  <dt>Period length</dt>
                  <dd className="mono">{state.periodS.toString()} seconds ({(Number(state.periodS) / 3600).toString()} hours)</dd>
                </div>
                <div className="app-meta-row"><dt>Parent (owner)</dt><dd className="mono">{state.owner}</dd></div>
                <div className="app-meta-row"><dt>Guardian (second trusted adult)</dt><dd className="mono">{state.guardian}</dd></div>
                <div className="app-meta-row">
                  <dt>Read source</dt>
                  <dd className="mono">
                    read from testnet, ledger {state.ledger}
                    {state.closeTime ? ` (closeTime ${state.closeTime})` : ""}
                  </dd>
                </div>
                {keySlots.length > 0 && (
                  <div className="app-meta-row">
                    <dt>Key slots (read back)</dt>
                    <dd className="mono">
                      {keySlots.map((slot) => `${slot.id}: ${slot.scheme} · ${slot.purpose} · active=${slot.active}`).join(" | ")}
                    </dd>
                  </div>
                )}
              </dl>
            )}
          </section>

          <section className="app-card">
            <p className="app-kicker">Actions</p>
            <h2 style={{ margin: "8px 0 10px", fontFamily: "var(--font-display), Georgia, serif" }}>Fund and pay</h2>
            {!pot || pot.contractId !== id ? (
              <>
                <p className="muted" style={{ marginTop: 0 }}>
                  Keys for this pot are not in this browser. Open this pot from the browser where you created it.
                </p>
                {clearMessage && <p className="muted">{clearMessage}</p>}
                <div className="app-actions">
                  <Link className="btn" href="/app">Back to my pots</Link>
                  <Link className="btn btn-primary" href="/app/new">Create a pot</Link>
                </div>
              </>
            ) : (
              <>
                <p className="muted" style={{ marginTop: 0 }}>
                  Keys for this pot are in this browser. They stay here and are never sent to a server.
                </p>
                <dl className="app-meta">
                  <div className="app-meta-row"><dt>Token</dt><dd className="mono">{pot.token} · SAC {pot.tokenSacId}</dd></div>
                  <div className="app-meta-row"><dt>Parent (public)</dt><dd className="mono">{pot.parentPublicKey}</dd></div>
                  <div className="app-meta-row"><dt>Guardian Ed25519 (public)</dt><dd className="mono">{pot.guardianPublicKey}</dd></div>
                  <div className="app-meta-row"><dt>Ops Ed25519 (public)</dt><dd className="mono">{pot.opsEdPublicKey}</dd></div>
                  <div className="app-meta-row"><dt>Guardian ML-DSA-65 slot</dt><dd className="mono">slot {pot.mlSlotId}</dd></div>
                </dl>

                <div className="app-actions">
                  <button className="btn btn-primary" type="button" onClick={onFund} disabled={fundBusy || payBusy}>
                    {fundBusy ? "Funding pot..." : `Fund pot (${formatAmount(FUND_AMOUNT_UNITS, pot.token)})`}
                  </button>
                  <button className="btn" type="button" onClick={onPaySchoolFees} disabled={fundBusy || payBusy}>
                    {payBusy ? "Paying school fees..." : `Pay school fees (${formatAmount(SCHOOL_FEES_UNITS, pot.token)})`}
                  </button>
                  <button className="btn" type="button" onClick={() => setConfirmClear(true)} disabled={fundBusy || payBusy || confirmClear}>
                    Clear keys for this pot
                  </button>
                </div>

                {confirmClear && (
                  <div className="app-status app-error" role="alert" style={{ marginTop: 12 }}>
                    <p className="app-status-label">Confirm</p>
                    <p className="app-status-text">
                      Remove the keys for this pot from this browser? This cannot be undone.
                    </p>
                    <div className="app-actions">
                      <button className="btn btn-primary" type="button" onClick={onClearKeys}>
                        Yes, clear keys
                      </button>
                      <button className="btn" type="button" onClick={() => setConfirmClear(false)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {clearMessage && <p className="muted">{clearMessage}</p>}

                {fundResult && <ActionResultView title="Fund pot" result={fundResult} token={pot.token} balanceLabel="Vault balance" />}
                {payResult && <ActionResultView title="Pay school fees" result={payResult} token={pot.token} balanceLabel="School balance" />}
              </>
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

export default function PotPage() {
  return (
    <Suspense fallback={<div className="demo-site app-site"><main className="app-main"><div className="container"><p className="muted">Loading pot…</p></div></main></div>}>
      <PotPageInner />
    </Suspense>
  );
}
