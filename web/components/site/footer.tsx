import { Icon } from "@/components/icon";
import { REPO_URL } from "@/lib/evidence";
import { EVIDENCE_SOURCE_URL } from "@/lib/rehearsal";

export function Footer() {
  return (
    <footer className="relative mt-10 overflow-hidden border-t border-line">
      <div className="mx-auto max-w-[1240px] px-5 pt-20 sm:px-8">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-6">
            <h2 className="h2 text-[clamp(2rem,4vw,3.25rem)]">Move the treasury<br /><span className="grad-pq">before it has to move.</span></h2>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#console" className="btn btn-primary">Open the console <Icon name="arrow" /></a>
              <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="btn btn-ghost"><Icon name="github" /> Read the contract<span className="sr-only"> (opens in a new tab)</span></a>
            </div>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-8 text-sm md:col-span-6 md:justify-items-end">
            <div>
              <p className="label">Explore</p>
              <ul className="mt-4 grid gap-2.5 text-muted">
                {[["#threat", "Threat"], ["#policy", "Policy"], ["#console", "Console"], ["#lifecycle", "Lifecycle"], ["#proof", "Proof"], ["#passport", "Passport"]].map(([h, l]) => (
                  <li key={h}><a href={h} className="transition hover:text-fg">{l}</a></li>
                ))}
              </ul>
            </div>
            <div>
              <p className="label">Build</p>
              <ul className="mt-4 grid gap-2.5 text-muted">
                <li><a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="transition hover:text-fg">Repository</a></li>
                <li><a href={EVIDENCE_SOURCE_URL} target="_blank" rel="noopener noreferrer" className="transition hover:text-fg">Evidence file</a></li>
                <li><a href="https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail" target="_blank" rel="noopener noreferrer" className="transition hover:text-fg">Stellar Hacks: Full Orbit</a></li>
              </ul>
            </div>
          </nav>
        </div>
        <div className="mt-20 flex flex-wrap items-center justify-between gap-4 border-t border-line py-6 text-xs text-faint">
          <span>QuantaVault runs on Stellar Testnet. This site is a read-only explainer: it connects no wallet and sends no transactions.</span>
          <span className="mono">Soroban · Protocol 30 · CAP-0087</span>
        </div>
      </div>
      <p className="wordmark pointer-events-none -mb-[0.18em] text-center text-[19vw]" aria-hidden="true">QUANTAVAULT</p>
    </footer>
  );
}
