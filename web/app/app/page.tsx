"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { defaultSacForToken, listPots, type StoredPotSummary } from "../../lib/potStore";
import { formatAmount } from "../../lib/amounts";
import { nextStepText } from "../../lib/potSummary";
import { balanceStateFor, useBalances, type BalanceState } from "../../lib/useBalances";
import { AppShell } from "../../components/app/shell";
import { CopyButton, shortId } from "./ui";

function PotCard({ pot, balance, onRetry }: { pot: StoredPotSummary; balance: BalanceState; onRetry: () => void }) {
  return (
    <motion.article
      className="app-pot-card"
      data-testid={`pot-${pot.contractId}`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
    >
      <p className="app-pot-token">{pot.role === "guardian" ? `Guardian access · ${pot.token}` : pot.role === "member" ? `Member · ${pot.token}` : `Owner · ${pot.token} pot`}</p>
      <h2 className="app-pot-name">{pot.name ?? "Family pot"}</h2>
      <p className="app-pot-balance">
        {balance.status === "ready" ? formatAmount(balance.value, pot.token) : balance.status === "error" ? "Balance not available" : "…"}
      </p>
      <p className="app-pot-next">{nextStepText(balance)}</p>
      {balance.status === "error" && (
        <p style={{ margin: 0 }}>
          <button type="button" className="btn app-copy-btn" aria-label={`Retry checking the balance of ${pot.name ?? "Family pot"}`} onClick={onRetry}>
            Retry
          </button>
        </p>
      )}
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

  const targets = (pots ?? []).map((pot) => ({ address: pot.contractId, sacId: defaultSacForToken(pot.token) }));
  const { states, retry } = useBalances(targets);

  return (
    <AppShell active="pots" crumb="My pots">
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
                <div className="app-pot-cards">
                  {pots.map((pot, index) => (
                    <PotCard
                      key={pot.contractId}
                      pot={pot}
                      balance={balanceStateFor(states, targets[index])}
                      onRetry={() => retry(targets[index])}
                    />
                  ))}
                </div>
                <div className="app-actions">
                  <Link className="btn" href="/app/new">Create another pot</Link>
                </div>
              </>
            )}
          </section>
    </AppShell>
  );
}
