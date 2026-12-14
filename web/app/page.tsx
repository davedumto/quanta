import { evidencePoints, features, footerLinks, hero, navItems, problemStatements, steps } from "@/lib/content";
import { RevealOnScroll } from "@/components/reveal";
import { NavSpy } from "@/components/nav-spy";
import "./page.css";

export default function Home() {
  return (
    <div className="site">
      <header className="header">
        <div className="container header-inner">
          <a className="wordmark" href="#top" aria-label="QuantaVault home">
            <span className="wordmark-mark" aria-hidden="true">Q</span>
            <span className="wordmark-name">QuantaVault</span>
          </a>
          <nav className="nav" aria-label="Primary">
            {navItems.map((item) => (
              <a key={item.href} className="nav-link" href={item.href} data-nav={item.href.replace("#", "")}>
                {item.label}
              </a>
            ))}
          </nav>
          <a className="btn btn-primary header-cta" href="#evidence">
            View proof
          </a>
        </div>
      </header>

      <RevealOnScroll />
      <NavSpy />
      <main id="top">
        <section className="hero">
          <div className="hero-grid" aria-hidden="true">
            <div className="hero-orb hero-orb-a" />
            <div className="hero-orb hero-orb-b" />
            <div className="hero-orb hero-orb-c" />
            <div className="hero-ring" />
          </div>
          <div className="container hero-inner">
            <p className="eyebrow hero-eyebrow" data-reveal>{hero.eyebrow}</p>
            <div className="hero-copy" data-reveal>
              <h1 className="hero-title">
                <span className="hero-line">{hero.title}</span>
                <span className="hero-line hero-line-muted">{hero.titleAccent}</span>
              </h1>
              <div className="hero-side">
                <p className="hero-lead">{hero.lead}</p>
                <div className="hero-actions">
                  <a className="btn btn-primary" href={hero.primaryCta.href}>
                    {hero.primaryCta.label}
                  </a>
                  <a className="btn btn-outline" href={hero.secondaryCta.href}>
                    {hero.secondaryCta.label}
                  </a>
                </div>
                <p className="hero-note">
                  {hero.note}
                </p>
              </div>
            </div>
            <div className="hero-banner" data-reveal>
              <span className="banner-pill">Testnet only</span>
              <span className="banner-text">
                Built on Stellar Protocol 30. Real contract logic. No real funds.
              </span>
            </div>
          </div>
        </section>

        <section className="section section-problem" id="problem" aria-labelledby="problem-heading">
          <div className="container">
            <div className="section-label">
              <p className="eyebrow">The problem</p>
              <span className="index">01 / 04</span>
            </div>
            <div className="problem-head" data-reveal>
              <h2 id="problem-heading" className="section-title">
                Quantum risk is real.
                <span className="title-muted"> Treasury drift is worse.</span>
              </h2>
              <p className="section-lead">
                Long-lived assets need more than a stronger signature. They need
                rules that survive key compromise, rushed operations, and the
                migration window ahead.
              </p>
            </div>
            <div className="problem-grid">
              {problemStatements.map((item, i) => (
                <article className="problem-card" key={item.index} data-reveal style={{ ["--reveal-delay" as string]: `${i * 90}ms` }}>
                  <p className="card-index">{item.index}</p>
                  <h3 className="card-title">{item.title}</h3>
                  <p className="card-body">{item.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section section-how" id="how-it-works" aria-labelledby="how-heading">
          <div className="container">
            <div className="section-label">
              <p className="eyebrow">How it works</p>
              <span className="index">02 / 04</span>
            </div>
            <div className="how-head" data-reveal>
              <h2 id="how-heading" className="section-title">
                A policy engine
                <span className="title-muted"> in front of every move.</span>
              </h2>
              <p className="section-lead">
                QuantaVault sits between a request and a transfer. The contract
                checks the rules, verifies the right signatures, then executes.
              </p>
            </div>
            <div className="steps">
              {steps.map((step, i) => (
                <article className="step" key={step.index} data-reveal style={{ ["--reveal-delay" as string]: `${i * 90}ms` }}>
                  <div className="step-top">
                    <span className="step-index">{step.index}</span>
                    <span className="step-label">{step.label}</span>
                  </div>
                  <h3 className="step-title">{step.title}</h3>
                  <p className="step-body">{step.body}</p>
                </article>
              ))}
            </div>
            <div className="flow" aria-label="Spend flow summary" data-reveal>
              <div className="flow-node"><span className="flow-k">01</span><span>Request</span></div>
              <div className="flow-line" aria-hidden="true" />
              <div className="flow-node"><span className="flow-k">02</span><span>Policy check</span></div>
              <div className="flow-line" aria-hidden="true" />
              <div className="flow-node"><span className="flow-k">03</span><span>Hybrid verify</span></div>
              <div className="flow-line" aria-hidden="true" />
              <div className="flow-node flow-node-accent"><span className="flow-k">04</span><span>Execute + record</span></div>
            </div>
          </div>
        </section>

        <section className="section section-features" id="features" aria-labelledby="features-heading">
          <div className="container">
            <div className="section-label">
              <p className="eyebrow">What it enforces</p>
              <span className="index">03 / 04</span>
            </div>
            <div className="features-head" data-reveal>
              <h2 id="features-heading" className="section-title">
                Built for the day
                <span className="title-muted"> a key is not enough.</span>
              </h2>
              <p className="section-lead">
                Every control maps to a real contract operation. No new trust
                story. Just rules, signatures, and on-chain evidence.
              </p>
            </div>
            <div className="feature-grid">
              {features.map((feature, i) => (
                <article className="feature-card" key={feature.title} data-reveal style={{ ["--reveal-delay" as string]: `${i * 70}ms` }}>
                  <p className="feature-tag">{feature.tag}</p>
                  <h3 className="feature-title">{feature.title}</h3>
                  <p className="feature-body">{feature.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section section-evidence" id="evidence" aria-labelledby="evidence-heading">
          <div className="container">
            <div className="section-label">
              <p className="eyebrow">On-chain evidence</p>
              <span className="index">04 / 04</span>
            </div>
            <div className="evidence-grid">
              <div className="evidence-copy" data-reveal>
                <h2 id="evidence-heading" className="section-title">
                  Real transactions.
                  <span className="title-muted"> Real rejections.</span>
                </h2>
                <p className="section-lead">
                  The demo deploys a vault on Stellar testnet, runs the breach
                  drill, walks the full spend lifecycle, arms the PQ D-Day, and
                  anchors a Quantum Passport. Every claim maps to a transaction
                  hash in EVIDENCE.md.
                </p>
                <div className="evidence-actions">
                  <a className="btn btn-primary" href={footerLinks[0].href} target="_blank" rel="noopener noreferrer">
                    View repository
                  </a>
                  <a className="btn btn-outline" href={footerLinks[1].href} target="_blank" rel="noopener noreferrer">
                    Read technical doc
                  </a>
                </div>
              </div>
              <div className="evidence-panel" data-reveal>
                <div className="evidence-panel-head">
                  <span className="panel-label">Demo snapshot</span>
                  <span className="panel-status">Testnet live</span>
                </div>
                <dl className="evidence-list">
                  {evidencePoints.map((point) => (
                    <div className="evidence-row" key={point.label}>
                      <dt>{point.label}</dt>
                      <dd>{point.value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="code-block" aria-label="Demo command">
                  <p className="code-label">One command demo</p>
                  <pre><code><span className="code-prompt">$</span> make demo</code></pre>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section closing" aria-labelledby="closing-heading">
          <div className="container closing-inner">
            <p className="eyebrow closing-eyebrow">The migration window is open</p>
            <h2 id="closing-heading" className="closing-title">
              Build the migration
              <span className="closing-title-muted"> before the deadline.</span>
            </h2>
            <p className="closing-lead">
              QuantaVault is a working testnet proof that post-quantum custody
              on Stellar can be policy-first, auditable, and ready to operate
              before native PQ signers land.
            </p>
            <div className="closing-actions">
              <a className="btn btn-primary" href={footerLinks[0].href} target="_blank" rel="noopener noreferrer">
                Explore the code
              </a>
              <a className="btn btn-outline closing-secondary" href={footerLinks[2].href} target="_blank" rel="noopener noreferrer">
                Read threat model
              </a>
            </div>
            <p className="closing-note">Powered by QuantaVault. Running on the Quanta protocol.</p>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <p className="footer-name">QuantaVault</p>
            <p className="footer-tag">Post-quantum custody policies for long-lived Stellar treasuries.</p>
          </div>
          <div className="footer-meta">
            <div className="footer-links">
              {footerLinks.map((link) => (
                <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer" className="footer-link">
                  {link.label}
                </a>
              ))}
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
