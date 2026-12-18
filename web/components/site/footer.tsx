import { Icon } from "@/components/icon";
import { Kicker } from "@/components/site/primitives";
import { Wave } from "@/components/site/wave";
import { REPO_URL } from "@/lib/evidence";
import { EVIDENCE_SOURCE_URL } from "@/lib/rehearsal";

export function Footer() {
  return (
    <footer className="relative isolate mt-10 overflow-hidden border-t border-line">
      <section className="relative overflow-hidden" aria-labelledby="cta-title">
        <div className="dots absolute inset-0 -z-20 [mask-image:radial-gradient(ellipse_60%_70%_at_50%_30%,#000_15%,transparent_70%)]" aria-hidden="true" />
        <div className="horizon absolute inset-x-0 bottom-0 -z-10 h-[80%]" aria-hidden="true" />
        <Wave className="absolute inset-x-0 bottom-0 -z-10 h-[70%] w-full opacity-80" />
        <div className="absolute inset-x-0 bottom-0 -z-10 h-24 bg-gradient-to-b from-transparent to-ink" aria-hidden="true" />
        <div className="mx-auto flex max-w-3xl flex-col items-center px-5 pb-64 pt-28 text-center sm:pb-80">
          <Kicker>Ready before Q-Day</Kicker>
          <h2 id="cta-title" className="display text-glow mt-6 text-[clamp(2.4rem,6vw,4.75rem)]">Move the treasury<br /><span className="grad-plasma">before it has to <span className="serif">move</span>.</span></h2>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <a href="#console" className="btn btn-glow">Open the console <Icon name="arrow" /></a>
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="btn btn-ghost backdrop-blur-md"><Icon name="github" /> Read the contract<span className="sr-only"> (opens in a new tab)</span></a>
          </div>
        </div>
      </section>
      <div className="mx-auto max-w-[1240px] px-5 pt-16 sm:px-8">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-6">
            <p className="flex items-center gap-2.5 text-[15px] font-semibold"><span className="grid size-8 place-items-center rounded-lg border border-line-2 bg-ink-3 text-pq"><Icon name="logo" className="size-[18px]" /></span>Quanta<span className="-ml-2.5 text-muted">Vault</span></p>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">Post-quantum custody policies for long-lived Stellar treasuries. Built for Stellar Hacks: Full Orbit.</p>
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
