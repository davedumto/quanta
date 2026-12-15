"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import { defaultSacForToken, listPots, type StoredPotSummary } from "../../lib/potStore";
import { readTokenBalance } from "../../lib/readPot";
import { formatAmount } from "../../lib/amounts";
import { CopyButton, shortId } from "./ui";

const SCHOOL_FEES = BigInt(150000000);

function nextStep(balance: bigint | null): string {
  if (balance === null) return "Checking the balance…";
  if (balance <= BigInt(0)) return "Add money to get started.";
  if (balance < SCHOOL_FEES) return "Add money before the next school-fee payment.";
  return "Ready to pay school fees.";
}

function PotCard({ pot }: { pot: StoredPotSummary }) {
  const [balance, setBalance] = useState<bigint | null>(null);
  const [balanceKnown, setBalanceKnown] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const value = await readTokenBalance(pot.contractId, defaultSacForToken(pot.token));
        if (!cancelled) {
          setBalance(value);
          setBalanceKnown(true);
        }
      } catch {
        if (!cancelled) setBalanceKnown(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pot.contractId, pot.token]);

  return (
    <motion.article
      className="app-pot-card"
      data-testid={`pot-${pot.contractId}`}
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
    >
      <p className="app-pot-token">{pot.role === "guardian" ? `Guardian access · ${pot.token}` : pot.role === "member" ? `Member · ${pot.token}` : `Owner · ${pot.token} pot`}</p>
      <h2 className="app-pot-name">{pot.name ?? "Family pot"}</h2>
      <p className="app-pot-balance">
        {balance !== null ? formatAmount(balance, pot.token) : balanceKnown ? "Balance not available" : "…"}
      </p>
      <p className="app-pot-next">{nextStep(balance)}</p>
      <p style={{ margin: 0 }}>
        <span className="mono" title={pot.contractId}>{shortId(pot.contractId)}</span>{" "}
        <CopyButton text={pot.contractId} label="Copy pot ID" />
      </p>
      <p style={{ margin: 0 }}>
        <Link className="btn btn-primary" href={`/app/pot/${pot.contractId}`}>Open pot</Link>
      </p>
    </motion.article>
  );
}

export default function MyPotsPage() {
  const [pots, setPots] = useState<StoredPotSummary[] | null>(null);

  useEffect(() => {
    setPots(listPots());
  }, []);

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
            <p className="app-kicker">This browser</p>
            <h1 className="app-title">My pots</h1>
            <p className="app-lead">
              Pots saved in this browser. Keys stay here; another browser or device will not see them.
            </p>

            {pots === null && <p className="muted">Reading pots stored in this browser…</p>}

            {pots !== null && pots.length === 0 && (
              <>
                <p className="muted">No pots are stored in this browser yet.</p>
                <div className="app-actions">
                  <Link className="btn btn-primary" href="/app/new">Create a pot</Link>
                </div>
              </>
            )}

            {pots !== null && pots.length > 0 && (
              <>
                <MotionConfig reducedMotion="user">
                <div className="app-pot-cards">
                  {pots.map((pot) => (
                    <PotCard key={pot.contractId} pot={pot} />
                  ))}
                </div>
                </MotionConfig>
                <div className="app-actions">
                  <Link className="btn" href="/app/new">Create another pot</Link>
                </div>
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
