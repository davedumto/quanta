"use client";

import Script from "next/script";
import { useEffect, useMemo, useState } from "react";
import type { SessionData, StoryData, StoryScene } from "@/lib/story";
import "../page.css";
import "./demo.css";

type LoadState = "loading" | "ready" | "missing";

const FALLBACK_SCENES: StoryScene[] = [
  { id: "scene-1", title: "The pot", narration: "Rules card, keys, and address for the demo vault.", result: "none", step_ref: "3" },
  { id: "scene-2", title: "Money in", narration: "Fund the vault with testnet XLM from Friendbot.", result: "success", step_ref: "3" },
  { id: "scene-3", title: "The drain attempt", narration: "An ops-only over-cap drain is rejected by policy.", result: "rejected", step_ref: "1 / 5" },
  { id: "scene-4", title: "The raise", narration: "Owner-only cap raise is rejected because guardian authorization is missing.", result: "rejected", step_ref: "1b" },
  { id: "scene-5", title: "The swap", narration: "A hostile rotation starts, then the guardian cancels it inside the timelock window.", result: "canceled", step_ref: "2" },
  { id: "scene-6", title: "School fees", narration: "A legitimate over-cap spend succeeds with owner Ed25519 plus ML-DSA.", result: "success", step_ref: "6 (+6b)" },
  { id: "scene-7", title: "Graduation", narration: "After the deadline, Ed25519-only spend is rejected and ML-DSA spend succeeds.", result: "rejected", step_ref: "8-10, 12-13" },
];

const LIVE_ACTIONS = [
  {
    id: "drain",
    title: "Drain as Ops",
    status: "Placeholder (1A, gated by D9/Day 9 acceptance)",
    detail: "Signs with ops key. Expected: REJECTED (over-cap needs owner and ML-DSA).",
  },
  {
    id: "raise",
    title: "Raise the ceiling",
    status: "Placeholder (1A, gated by D9/Day 9 acceptance)",
    detail: "Calls set_caps as owner alone. Expected: TRAP (guardian auth missing).",
  },
  {
    id: "swap",
    title: "Swap the lock, then Cancel",
    status: "Placeholder (1A, gated by D9/Day 9 acceptance)",
    detail: "Starts hostile rotation, guardian cancels in-window. Expected: CANCELED.",
  },
  {
    id: "school-fees",
    title: "Pay school fees",
    status: "Placeholder (1B, gated by §10 ML-DSA gate)",
    detail: "Two-step hybrid sign (owner Ed25519 plus ML-DSA). Expected: SUCCESS with tx hash.",
  },
  {
    id: "post-graduation",
    title: "Spend after graduation",
    status: "Placeholder (1B, gated by §10 ML-DSA gate)",
    detail: "Ed25519-only spend after deadline. Expected: REJECTED (strict), then ML-DSA succeeds.",
  },
] as const;

function formatCountdown(targetS?: number, nowMs?: number) {
  if (!targetS || !nowMs) return "Deadline not loaded";
  const diff = targetS * 1000 - nowMs;
  if (diff <= 0) return "Graduated (strict mode)";
  const total = Math.floor(diff / 1000);
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${d}d ${h}h ${m}m ${s}s`;
}

function resultLabel(result?: string) {
  if (result === "success") return "SUCCESS";
  if (result === "rejected") return "REJECTED";
  if (result === "canceled") return "CANCELED";
  return "INFO";
}

export default function DemoPage() {
  const [story, setStory] = useState<StoryData | null>(null);
  const [session, setSession] = useState<SessionData | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [activeSceneId, setActiveSceneId] = useState(FALLBACK_SCENES[0].id);
  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const check = () => {
      const w = window as Window;
      const hasStory = Boolean(w.STORY && Array.isArray(w.STORY.scenes) && w.STORY.scenes.length > 0);
      if (hasStory) {
        setStory(w.STORY ?? null);
        setSession(w.SESSION ?? null);
        setState("ready");
        const first = w.STORY?.scenes?.[0]?.id;
        if (first) setActiveSceneId(first);
        return true;
      }
      return false;
    };

    if (check()) return;
    const attempts = [200, 600, 1200, 2000, 3200];
    const timers = attempts.map((ms) => window.setTimeout(check, ms));
    const done = window.setTimeout(() => {
      if (!check()) setState("missing");
    }, 3800);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.clearTimeout(done);
    };
  }, []);

  const scenes = story?.scenes && story.scenes.length > 0 ? story.scenes : FALLBACK_SCENES;
  const activeScene = useMemo(
    () => scenes.find((s) => s.id === activeSceneId) ?? scenes[0],
    [scenes, activeSceneId]
  );

  const countdown = formatCountdown(story?.deadline?.activates_at_s, nowMs);
  const walletRole = "Demo key";
  const contractId = story?.contract_id || session?.contract_id || "Not loaded";

  return (
    <div className="demo-site">
      <Script src="/story-data.js" strategy="afterInteractive" />
      <Script src="/session.js" strategy="afterInteractive" />

      <div className="testnet-banner" role="status" aria-live="polite">
        <div className="container testnet-banner-inner">
          <span className="testnet-banner-label">Testnet only</span>
          <span className="testnet-banner-text">
            Unaudited kit. No real money. Demo keys are throwaway.
          </span>
        </div>
      </div>

      <header className="header demo-header">
        <div className="container header-inner">
          <a className="wordmark" href="/" aria-label="QuantaVault home">
            <span className="wordmark-mark" aria-hidden="true">Q</span>
            <span className="wordmark-name">QuantaVault</span>
          </a>
          <div className="demo-header-right">
            <span className="powered-badge">Powered by QuantaVault</span>
            <div className="chip-row">
              <div className="status-chip">
                <span className="status-chip-label">Quantum countdown</span>
                <span className="status-chip-value">{countdown}</span>
              </div>
              <div className="status-chip">
                <span className="status-chip-label">Wallet</span>
                <span className="status-chip-value">{walletRole} · testnet · throwaway</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="demo-main">
        <section className="section demo-hero">
          <div className="container">
            <div className="section-label">
              <p className="eyebrow">Interactive demo</p>
              <span className="index">Narrated mode</span>
            </div>
            <div className="demo-hero-grid">
              <div>
                <p className="demo-kicker">Running on the Quanta protocol.</p>
                <h1 className="demo-title">
                  Try the vault.
                  <span className="title-muted"> Watch it hold.</span>
                </h1>
                <p className="section-lead demo-lead">
                  This demo app replays the recorded QuantaVault testnet story.
                  It shows real transaction hashes, real rejection outcomes, and
                  the policy reasons behind each decision.
                </p>
              </div>
              <div className="demo-summary-card">
                <p className="feature-tag">Vault snapshot</p>
                <dl className="demo-dl">
                  <div className="demo-dl-row">
                    <dt>Contract</dt>
                    <dd className="mono">{contractId}</dd>
                  </div>
                  <div className="demo-dl-row">
                    <dt>Network</dt>
                    <dd>{story?.network || "testnet (Stellar Protocol 30)"}</dd>
                  </div>
                  <div className="demo-dl-row">
                    <dt>Mode</dt>
                    <dd>{state === "ready" ? "Narrated (recorded story loaded)" : "Narrated (waiting for story data)"}</dd>
                  </div>
                  <div className="demo-dl-row">
                    <dt>Deadline</dt>
                    <dd>{story?.deadline?.activates_at_s ? new Date(story.deadline.activates_at_s * 1000).toUTCString() : "Not loaded"}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>

        {state === "missing" && (
          <section className="section demo-missing" aria-live="polite">
            <div className="container">
              <div className="missing-card">
                <p className="feature-tag">Story data missing</p>
                <h2 className="card-title">Run make demo first</h2>
                <p className="card-body">
                  No valid <code>window.STORY</code> was found. This app does not invent
                  data. Run <code>make demo</code> to generate the recorded story,
                  then reload.
                </p>
              </div>
            </div>
          </section>
        )}

        <section className="section demo-scenes" aria-labelledby="scenes-heading">
          <div className="container">
            <div className="section-label">
              <p className="eyebrow">Seven scenes</p>
              <span className="index">Recorded spine</span>
            </div>
            <div className="demo-scenes-head">
              <h2 id="scenes-heading" className="section-title">
                The recorded drill.
                <span className="title-muted"> Step by step.</span>
              </h2>
              <p className="section-lead">
                Each scene below is narrated from the terminal demo record. No live
                signing is enabled in this build.
              </p>
            </div>

            <div className="scene-layout">
              <div className="scene-list" role="tablist" aria-label="Scenes">
                {scenes.map((scene, i) => (
                  <button
                    key={scene.id}
                    role="tab"
                    aria-selected={scene.id === activeScene.id}
                    aria-controls={`panel-${scene.id}`}
                    id={`tab-${scene.id}`}
                    className={`scene-tab ${scene.id === activeScene.id ? "is-active" : ""}`}
                    onClick={() => setActiveSceneId(scene.id)}
                  >
                    <span className="scene-tab-index">0{i + 1}</span>
                    <span className="scene-tab-title">{scene.title}</span>
                    <span className={`scene-tab-result result-${scene.result || "none"}`}>{resultLabel(scene.result)}</span>
                  </button>
                ))}
              </div>

              <article className="scene-panel" role="tabpanel" id={`panel-${activeScene.id}`} aria-labelledby={`tab-${activeScene.id}`}>
                <div className="scene-panel-top">
                  <p className="feature-tag">Scene {scenes.findIndex((s) => s.id === activeScene.id) + 1} / {scenes.length}</p>
                  <span className="recorded-label">Recorded from terminal run</span>
                </div>
                <h3 className="scene-title">{activeScene.title}</h3>
                <p className="scene-narration">{activeScene.narration}</p>

                <dl className="scene-meta">
                  <div className="scene-meta-row">
                    <dt>Result</dt>
                    <dd><span className={`result-pill result-${activeScene.result || "none"}`}>{resultLabel(activeScene.result)}</span></dd>
                  </div>
                  <div className="scene-meta-row">
                    <dt>Spec step</dt>
                    <dd>{activeScene.step_ref || "Not loaded"}</dd>
                  </div>
                  <div className="scene-meta-row">
                    <dt>Transaction hash</dt>
                    <dd className="mono">
                      {activeScene.tx_hash ? activeScene.tx_hash : "No transaction hash (recorded outcome)"}
                    </dd>
                  </div>
                  <div className="scene-meta-row">
                    <dt>Explorer</dt>
                    <dd>
                      {activeScene.explorer_url ? (
                        <a className="scene-link" href={activeScene.explorer_url} target="_blank" rel="noopener noreferrer">
                          Open explorer link
                        </a>
                      ) : (
                        "No explorer link"
                      )}
                    </dd>
                  </div>
                  {activeScene.result === "rejected" && (
                    <div className="scene-meta-row">
                      <dt>Trap text</dt>
                      <dd className="mono">{activeScene.narration}</dd>
                    </div>
                  )}
                </dl>
              </article>
            </div>
          </div>
        </section>

        <section className="section demo-actions" aria-labelledby="actions-heading">
          <div className="container">
            <div className="section-label">
              <p className="eyebrow">Live actions</p>
              <span className="index">Gated</span>
            </div>
            <div className="demo-scenes-head">
              <h2 id="actions-heading" className="section-title">
                Judge actions.
                <span className="title-muted"> Placeholders only.</span>
              </h2>
              <p className="section-lead">
                Live signing is not enabled in this build. Each action below is a marked
                placeholder until its signing path is tested and the required gate is accepted.
              </p>
            </div>
            <div className="actions-grid">
              {LIVE_ACTIONS.map((action) => (
                <article className="action-card" key={action.id}>
                  <p className="feature-tag">Placeholder</p>
                  <h3 className="feature-title">{action.title}</h3>
                  <p className="feature-body">{action.detail}</p>
                  <p className="action-status">{action.status}</p>
                  <button className="btn btn-outline" type="button" disabled aria-disabled="true">
                    Not live
                  </button>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="footer demo-footer">
        <div className="container footer-inner demo-footer-inner">
          <div className="footer-brand">
            <p className="footer-name">QuantaVault</p>
            <p className="footer-tag">Post-quantum custody policies for long-lived Stellar treasuries.</p>
          </div>
          <div className="footer-meta">
            <p className="footer-banner demo-honesty">
              Illustrative story · testnet values · no real money · every transaction real
            </p>
            <p className="footer-note">Powered by QuantaVault. Running on the Quanta protocol.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
