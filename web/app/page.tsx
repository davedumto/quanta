import { Experience } from "@/components/experience";
import { Icon } from "@/components/icon";
import { PassportCheck } from "@/components/passport-check";
import { EVIDENCE_SOURCE_URL, formatXlm, PASSPORT_TX, receiptHref, scenarios, SIGNATURE_LABEL, TESTNET_RUN_DATE } from "@/lib/rehearsal";

export default function Home() {
  return (
    <>
      <a className="skip-link" href="#wallet">Skip to wallet</a>
      <header className="frame">
        <div className="shell mast">
          <a className="brand" href="#wallet" aria-label="QuantaVault home"><span><Icon name="logo"/></span><b>quanta<span>vault</span></b></a>
          <span className="environment"><i/> Stellar Testnet <b>DEMO</b></span>
        </div>
      </header>
      <main className="shell" id="wallet" tabIndex={-1}>
        <div className="heading">
          <div><p className="eyebrow">QUANTAVAULT / WORKSPACE</p><h1>Treasury wallet</h1><p className="subtitle">See which key can authorize this vault before and after cutover.</p></div>
          <span className="offline"><Icon name="shield"/> Recorded Testnet demo</span>
        </div>
        <Experience/>
        <section className="activity" id="activity" aria-labelledby="activity-heading" tabIndex={-1}>
          <header><div><h2 id="activity-heading">Activity</h2><p>Recorded transfers, not previews from this screen.</p></div><time dateTime={TESTNET_RUN_DATE}>14 Dec 2026 · Testnet</time></header>
          <ol aria-label="Recorded Testnet transfers" className="activity-list">
            {[...scenarios].reverse().map((entry) => (
              <li key={entry.id}>
                <div className="activity-icon" data-result={entry.receipt.expectation}><Icon name={entry.receipt.expectation === "accepted" ? "arrow" : "block"}/></div>
                <div className="activity-name">
                  <strong>{entry.id === "recover" ? "Post-quantum transfer" : entry.id === "cutover" ? "Classical transfer blocked" : "Classical transfer"}</strong>
                  <span>{SIGNATURE_LABEL[entry.receipt.signature]} · {entry.mode === "strict" ? "Strict" : "Grace"}</span>
                </div>
                <b className="activity-amount">{formatXlm(entry.amountStroops)} <small>XLM</small></b>
                <span className="activity-status" data-result={entry.receipt.expectation}>{entry.receipt.expectation === "accepted" ? "Accepted" : "Rejected"}</span>
              </li>
            ))}
          </ol>
        </section>
        <details className="evidence" id="evidence">
          <summary><span className="evidence-icon"><Icon name="shield"/></span><span><b>Verification details</b><small>Testnet receipts, policy scope and passport</small></span><Icon name="plus" className="expand-icon"/></summary>
          <div className="evidence-body">
            <h2>What Testnet recorded</h2>
            <p>The two 1 XLM cases use the same amount and key type but are separate Testnet transactions. A preview creates none.</p>
            <ol className="receipts">
              {scenarios.map(({receipt}) => <li key={receipt.caseId}><span>{receipt.title}</span><a className="text-link" href={receiptHref(receipt.hash)} target="_blank" rel="noopener noreferrer">Step {receipt.step} receipt <Icon name="external"/><span className="sr-only"> (new tab)</span></a></li>)}
            </ol>
            <a className="text-link" href={EVIDENCE_SOURCE_URL} target="_blank" rel="noopener noreferrer">Source run notes <Icon name="external"/></a>
            <p>Under-limit fixtures only. The vault contract checks ML-DSA; Stellar transaction signing and co-signing for larger payments are outside this preview.</p>
            <section className="passport" aria-labelledby="passport-heading">
              <h3 id="passport-heading">Policy passport</h3>
              <p>A matching SHA-256 digest verifies that the exact file matches the recorded anchor, not that the policy claims are enforced now.</p>
              <a className="text-link" href={receiptHref(PASSPORT_TX)} target="_blank" rel="noopener noreferrer">Open step 12 anchor <Icon name="external"/></a>
              <PassportCheck/>
            </section>
          </div>
        </details>
      </main>
      <footer className="shell footer"><span>Full Orbit / Stellar Hacks</span><a className="text-link" href="https://github.com/davedumto/quanta" target="_blank" rel="noopener noreferrer">Project repository <Icon name="external"/></a></footer>
    </>
  );
}
