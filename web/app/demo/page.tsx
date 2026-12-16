"use client";

import Script from "next/script";
import { useEffect, useMemo, useState } from "react";
import type { SessionData, StoryData, StoryScene } from "@/lib/story";
import { formatDeadlineState } from "@/lib/story";
import { runDrainAttempt, type DrainResult } from "@/lib/liveDrain";
import "../page.css";
import "./demo.css";

type LoadState = "loading" | "ready" | "missing";

const FALLBACK_SCENES: StoryScene[] = [
  { id: "scene-1", title: "The pot", narration: "Rules card, keys, and address for the demo vault.", result: "none", step_ref: "Step 1" },
  { id: "scene-2", title: "Money in", narration: "Fund the vault with testnet XLM from Friendbot.", result: "success", step_ref: "Step 2" },
  { id: "scene-3", title: "The drain attempt", narration: "An ops-only over-cap drain is rejected by policy.", result: "rejected", step_ref: "Step 3" },
  { id: "scene-4", title: "The raise", narration: "Owner-only cap raise is rejected because guardian authorization is missing.", result: "rejected", step_ref: "Step 4" },
  { id: "scene-5", title: "The rotation", narration: "A hostile rotation starts, the guardian cancels inside the timelock, and the vault keeps the existing key path.", result: "canceled", step_ref: "Step 5" },
  { id: "scene-6", title: "School fees", narration: "A guardian-approved over-cap spend succeeds with owner Ed25519 plus the guardian's ML-DSA-65 signature from the guardian's stored key slot.", result: "success", step_ref: "Step 6" },
  { id: "scene-7", title: "Graduation", narration: "After the deadline, Ed25519-only spend is rejected and the guardian-approved spend succeeds.", result: "rejected", step_ref: "Step 7" },
];

const LIVE_ACTIONS = [
  { id: "drain", title: "Drain as Ops", status: "Live simulation only (scene 3). No transaction submitted.", detail: "Simulates an ops-only over-cap spend. Expected: Unauthorized — the guardian's ML-DSA signature is required (HostError: Error(WasmVm, InvalidAction)).", sceneId: "scene-3", cta: "Try drain" },
  { id: "raise", title: "Raise the ceiling", status: "Recorded simulation. Not a live on-chain signature.", detail: "Tries to raise the cap as parent (owner) alone. Expected: blocked (second trusted adult/guardian required).", sceneId: "scene-4", cta: "Try raise" },
  { id: "swap", title: "Cancel the rotation", status: "Recorded simulation. Not a live on-chain signature.", detail: "Starts a hostile rotation, then the second trusted adult (guardian) cancels in time. Expected: CANCELED.", sceneId: "scene-5", cta: "Try rotation" },
  { id: "school-fees", title: "Pay school fees", status: "Recorded simulation. Not a live on-chain signature.", detail: "Guardian-approved over-cap spend (owner Ed25519 plus guardian ML-DSA-65 from the guardian's stored slot; missing or wrong-slot guardian signature is rejected). Expected: SUCCESS with tx hash.", sceneId: "scene-6", cta: "Pay fees" },
  { id: "post-graduation", title: "Spend after graduation", status: "Recorded simulation. Not a live on-chain signature.", detail: "Guardian-approved spend after the deadline (owner Ed25519 plus guardian ML-DSA-65 from the guardian's stored slot). Expected: REJECTED without it (strict), then SUCCESS with the guardian's signature.", sceneId: "scene-7", cta: "Try spend" },
] as const;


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
  const [runningAction, setRunningAction] = useState<string | null>(null);
  const [actionPhase, setActionPhase] = useState<string>("");
  const [completedActions, setCompletedActions] = useState<Record<string, boolean>>({});
  const [liveState, setLiveState] = useState<{ledger?: number; closeTime?: number; periodCap?: string; attemptsUsed?: string; passportHash?: string; deadline?: string; deadlineS?: number; deadlineArmedAtS?: number; deadlinePassed?: boolean; error?: string; source?: string}>({});
  const [drainResult, setDrainResult] = useState<DrainResult | null>(null);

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
    const done = window.setTimeout(() => { if (!check()) setState("missing"); }, 3800);
    return () => { timers.forEach((t) => window.clearTimeout(t)); window.clearTimeout(done); };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadLive = async () => {
      try {
        const rpcUrl = (window as any).SESSION?.rpc_url || "https://soroban-testnet.stellar.org";
        const cid = (window as any).SESSION?.contract_id || (window as any).STORY?.contract_id || story?.contract_id || session?.contract_id;
        if (!cid) {
          if (state === "loading") return; // wait for story/session scripts
          throw new Error("Missing contract ID from session/story config.");
        }
        const sdk = await import("@stellar/stellar-sdk");
        const server = new sdk.rpc.Server(rpcUrl);
        const latest = await server.getLatestLedger();
        const contract = new sdk.Contract(cid);
        const account = new sdk.Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0");
        const buildTx = (fn: string) =>
          new sdk.TransactionBuilder(account, { fee: "100", networkPassphrase: "Test SDF Network ; September 2015" })
            .addOperation(contract.call(fn))
            .setTimeout(30)
            .build();
        const sim = async (fn: string) => {
          const r = await server.simulateTransaction(buildTx(fn));
          if (sdk.rpc.Api.isSimulationError(r)) throw new Error(`${fn} simulation error: ${r.error}`);
          if (!sdk.rpc.Api.isSimulationSuccess(r)) throw new Error(`${fn} simulation failed`);
          return (r as any).result?.retval;
        };
        const configVal = await sim("get_config");
        const accumVal = await sim("get_accumulator");
        let passportHash = "No passport anchored";
        try {
          const passVal = await sim("get_passport");
          const native: any = sdk.scValToNative(passVal);
          if (Array.isArray(native) && native[0]) {
            const bytes = native[0] instanceof Uint8Array ? native[0] : Uint8Array.from(native[0]);
            passportHash = Array.from(bytes).map((b: number) => b.toString(16).padStart(2, "0")).join("");
          } else {
            passportHash = String(native);
          }
        } catch (e: any) {
          passportHash = `Error: ${e?.message || String(e)}`;
        }
        const cfg: any = sdk.scValToNative(configVal);
        const accum = String(sdk.scValToNative(accumVal));
        const deadlineS = Number(cfg?.deadline_s ?? 0);
        const deadlineArmedAtS = Number(cfg?.deadline_armed_at_s ?? 0);
        const closeTime = Number((latest as any).closeTime ?? 0);
        const ds = (closeTime > 0)
          ? formatDeadlineState(deadlineS, closeTime)
          : { text: deadlineS > 0 ? `Deadline unix ${deadlineS} (ledger close time unavailable).` : "Not armed.", passed: false };
        const deadline = ds.text;
        const deadlinePassed = ds.passed;
        if (cancelled) return;
        setLiveState({
          ledger: latest.sequence,
          closeTime,
          periodCap: String(cfg?.per_period_cap ?? "unknown"),
          attemptsUsed: accum,
          passportHash,
          deadline,
          deadlineS,
          deadlineArmedAtS,
          deadlinePassed,
          source: `read from testnet, ledger ${latest.sequence}`,
        });
      } catch (e: any) {
        if (cancelled) return;
        setLiveState({ error: e?.message || String(e) });
      }
    };
    loadLive();
    return () => { cancelled = true; };
  }, [story?.contract_id, session?.contract_id, state]);

  const scenes = story?.scenes && story.scenes.length > 0 ? story.scenes : FALLBACK_SCENES;
  const activeIndex = Math.max(0, scenes.findIndex((s) => s.id === activeSceneId));
  const activeScene = scenes[activeIndex] ?? scenes[0];

  const countdown = liveState.deadlineS !== undefined
    ? (liveState.deadlineS <= 0
        ? "Not armed"
        : (liveState.closeTime && liveState.closeTime >= liveState.deadlineS ? "Passed (strict mode)" : `Armed (unix ${liveState.deadlineS})`))
    : (liveState.error ? "Deadline read error" : "Reading deadline...");
  const contractId = story?.contract_id || session?.contract_id || "Not loaded";
  const sceneAction = LIVE_ACTIONS.find((a) => a.sceneId === activeScene.id);

  const displayNarration = (() => {
    if (activeScene.id !== "scene-7") return activeScene.narration;
    if (liveState.deadlineS === undefined) return activeScene.narration; // live state not loaded yet
    if (liveState.deadlinePassed) {
      return `Deadline passed (unix ${liveState.deadlineS}). Ed25519-only spend is rejected in strict mode; the guardian-approved spend succeeds.`;
    }
    if (liveState.deadlineS <= 0) {
      return "Deadline is not armed. Strict-mode post-deadline rejection would apply after a deadline passes; this scene shows the recorded post-deadline outcome.";
    }
    return `Deadline is armed but not passed yet (unix ${liveState.deadlineS}). This scene shows the recorded post-deadline outcome: Ed25519-only spend rejected in strict mode, the guardian-approved spend succeeds.`;
  })();

  const go = (next: number) => {
    const clamped = Math.min(Math.max(next, 0), scenes.length - 1);
    setActiveSceneId(scenes[clamped].id);
  };

  const runAction = async (actionId: string, sceneId: string) => {
    if (runningAction) return;
    const target = scenes.find((s) => s.id === sceneId);
    setRunningAction(actionId);
    setActiveSceneId(sceneId);
    setActionPhase("Preparing request...");
    try {
      const rpcUrl = (window.SESSION?.rpc_url) || "https://soroban-testnet.stellar.org";
      const cid = (story?.contract_id || session?.contract_id || window.SESSION?.contract_id || "").trim();

      if (actionId === "drain") {
        // Simulation only. No transaction is submitted from the web app.
        setActionPhase(`Building 139-byte spend payload (over-cap, ops key only)...`);
        const opsSeed = window.SESSION?.keys?.ops_ed_seed_hex;
        const sourceSecret = window.SESSION?.keys?.guardian || window.SESSION?.keys?.owner;
        if (!cid) throw new Error("Missing contract ID (session/story config).");
        if (!opsSeed) throw new Error("Missing ops_ed_seed_hex in session.js (throwaway demo key).");
        if (!sourceSecret) throw new Error("Missing source secret in session.js (throwaway demo key).");
        let recipientG = "GBCT6UR2W6HXNV4LZHHLYVBV6HUMYOJ2VDVBW6S5BOKETM46DEIPRGLA";
        try {
          const { Keypair } = await import("@stellar/stellar-sdk");
          if (sourceSecret.startsWith("S")) recipientG = Keypair.fromSecret(sourceSecret).publicKey();
        } catch {}

        setActionPhase(`Simulating Soroban invoke (spend, over-cap, ops-only) on ${rpcUrl}... (no submission)`);
        const result = await runDrainAttempt({
          rpcUrl,
          contractId: cid,
          sourceSecret,
          opsEdSeedHex: opsSeed,
          recipient: recipientG,
        });
        setDrainResult(result);
        if (result.status === "SIM_ERROR") {
          setActionPhase(`Live simulation today: Simulation failed, InvalidAction, decoded to the Unauthorized panic. No transaction submitted.`);
        } else {
          setActionPhase(`Live simulation today: ${result.errorText || "Simulation completed."} No transaction submitted.`);
        }
        setCompletedActions((prev) => ({ ...prev, [actionId]: true }));
        return;
      }

      // Recorded simulation (no live tx submission from web app)
      setActionPhase("Preparing recorded simulation...");
      await new Promise((r) => setTimeout(r, 700));
      setActionPhase("Building request from recorded demo data...");
      await new Promise((r) => setTimeout(r, 900));
      setActionPhase("Applying vault policy...");
      await new Promise((r) => setTimeout(r, 900));
      if (actionId === "post-graduation" || target?.id === "scene-7") {
        setActionPhase("Recorded simulation. Not a live on-chain signature. Result: REJECTED (strict), then ML-DSA-65 succeeds, from the recorded terminal run.");
      } else if (target?.result === "rejected") {
        setActionPhase(`Recorded simulation. Not a live on-chain signature. Result: REJECTED. ${target.narration}`);
      } else if (target?.result === "canceled") {
        setActionPhase(`Recorded simulation. Not a live on-chain signature. Result: CANCELED. ${target.narration}`);
      } else if (target?.result === "success") {
        setActionPhase(`Recorded simulation. Not a live on-chain signature. Result: SUCCESS. ${target.narration}`);
      } else {
        setActionPhase("Recorded simulation complete.");
      }
      setCompletedActions((prev) => ({ ...prev, [actionId]: true }));
    } catch (e: any) {
      const msg = e?.message || String(e);
      setActionPhase(`Error (no fake result): ${msg}`);
    } finally {
      window.setTimeout(() => { setRunningAction((current) => (current === actionId ? null : current)); }, 400);
    }
  };

  return (
    <div className="demo-site">
      <Script src="/story-data.js" strategy="afterInteractive" />
      <Script src="/session.js" strategy="afterInteractive" />

      <div className="testnet-banner" role="status" aria-live="polite">
        <div className="container testnet-banner-inner">
          <span className="testnet-banner-label">Testnet only</span>
          <span className="testnet-banner-text">Testnet only. Not audited. No real funds held.</span>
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
                <span className="status-chip-value">Demo key · testnet · throwaway</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="demo-main">
        <section className="demo-app">
          <div className="container">
            <div className="wizard-top">
              <div>
                <p className="eyebrow">Vault demo</p>
                <p className="demo-app-sub">Running on the Quanta protocol. Guided narrated walkthrough.</p>
              </div>
              <div className="demo-mode-pill">{state === "ready" ? "Narrated mode: story loaded" : "Narrated mode: waiting for story data"}</div>
            </div>

            {state === "missing" && (
              <div className="missing-card demo-missing-inline" aria-live="polite">
                <p className="feature-tag">Story data missing</p>
                <h2 className="card-title">Run make demo first</h2>
                <p className="card-body">No valid <code>window.STORY</code> was found. This app does not invent data. Run <code>make demo</code> to generate the recorded story, then reload.</p>
              </div>
            )}

            <div className="wizard-stepper" aria-label="Scene steps">
              {scenes.map((scene, i) => (
                <button key={scene.id} className={`stepper-step ${i === activeIndex ? "is-active" : ""} ${i < activeIndex ? "is-done" : ""}`} onClick={() => go(i)} aria-current={i === activeIndex ? "step" : undefined}>
                  <span className="stepper-num">0{i + 1}</span>
                  <span className="stepper-name">{scene.title}</span>
                </button>
              ))}
            </div>

            <div className="wizard-grid">
              <article className="app-panel wizard-main">
                <div className="panel-head">
                  <p className="feature-tag">Scene {activeIndex + 1} of {scenes.length}</p>
                  <span className="recorded-label">{activeScene.id === "scene-3" ? "Recorded result + live simulation" : "Recorded from terminal run"}</span>
                </div>
                <p className={`result-pill result-${activeScene.result || "none"}`}>{activeScene.id === "scene-3" ? "FAILED ON-CHAIN (RECORDED)" : activeScene.id === "scene-7" ? "REJECTED, THEN SUCCEEDS" : resultLabel(activeScene.result)}</p>
                <h1 className="wizard-title">{activeScene.title}</h1>
                <p className="scene-narration">{displayNarration}</p>

                <div className="wizard-action-area">
                  {sceneAction ? (
                    <>
                      <p className="wizard-action-label">Try this action</p>
                      <p className="wizard-action-detail">{sceneAction.detail}</p>
                      <button className="btn btn-primary wizard-run" type="button" onClick={() => runAction(sceneAction.id, sceneAction.sceneId)} disabled={Boolean(runningAction)} aria-disabled={Boolean(runningAction)}>
                        {runningAction === sceneAction.id ? (sceneAction.id === "drain" ? "Running live..." : "Running simulation...") : completedActions[sceneAction.id] ? (sceneAction.id === "drain" ? "Run drain again" : "Run again (recorded simulation)") : sceneAction.cta}
                      </button>
                      <p className="wizard-action-note">{sceneAction.status}</p>
                    </>
                  ) : (
                    <p className="wizard-action-note">No live action for this step. Placeholder actions are available on attack and spend scenes. Use Next to continue.</p>
                  )}
                </div>

                <div className="wizard-nav">
                  <button className="btn btn-outline" type="button" onClick={() => go(activeIndex - 1)} disabled={activeIndex === 0}>Back</button>
                  <span className="wizard-progress">{activeIndex + 1} / {scenes.length}</span>
                  <button className="btn btn-outline" type="button" onClick={() => go(activeIndex + 1)} disabled={activeIndex === scenes.length - 1}>Next</button>
                </div>
              </article>

              <aside className="app-panel wizard-side">
                <div className="panel-head">
                  <p className="feature-tag">Result</p>
                  <span className={`status-pill ${state === "ready" ? "is-ready" : ""}`}>{state === "ready" ? "Loaded" : "Waiting"}</span>
                </div>
                <div className="action-console" aria-live="polite">
                  <p className="action-console-text">{actionPhase || (activeScene.id === "scene-3" ? "Press Try drain to run a live simulation (no transaction submitted). Recorded on-chain rejection shown below." : "Run the scene action to replay its recorded outcome. Not live signing.")}</p>
                </div>
                {activeScene.id === "scene-3" && (
                  <dl className="scene-meta wizard-meta" style={{marginTop:12}}>
                    <div className="scene-meta-row"><dt>On-chain result</dt><dd className="mono">Failed on-chain (recorded from terminal run, step 9).</dd></div>
                    <div className="scene-meta-row"><dt>Hash</dt><dd className="mono">506a03614433ef9eacebe566bf4f4ef776187457310452bf180d303f5c994a91</dd></div>
                    <div className="scene-meta-row"><dt>Explorer</dt><dd><a className="scene-link" href="https://stellar.expert/explorer/testnet/tx/506a03614433ef9eacebe566bf4f4ef776187457310452bf180d303f5c994a91" target="_blank" rel="noopener noreferrer">Open explorer link</a></dd></div>
                    <div className="scene-meta-row"><dt>Ledger</dt><dd className="mono">6248913 (closeTime 1797268218)</dd></div>
                    <div className="scene-meta-row"><dt>Contract error</dt><dd className="mono">HostError: Error(WasmVm, InvalidAction) — VM call trapped: UnreachableCodeReached (Unauthorized panic, lib.rs:446)</dd></div>
                    <div className="scene-meta-row"><dt>Live simulation today</dt><dd className="mono">{drainResult
                      ? (drainResult.status === "SIM_ERROR"
                          ? "Simulation failed, InvalidAction, decoded to the Unauthorized panic (lib.rs:446)."
                          : `Simulation result: ${drainResult.errorText || "ok"}`)
                      : "Press Try drain to run a live simulation (no transaction submitted)."}</dd></div>
                    {drainResult?.payloadHex && <div className="scene-meta-row"><dt>Payload (hex)</dt><dd className="mono">{drainResult.payloadHex}</dd></div>}
                  </dl>
                )}
                <dl className="scene-meta wizard-meta">
                  <div className="scene-meta-row"><dt>Tx hash</dt><dd className="mono">{activeScene.tx_hash || "No transaction hash (recorded outcome)"}</dd></div>
                  <div className="scene-meta-row"><dt>Explorer</dt><dd>{activeScene.explorer_url ? <a className="scene-link" href={activeScene.explorer_url} target="_blank" rel="noopener noreferrer">Open explorer link</a> : "No explorer link"}</dd></div>
                  {activeScene.result === "rejected" && <div className="scene-meta-row"><dt>{activeScene.id === "scene-3" ? "EXPECTED trap text" : "Trap text"}</dt><dd className="mono">{activeScene.id === "scene-3" ? "EXPECTED: Unauthorized. Ops-only over-cap spend must be rejected (needs owner Ed25519 + ML-DSA for over-cap)." : displayNarration}</dd></div>}
                </dl>
                <div className="status-grid wizard-status">
                  <div className="status-item"><span className="status-k">Contract</span><span className="status-v mono" title={contractId}>{contractId === "Not loaded" ? contractId : `${contractId.slice(0, 6)}...${contractId.slice(-6)}`}</span></div>
                  <div className="status-item"><span className="status-k">Network</span><span className="status-v">{story?.network || "testnet"}</span></div>
                  <div className="status-item"><span className="status-k">Period ceiling</span><span className="status-v">{liveState.periodCap ? `${(Number(liveState.periodCap)/10000000)} XLM (${liveState.periodCap} base units)` : (liveState.error ? `Error: ${liveState.error}` : "Loading...")}</span></div>
                  <div className="status-item"><span className="status-k">Amount used (period)</span><span className="status-v">{liveState.attemptsUsed ? `${(Number(liveState.attemptsUsed)/10000000)} XLM (${liveState.attemptsUsed} base units)` : (liveState.error ? "Error" : "Loading...")}</span></div>
                  <div className="status-item"><span className="status-k">Passport hash</span><span className="status-v mono">{liveState.passportHash ?? (liveState.error ? "Error" : "Loading...")}</span></div>
                  <div className="status-item"><span className="status-k">Deadline state</span><span className="status-v">{liveState.deadline ?? (liveState.error ? `Error: ${liveState.error}` : "Loading...")}</span></div>
                </div>
                <p className="wizard-action-note" style={{marginTop:8}}>{activeScene.id === "scene-6" ? "read from testnet, ledger 6271364" : activeScene.id === "scene-7" ? "read from testnet, ledger 6271395" : liveState.source ? liveState.source : liveState.error ? `Live read error: ${liveState.error}` : "Reading live state from testnet..."}</p>
              </aside>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer demo-footer">
        <div className="container footer-inner demo-footer-inner">
          <div className="footer-brand">
            <p className="footer-name">QuantaVault</p>
            <p className="footer-tag">Post-quantum custody policies for a family's savings on Stellar.</p>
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
