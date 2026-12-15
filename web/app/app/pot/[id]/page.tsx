"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { MotionConfig, AnimatePresence, animate, motion, useMotionValue, useTransform } from "motion/react";
import { readKeySlots, readPotState, readTokenBalance, type KeySlot, type PotState } from "../../../../lib/readPot";
import {
  appendActivity,
  clearPot,
  loadActivity,
  loadPot,
  type PotActivity,
  type StoredPot,
} from "../../../../lib/potStore";
import {
  FUND_AMOUNT_UNITS,
  SCHOOL_FEES_UNITS,
  fundPot,
  paySchoolFees,
  type ActionResult,
} from "../../../../lib/potActions";
import { formatAmount, formatUnits, parseUnits, type TokenSymbol } from "../../../../lib/amounts";
import { CopyButton, ShortIdWithCopy, formatFriendlyDate, shortId } from "../../ui";
import { fillFraction } from "../../../../components/fill";
import { pollBalanceValue } from "../../../../lib/balanceRetry";
import Tick from "../../../../components/Tick";
import { usePrefersReducedMotion } from "../../../../components/usePrefersReducedMotion";

// The 3D viewer (three.js) loads only on this page.
const PotScene = dynamic(() => import("../../../../components/PotScene"), { ssr: false });

function AnimatedBalance({ units, token, reduced }: { units: bigint | null; token: TokenSymbol | null; reduced: boolean }) {
  const motionValue = useMotionValue(0);
  const text = useTransform(motionValue, (v) => formatAmount(BigInt(Math.round(v)), token));
  useEffect(() => {
    if (units === null) return;
    const target = Number(units);
    if (reduced) {
      motionValue.set(target);
      return;
    }
    const controls = animate(motionValue, target, { duration: 0.6, ease: "easeOut" });
    return () => controls.stop();
  }, [units, reduced, motionValue]);
  if (units === null) return <p className="app-pot-balance" style={{ fontSize: 40 }}>{token ? "…" : "Not available here"}</p>;
  return (
    <motion.p className="app-pot-balance" style={{ fontSize: 40 }} aria-label={formatAmount(units, token)}>
      {text}
    </motion.p>
  );
}

function ResultNote({ title, result }: { title: string; result: ActionResult }) {
  const tone = result.status === "SUCCESS" ? "app-success" : result.status === "FAILED" ? "app-error" : "";
  return (
    <div className={`app-status ${tone}`} aria-live="polite">
      <p className="app-status-text" style={{ margin: 0 }}>
        {result.status === "SUCCESS"
          ? `${title} — done. `
          : result.submitted
            ? `${title} — something went wrong. `
            : `${title} — stopped before sending. `}
        {result.error || ""}
      </p>
      {result.prep && (
        <p className="app-status-text" style={{ marginTop: 6 }}>
          Before that: {result.prep.label}{" "}
          <a className="scene-link" href={result.prep.explorer} target="_blank" rel="noopener noreferrer">
            View on explorer
          </a>
        </p>
      )}
      {result.status === "SUCCESS" && result.hash && (
        <div className="app-status-text" style={{ marginTop: 6 }}>
          <Tick />{" "}
          <a className="scene-link" href={result.explorer} target="_blank" rel="noopener noreferrer">
            View transaction on explorer
          </a>
        </div>
      )}
    </div>
  );
}

type PanelKind = "fund" | "pay" | null;

function PotPageInner() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : Array.isArray(params?.id) ? params.id[0] : "";
  const [state, setState] = useState<PotState | null>(null);
  const [keySlots, setKeySlots] = useState<KeySlot[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pot, setPot] = useState<StoredPot | null>(null);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [balanceUpdating, setBalanceUpdating] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  const [activity, setActivity] = useState<PotActivity[]>([]);
  const [panel, setPanel] = useState<PanelKind>(null);
  const [amountText, setAmountText] = useState("");
  const [panelError, setPanelError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearMessage, setClearMessage] = useState<string | null>(null);
  const [fundBusy, setFundBusy] = useState(false);
  const [payBusy, setPayBusy] = useState(false);
  const [fundResult, setFundResult] = useState<ActionResult | null>(null);
  const [payResult, setPayResult] = useState<ActionResult | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);

  useEffect(() => {
    setPot(loadPot(id));
    setActivity(loadActivity(id));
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
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const refreshBalance = async (record: StoredPot | null) => {
    if (!record) return;
    try {
      setBalance(await readTokenBalance(record.contractId, record.tokenSacId));
    } catch {
      // Keep the last known balance; the action result still reports its own read.
    }
  };

  // After a confirmed payment, re-read until the balance matches the value
  // expected from that transaction, so a stale figure is never final.
  const refreshBalanceWithRetry = async (record: StoredPot, expected: bigint | null) => {
    setBalanceUpdating(true);
    try {
      const value = await pollBalanceValue(
        () => readTokenBalance(record.contractId, record.tokenSacId),
        expected,
        { attempts: 3, delayMs: 1500, onRead: (v) => setBalance(v) },
      );
      setBalance(value);
    } catch {
      // Keep the last known balance.
    } finally {
      setBalanceUpdating(false);
    }
  };

  useEffect(() => {
    if (pot) void refreshBalance(pot);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pot?.contractId]);

  const token: TokenSymbol | null = pot?.token ?? null;
  const busy = fundBusy || payBusy;

  const refreshState = async () => {
    try {
      setState(await readPotState(id));
    } catch {
      // Keep the last good read.
    }
  };

  const openPanel = (kind: Exclude<PanelKind, null>) => {
    setPanel(kind);
    setPanelError(null);
    setAmountText(formatUnits(kind === "fund" ? FUND_AMOUNT_UNITS : SCHOOL_FEES_UNITS));
  };

  const parsePanelAmount = (): bigint | null => {
    try {
      const value = parseUnits(amountText);
      if (value <= BigInt(0)) {
        setPanelError("Enter an amount above zero.");
        return null;
      }
      setPanelError(null);
      return value;
    } catch (e) {
      setPanelError(e instanceof Error ? e.message : "Check the amount and try again.");
      return null;
    }
  };

  const recordActivity = (label: string, amount: bigint, result: ActionResult) => {
    if (result.status !== "SUCCESS" || !result.hash || !result.explorer || !pot) return;
    const next = appendActivity(id, {
      label,
      amountUnits: amount.toString(),
      token: pot.token,
      hash: result.hash,
      explorer: result.explorer,
      at: new Date().toISOString(),
    });
    setActivity(next);
  };

  const onFund = async () => {
    if (!pot || pot.contractId !== id) return;
    const amount = parsePanelAmount();
    if (amount === null) return;
    setFundBusy(true);
    setFundResult(null);
    const result = await fundPot({
      contractId: id,
      parentSecret: pot.parentSecret,
      token: pot.token,
      tokenSacId: pot.tokenSacId,
      amountUnits: amount,
    });
    setFundResult(result);
    if (result.status === "SUCCESS") {
      recordActivity("Added money", amount, result);
      if (result.balance !== undefined) setBalance(result.balance);
      setPanel(null);
      await refreshState();
      const before = balance;
      await refreshBalanceWithRetry(pot, result.balance ?? (before !== null ? before + amount : null));
    }
    setFundBusy(false);
  };

  const onPaySchoolFees = async () => {
    if (!pot || pot.contractId !== id) return;
    const amount = parsePanelAmount();
    if (amount === null) return;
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
      amountUnits: amount,
    });
    setPayResult(result);
    if (result.status === "SUCCESS") {
      recordActivity("Paid school fees", amount, result);
      if (result.accumulator !== undefined) {
        const accumulator = result.accumulator;
        setState((prev) => (prev ? { ...prev, accumulator } : prev));
      }
      setPanel(null);
      await refreshState();
      const before = balance;
      await refreshBalanceWithRetry(pot, before !== null ? before - amount : null);
    }
    setPayBusy(false);
  };

  const onClearKeys = () => {
    const removed = clearPot(id);
    setPot(null);
    setActivity([]);
    setPanel(null);
    setConfirmClear(false);
    setFundResult(null);
    setPayResult(null);
    setClearMessage(
      removed ? "Keys for this pot were removed from this browser." : "No keys for this pot were stored in this browser.",
    );
  };

  const onInvite = async () => {
    const link = `${window.location.origin}/app/pot/${id}`;
    try {
      await navigator.clipboard.writeText(link);
      setInviteCopied(true);
    } catch {
      setInviteCopied(false);
    }
  };

  const inviteLink = id
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/app/pot/${id}`
    : "#";
  const spent = state?.accumulator ?? BigInt(0);
  const monthlyCap = state?.perPeriodCap ?? BigInt(0);
  const meterPercent = monthlyCap > BigInt(0) ? Math.min(100, Number((spent * BigInt(10000)) / monthlyCap) / 100) : 0;
  const secondKeySlot = keySlots.find((slot) => slot.scheme === "MlDsa65");
  const hasKeys = !!pot && pot.contractId === id;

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
        <MotionConfig reducedMotion="user">
        <div className="container app-stack">
          <section className="app-card">
            <p className="app-kicker">{token ? `${token} pot` : "Family pot"}</p>
            <h1 className="app-title">{pot?.name ?? "Family pot"}</h1>
            <p className="app-lead">
              Pot ID: <ShortIdWithCopy id={id || "(missing)"} />{" "}
              {id && (
                <a className="scene-link" href={`https://stellar.expert/explorer/testnet/contract/${id}`} target="_blank" rel="noopener noreferrer">
                  View on explorer
                </a>
              )}
            </p>

            <div style={{ marginTop: 16 }}>
              <PotScene
                name={pot?.name ?? "Family pot"}
                balanceLabel={balance !== null ? formatAmount(balance, token) : "Updating balance…"}
                fillFraction={fillFraction(balance, state?.perPeriodCap ?? null)}
              />
            </div>

            {loading && <p className="muted" style={{ marginTop: 14 }}>Reading this pot…</p>}
            {error && (
              <div className="app-status app-error" aria-live="polite" style={{ marginTop: 14 }}>
                <p className="app-status-label">Could not read this pot</p>
                <p className="app-status-text">{error}</p>
              </div>
            )}

            {state && !error && (
              <>
                <p className="app-kicker" style={{ marginTop: 18 }}>Balance</p>
                <AnimatedBalance units={balance} token={token} reduced={reducedMotion} />
                {balanceUpdating && <p className="muted" style={{ marginTop: 2 }}>Updating balance…</p>}

                <p className="app-status-text" style={{ marginTop: 16 }}>
                  <strong>Monthly limit:</strong> {formatAmount(spent, token)} of {formatAmount(monthlyCap, token)} used this month
                </p>
                <div
                  className="app-meter"
                  role="progressbar"
                  aria-label="Monthly limit used"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(meterPercent)}
                >
                  <motion.div
                    className="app-meter-fill"
                    initial={reducedMotion ? false : { width: "0%" }}
                    animate={{ width: `${meterPercent}%` }}
                    transition={{ duration: 0.8, ease: "easeOut" }}
                  />
                </div>
                <p className="muted" style={{ marginTop: 6 }}>
                  One payment can be up to {formatAmount(state.perTxCap, token)}.
                </p>
              </>
            )}
          </section>

          <section className="app-card">
            <p className="app-kicker">Actions</p>
            <h2 style={{ margin: "8px 0 10px", fontFamily: "var(--font-display), Georgia, serif" }}>Add money or pay</h2>
            {!hasKeys ? (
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
                <div className="app-actions" style={{ marginTop: 0 }}>
                  <button className="btn btn-primary" type="button" disabled={busy} onClick={() => openPanel("fund")}>
                    Add money
                  </button>
                  <button className="btn" type="button" disabled={busy} onClick={() => openPanel("pay")}>
                    Pay school fees
                  </button>
                </div>

                <AnimatePresence>
                {panel && (
                  <motion.div
                    className="app-panel"
                    role="group"
                    aria-label={panel === "fund" ? "Add money" : "Pay school fees"}
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                  >
                    <h3 style={{ margin: 0, fontFamily: "var(--font-display), Georgia, serif" }}>
                      {panel === "fund" ? "Add money" : "Pay school fees"}
                    </h3>
                    <div className="app-field" style={{ marginTop: 6 }}>
                      <label htmlFor="action-amount">Amount ({token})</label>
                      <input
                        id="action-amount"
                        type="text"
                        inputMode="decimal"
                        value={amountText}
                        disabled={busy}
                        onChange={(e) => setAmountText(e.target.value)}
                      />
                      <p className="app-field-hint">Network fee: a small amount, paid in XLM by your account, on top of this.</p>
                    </div>
                    {panelError && (
                      <p className="app-status-text" role="alert" style={{ color: "inherit" }}>{panelError}</p>
                    )}
                    <div className="app-actions">
                      <button
                        className="btn btn-primary"
                        type="button"
                        disabled={busy}
                        onClick={() => void (panel === "fund" ? onFund() : onPaySchoolFees())}
                      >
                        {panel === "fund" ? (fundBusy ? "Adding money…" : "Confirm and send") : payBusy ? "Paying…" : "Confirm and send"}
                      </button>
                      <button className="btn" type="button" disabled={busy} onClick={() => setPanel(null)}>
                        Cancel
                      </button>
                    </div>
                  </motion.div>
                )}
                </AnimatePresence>

                {fundResult && <ResultNote title="Added money" result={fundResult} />}
                {payResult && <ResultNote title="Paid school fees" result={payResult} />}
              </>
            )}
          </section>

          <section className="app-card">
            <p className="app-kicker">History</p>
            <h2 style={{ margin: "8px 0 10px", fontFamily: "var(--font-display), Georgia, serif" }}>Recent activity</h2>
            {activity.length === 0 ? (
              <p className="muted" style={{ marginTop: 0 }}>No activity recorded in this browser yet.</p>
            ) : (
              <ul className="app-activity">
                {activity.map((entry) => (
                  <li key={entry.id}>
                    <strong>{entry.label}</strong>
                    {entry.amountUnits !== null && <span>{formatAmount(BigInt(entry.amountUnits), entry.token)}</span>}
                    <span className="muted">{formatFriendlyDate(entry.at)}</span>
                    <a className="scene-link" href={entry.explorer} target="_blank" rel="noopener noreferrer">
                      View transaction
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="app-card">
            <p className="app-kicker">People</p>
            <h2 style={{ margin: "8px 0 10px", fontFamily: "var(--font-display), Georgia, serif" }}>Members</h2>
            <dl className="app-meta">
              <div className="app-meta-row">
                <dt>Owner</dt>
                <dd>
                  You{" "}
                  <span className="mono" title={state?.owner ?? pot?.parentPublicKey}>
                    ({shortId(state?.owner ?? pot?.parentPublicKey ?? "")})
                  </span>
                </dd>
              </div>
              <div className="app-meta-row">
                <dt>Guardian</dt>
                <dd>
                  Second trusted adult{" "}
                  <span className="mono" title={state?.guardian ?? pot?.guardianPublicKey}>
                    ({shortId(state?.guardian ?? pot?.guardianPublicKey ?? "")})
                  </span>
                </dd>
              </div>
            </dl>
            <div className="app-actions">
              <button className="btn" type="button" onClick={() => void onInvite()}>
                Invite someone
              </button>
              <CopyButton text={inviteLink} label="Copy invite link" />
            </div>
            <p className="muted" style={{ marginTop: 8 }}>
              {inviteCopied
                ? "Invite link copied. It opens this pot in a browser."
                : "The invite link opens this pot. Keys stay in the browser that created the pot."}
            </p>
          </section>

          {state && (
            <details className="app-tech">
              <summary>Technical details</summary>
              <dl className="app-meta">
                <div className="app-meta-row"><dt>Pot ID</dt><dd className="mono">{id}</dd></div>
                {pot && <div className="app-meta-row"><dt>Token contract</dt><dd className="mono">{pot.tokenSacId}</dd></div>}
                <div className="app-meta-row">
                  <dt>Per-payment limit</dt>
                  <dd className="mono">{formatAmount(state.perTxCap, token)} ({state.perTxCap.toString()} base units)</dd>
                </div>
                <div className="app-meta-row">
                  <dt>Monthly limit</dt>
                  <dd className="mono">{formatAmount(state.perPeriodCap, token)} ({state.perPeriodCap.toString()} base units)</dd>
                </div>
                <div className="app-meta-row">
                  <dt>Used this month</dt>
                  <dd className="mono">{formatAmount(state.accumulator, token)} ({state.accumulator.toString()} base units)</dd>
                </div>
                <div className="app-meta-row">
                  <dt>Limit period</dt>
                  <dd className="mono">{state.periodS.toString()} seconds ({(Number(state.periodS) / 3600).toString()} hours)</dd>
                </div>
                <div className="app-meta-row"><dt>Owner address</dt><dd className="mono">{state.owner}</dd></div>
                <div className="app-meta-row"><dt>Guardian address</dt><dd className="mono">{state.guardian}</dd></div>
                {secondKeySlot && (
                  <div className="app-meta-row">
                    <dt>Second key</dt>
                    <dd className="mono">slot {secondKeySlot.id}, post-quantum key, active={String(secondKeySlot.active)}</dd>
                  </div>
                )}
                <div className="app-meta-row">
                  <dt>Read from</dt>
                  <dd className="mono">Stellar testnet, ledger {state.ledger}{state.closeTime ? ` (close time ${state.closeTime})` : ""}</dd>
                </div>
              </dl>

              {hasKeys && (
                <div style={{ marginTop: 14 }}>
                  {!confirmClear ? (
                    <button className="btn" type="button" disabled={busy} onClick={() => setConfirmClear(true)}>
                      Remove keys from this browser
                    </button>
                  ) : (
                    <div className="app-status app-error" role="alert">
                      <p className="app-status-text" style={{ marginTop: 0 }}>
                        Remove the keys for this pot from this browser? This cannot be undone.
                      </p>
                      <div className="app-actions">
                        <button className="btn btn-primary" type="button" onClick={onClearKeys}>
                          Yes, remove keys
                        </button>
                        <button className="btn" type="button" onClick={() => setConfirmClear(false)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                  {clearMessage && <p className="muted">{clearMessage}</p>}
                </div>
              )}
            </details>
          )}
        </div>
        </MotionConfig>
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
