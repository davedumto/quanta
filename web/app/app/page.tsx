"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listPots, type StoredPotSummary } from "../../lib/potStore";

function formatCreatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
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

            {pots === null && <p className="muted">Reading pots stored in this browser...</p>}

            {pots !== null && pots.length === 0 && (
              <>
                <p className="muted">No pots are stored in this browser yet.</p>
                <div className="app-actions">
                  <Link className="btn btn-primary" href="/app/new">Create a pot.</Link>
                </div>
              </>
            )}

            {pots !== null && pots.length > 0 && (
              <>
                <dl className="app-meta">
                  {pots.map((pot) => (
                    <div className="app-meta-row" key={pot.contractId} data-testid={`pot-${pot.contractId}`}>
                      <dt>Contract</dt>
                      <dd className="mono">
                        <Link className="scene-link" href={`/app/pot/${pot.contractId}`}>
                          {pot.contractId}
                        </Link>
                        <br />
                        {pot.token} · parent {pot.parentPublicKey} · created {formatCreatedAt(pot.createdAt)}
                      </dd>
                    </div>
                  ))}
                </dl>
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
