"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { SoloShell } from "@/components/app/SoloShell";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { runDrainAttempt } from "@/lib/liveDrain";
import type { SessionData, StoryData, StoryScene } from "@/lib/story";
import { useLiveVault } from "@/lib/useLiveVault";
import { cn } from "@/lib/utils";
import { startTour, tourSeen } from "./tour";

type LoadState = "loading" | "ready" | "missing";

const FALLBACK_SCENES: StoryScene[] = [
  { id: "scene-1", title: "The pot", narration: "", result: "none" },
  { id: "scene-2", title: "Money in", narration: "", result: "success" },
  { id: "scene-3", title: "The drain attempt", narration: "", result: "rejected" },
  { id: "scene-4", title: "The raise", narration: "", result: "rejected" },
  { id: "scene-5", title: "The rotation", narration: "", result: "canceled" },
  { id: "scene-6", title: "School fees", narration: "", result: "success" },
  { id: "scene-7", title: "Graduation", narration: "", result: "rejected" },
];

/** One plain sentence per step. The recorded narration lives under Technical details. */
const LEAD: Record<string, string> = {
  "scene-1": "A family pot with a parent, a second trusted adult and spending limits.",
  "scene-2": "Test money goes into the pot.",
  "scene-3": "Someone with only the everyday key tries to take a large amount.",
  "scene-4": "The parent tries to raise the limits alone.",
  "scene-5": "Someone tries to swap the keys. The second adult cancels it.",
  "scene-6": "A large payment goes through with the second adult's approval.",
  "scene-7": "After the deadline, old-style signatures alone are rejected.",
};

const CTA: Record<string, string> = {
  "scene-1": "Show the pot",
  "scene-2": "Show the deposit",
  "scene-3": "Try the drain",
  "scene-4": "Try the raise",
  "scene-5": "Try the swap",
  "scene-6": "Pay the fees",
  "scene-7": "Try after the deadline",
};

function outcome(scene: StoryScene): { label: string; tone: "pass" | "trap" | "warn" | "neutral" } {
  if (scene.id === "scene-7") return { label: "Blocked, then approved", tone: "trap" };
  if (scene.result === "success") return { label: "Worked", tone: "pass" };
  if (scene.result === "rejected") return { label: "Blocked", tone: "trap" };
  if (scene.result === "canceled") return { label: "Cancelled", tone: "warn" };
  return { label: "Set up", tone: "neutral" };
}

export function DemoWizard() {
  const [story, setStory] = useState<StoryData | null>(null);
  const [session, setSession] = useState<SessionData | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const check = () => {
      const w = window as Window;
      if (w.STORY && Array.isArray(w.STORY.scenes) && w.STORY.scenes.length > 0) {
        setStory(w.STORY);
        setSession(w.SESSION ?? null);
        setState("ready");
        return true;
      }
      return false;
    };
    if (check()) return;
    const timers = [200, 600, 1200, 2000, 3200].map((ms) => window.setTimeout(check, ms));
    const done = window.setTimeout(() => {
      if (!check()) setState("missing");
    }, 3800);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.clearTimeout(done);
    };
  }, []);

  const scenes = useMemo(() => (story?.scenes?.length ? story.scenes : FALLBACK_SCENES), [story]);
  const scene = scenes[Math.min(index, scenes.length - 1)];
  const contractId = (story?.contract_id || session?.contract_id || "").trim() || undefined;
  const live = useLiveVault(state === "ready" ? contractId : undefined, session?.rpc_url);
  const last = index === scenes.length - 1;

  // First visit: offer the walkthrough once the card is on screen.
  useEffect(() => {
    if (state !== "ready" || process.env.NODE_ENV === "test" || tourSeen()) return;
    const t = window.setTimeout(startTour, 600);
    return () => window.clearTimeout(t);
  }, [state]);

  const run = async () => {
    if (busy) return;
    const out = outcome(scene);
    if (scene.id !== "scene-3") {
      setShown((p) => ({ ...p, [scene.id]: `${out.label}. Replayed from the terminal run.` }));
      return;
    }
    // Scene 3 is the one live check: a read-only simulation on testnet, nothing is sent.
    setBusy(true);
    try {
      const opsSeed = session?.keys?.ops_ed_seed_hex;
      const source = session?.keys?.guardian || session?.keys?.owner;
      if (!contractId || !opsSeed || !source) throw new Error("Demo keys are missing. Run make demo first.");
      const { Keypair } = await import("@stellar/stellar-sdk");
      const result = await runDrainAttempt({
        rpcUrl: session?.rpc_url || "https://soroban-testnet.stellar.org",
        contractId,
        sourceSecret: source,
        opsEdSeedHex: opsSeed,
        recipient: Keypair.fromSecret(source).publicKey(),
      });
      const msg =
        result.status === "SIM_ERROR"
          ? "Blocked. The vault refused it on testnet. Nothing was sent."
          : "The simulation did not block it. Check the technical details.";
      setShown((p) => ({ ...p, [scene.id]: msg }));
    } catch (e) {
      setShown((p) => ({ ...p, [scene.id]: `Could not run: ${e instanceof Error ? e.message : String(e)}` }));
    } finally {
      setBusy(false);
    }
  };

  const tourButton = (
    <Button variant="ghost" size="sm" onClick={() => startTour()} disabled={state !== "ready"}>
      Take the tour
    </Button>
  );

  if (state === "missing") {
    return (
      <SoloShell wide>
        <section className="qv-wiz-card" role="alert">
          <h1 className="qv-wiz-title">No recorded run found</h1>
          <p className="qv-wiz-lead">Run make demo first, then reload this page.</p>
        </section>
      </SoloShell>
    );
  }

  const out = outcome(scene);
  const result = shown[scene.id];

  return (
    <SoloShell wide actions={tourButton}>
      <nav aria-label="Demo steps" data-tour="steps">
        <ol className="qv-wiz-steps">
          {scenes.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                aria-label={`Step ${i + 1}: ${s.title}`}
                aria-current={i === index ? "step" : undefined}
                data-done={i < index}
                onClick={() => setIndex(i)}
              />
            </li>
          ))}
        </ol>
      </nav>

      <section className="qv-wiz-card" data-tour="card" aria-labelledby="wiz-title">
        <p className="qv-wiz-count">
          Step {index + 1} of {scenes.length}
        </p>
        <h1 id="wiz-title" className="qv-wiz-title">
          {scene.title}
        </h1>
        <p className="qv-wiz-lead">{LEAD[scene.id] ?? scene.narration}</p>

        <div className="qv-wiz-row" data-tour="action">
          <Button onClick={run} disabled={busy || state !== "ready"}>
            {busy ? "Checking testnet…" : (CTA[scene.id] ?? "Try it")}
          </Button>
        </div>

        <div data-tour="result" aria-live="polite">
          {result ? (
            <p className="qv-wiz-result">
              <Badge tone={out.tone}>{out.label}</Badge>
              <small>{result}</small>
              {scene.explorer_url && scene.id !== "scene-3" ? (
                <small>
                  <a href={scene.explorer_url} target="_blank" rel="noreferrer">
                    View the transaction
                  </a>
                </small>
              ) : null}
            </p>
          ) : null}
        </div>

        <details className="qv-wiz-details" data-tour="details">
          <summary>Technical details</summary>
          <dl>
            {scene.narration ? (
              <>
                <dt>Recorded</dt>
                <dd style={{ fontFamily: "inherit" }}>{scene.narration}</dd>
              </>
            ) : null}
            {contractId ? (
              <>
                <dt>Contract</dt>
                <dd>{contractId}</dd>
              </>
            ) : null}
            {scene.tx_hash ? (
              <>
                <dt>Transaction</dt>
                <dd>{scene.tx_hash}</dd>
              </>
            ) : null}
            {live.deadline ? (
              <>
                <dt>Deadline</dt>
                <dd style={{ fontFamily: "inherit" }}>{live.deadline}</dd>
              </>
            ) : null}
            {live.periodCap ? (
              <>
                <dt>Period cap</dt>
                <dd>
                  {live.used ?? "?"} used of {live.periodCap}
                </dd>
              </>
            ) : null}
            {live.passportHash ? (
              <>
                <dt>Passport</dt>
                <dd>{live.passportHash}</dd>
              </>
            ) : null}
            {live.error ? (
              <>
                <dt>Live read</dt>
                <dd style={{ fontFamily: "inherit" }}>Unavailable: {live.error}</dd>
              </>
            ) : null}
          </dl>
        </details>

        <div className="qv-wiz-nav" data-tour="nav">
          <Button variant="outline" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}>
            Back
          </Button>
          {last ? (
            <Link href="/app/new" className={cn(buttonVariants())}>
              Make your own pot
            </Link>
          ) : (
            <Button onClick={() => setIndex((i) => Math.min(scenes.length - 1, i + 1))}>Next</Button>
          )}
        </div>
      </section>
    </SoloShell>
  );
}
