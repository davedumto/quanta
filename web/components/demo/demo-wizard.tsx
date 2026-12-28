"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { SoloShell } from "@/components/app/SoloShell";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { runDrainAttempt } from "@/lib/liveDrain";
import {
  extractDemoKeys,
  liveGraduationApprove,
  liveGraduationReject,
  liveRaise,
  liveSchoolFees,
  liveSwapAndCancel,
} from "@/lib/liveDemoActions";
import type { SessionData, StoryData, StoryScene } from "@/lib/story";
import { useLiveVault } from "@/lib/useLiveVault";
import { cn } from "@/lib/utils";
import { startTour, tourSeen } from "./tour";

type LoadState = "loading" | "ready" | "missing";

// Scene 7 has two beats: first Ed25519 is rejected, then ML-DSA succeeds.
type Scene7Phase = "idle" | "rejected" | "approved";

const FALLBACK_SCENES: StoryScene[] = [
  { id: "scene-1", title: "The pot", narration: "", result: "none" },
  { id: "scene-2", title: "Money in", narration: "", result: "success" },
  { id: "scene-3", title: "The drain attempt", narration: "", result: "rejected" },
  { id: "scene-4", title: "The raise", narration: "", result: "rejected" },
  { id: "scene-5", title: "The rotation", narration: "", result: "canceled" },
  { id: "scene-6", title: "School fees", narration: "", result: "success" },
  { id: "scene-7", title: "Graduation", narration: "", result: "rejected" },
];

const LEAD: Record<string, string> = {
  "scene-1": "A family pot with a parent, a second trusted adult and spending limits.",
  "scene-2": "Test money goes into the pot.",
  "scene-3": "Someone with only the everyday key tries to take a large amount.",
  "scene-4": "The parent tries to raise the limits alone.",
  "scene-5": "Someone tries to swap the keys. The second adult cancels it.",
  "scene-6": "A large payment goes through with the second adult's approval.",
  "scene-7": "After the deadline, old-style signatures alone are rejected.",
};

const CTA_DEFAULT: Record<string, string> = {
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
  const [shownTone, setShownTone] = useState<Record<string, "pass" | "trap" | "warn" | "neutral">>({});
  const [shownExplorer, setShownExplorer] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);
  const [scene7Phase, setScene7Phase] = useState<Scene7Phase>("idle");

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

  useEffect(() => {
    if (state !== "ready" || process.env.NODE_ENV === "test" || tourSeen()) return;
    const t = window.setTimeout(startTour, 600);
    return () => window.clearTimeout(t);
  }, [state]);

  const setResult = (id: string, note: string, tone: "pass" | "trap" | "warn" | "neutral", explorerUrl?: string | null) => {
    setShown((p) => ({ ...p, [id]: note }));
    setShownTone((p) => ({ ...p, [id]: tone }));
    setShownExplorer((p) => ({ ...p, [id]: explorerUrl ?? null }));
  };

  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (scene.id === "scene-1" || scene.id === "scene-2") {
        const out = outcome(scene);
        setResult(scene.id, `${out.label}. Replayed from the terminal run (22 Dec 2026).`, out.tone, scene.explorer_url);
        return;
      }

      const keys = extractDemoKeys(session);
      const rpcUrl = session?.rpc_url ?? "https://soroban-testnet.stellar.org";

      if (scene.id === "scene-3") {
        if (!contractId || !keys?.opsEdSeedHex) {
          setResult("scene-3", "Demo keys missing. Run make demo first.", "trap");
          return;
        }
        const { Keypair } = await import("@stellar/stellar-sdk");
        const sourceSecret = keys.guardianSecret || keys.ownerSecret;
        const result = await runDrainAttempt({
          rpcUrl,
          contractId,
          sourceSecret,
          opsEdSeedHex: keys.opsEdSeedHex,
          recipient: Keypair.fromSecret(sourceSecret).publicKey(),
        });
        if (result.status === "SIM_ERROR") {
          setResult("scene-3", "Blocked on testnet. The contract refused it: ops key alone can't authorise an over-cap spend.", "trap");
        } else {
          setResult("scene-3", "Simulation did not block it — check technical details.", "warn");
        }
        return;
      }

      if (scene.id === "scene-4") {
        if (!keys) {
          setResult("scene-4", "Demo keys missing. Run make demo first.", "trap");
          return;
        }
        const result = await liveRaise({ contractId: keys.contractId, ownerSecret: keys.ownerSecret });
        setResult("scene-4", result.note, result.ok ? "pass" : "trap", result.ok ? result.explorer : null);
        return;
      }

      if (scene.id === "scene-5") {
        if (!keys) {
          setResult("scene-5", "Demo keys missing. Run make demo first.", "trap");
          return;
        }
        const result = await liveSwapAndCancel({
          contractId: keys.contractId,
          ownerSecret: keys.ownerSecret,
          guardianSecret: keys.guardianSecret,
        });
        setResult("scene-5", result.note, result.ok ? "warn" : "trap", result.ok ? result.explorer : null);
        return;
      }

      if (scene.id === "scene-6") {
        if (!keys) {
          setResult("scene-6", "Demo keys missing. Run make demo first.", "trap");
          return;
        }
        if (!keys.guardianMlDsa65SeedHex) {
          // Fall back to recorded beat with an explanation.
          setResult(
            "scene-6",
            "Worked. The guardian ML-DSA seed is not in this session file. Replayed from the terminal run (22 Dec 2026).",
            "pass",
            scene.explorer_url,
          );
          return;
        }
        const result = await liveSchoolFees({
          contractId: keys.contractId,
          ownerSecret: keys.ownerSecret,
          opsEdSeedHex: keys.opsEdSeedHex,
          guardianMlDsa65SeedHex: keys.guardianMlDsa65SeedHex,
          guardianMlSlotId: keys.guardianMlSlotId,
        });
        setResult("scene-6", result.note, result.ok ? "pass" : "trap", result.ok ? result.explorer : null);
        return;
      }

      if (scene.id === "scene-7") {
        if (!keys) {
          setResult("scene-7", "Demo keys missing. Run make demo first.", "trap");
          return;
        }

        if (scene7Phase === "idle" || scene7Phase === "rejected") {
          // Beat A: Ed25519-alone attempt — expect rejection.
          const result = await liveGraduationReject({
            contractId: keys.contractId,
            ownerSecret: keys.ownerSecret,
            opsEdSeedHex: keys.opsEdSeedHex,
          });
          setScene7Phase("rejected");
          setResult(
            "scene-7",
            result.note + (keys.guardianMlDsa65SeedHex ? " Click again to pay with ML-DSA." : ""),
            "trap",
          );
          return;
        }

        // Beat B: ML-DSA spend — expect success.
        if (!keys.guardianMlDsa65SeedHex) {
          setResult(
            "scene-7",
            "Blocked, then approved. ML-DSA seed not in session file. Replayed from terminal run (22 Dec 2026).",
            "trap",
            scene.explorer_url,
          );
          setScene7Phase("approved");
          return;
        }
        const result = await liveGraduationApprove({
          contractId: keys.contractId,
          ownerSecret: keys.ownerSecret,
          opsEdSeedHex: keys.opsEdSeedHex,
          guardianMlDsa65SeedHex: keys.guardianMlDsa65SeedHex,
          guardianMlSlotId: keys.guardianMlSlotId,
        });
        setScene7Phase("approved");
        setResult("scene-7", result.note, result.ok ? "pass" : "trap", result.ok ? result.explorer : null);
        return;
      }
    } finally {
      setBusy(false);
    }
  };

  // CTA label changes for scene 7 based on which beat we're on.
  const ctaLabel = (() => {
    if (busy) {
      if (scene.id === "scene-3") return "Checking testnet…";
      return "Sending to testnet…";
    }
    if (scene.id === "scene-7") {
      if (scene7Phase === "rejected") return "Now pay with ML-DSA";
      if (scene7Phase === "approved") return "Done";
    }
    return CTA_DEFAULT[scene.id] ?? "Try it";
  })();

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
  const resultTone = shownTone[scene.id] ?? out.tone;
  const resultExplorer = shownExplorer[scene.id];

  // Scene 7 label depends on phase.
  const badgeLabel = (() => {
    if (scene.id !== "scene-7") return out.label;
    if (scene7Phase === "approved") return "Blocked, then approved";
    if (scene7Phase === "rejected") return "Blocked";
    return out.label;
  })();

  // Disable the button after scene 7 beat B is done.
  const actionDisabled = busy || state !== "ready" || (scene.id === "scene-7" && scene7Phase === "approved" && !!result);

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
                onClick={() => { setIndex(i); if (s.id === "scene-7") setScene7Phase("idle"); }}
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
          <Button onClick={run} disabled={actionDisabled}>
            {ctaLabel}
          </Button>
        </div>

        <div data-tour="result" aria-live="polite">
          {result ? (
            <p className="qv-wiz-result">
              <Badge tone={resultTone}>{badgeLabel}</Badge>
              <small>{result}</small>
              {resultExplorer ? (
                <small>
                  <a href={resultExplorer} target="_blank" rel="noreferrer">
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
          <Button
            variant="outline"
            onClick={() => { setIndex((i) => Math.max(0, i - 1)); setScene7Phase("idle"); }}
            disabled={index === 0}
          >
            Back
          </Button>
          {last ? (
            <Link href="/app/new" className={cn(buttonVariants())}>
              Make your own pot
            </Link>
          ) : (
            <Button onClick={() => { setIndex((i) => Math.min(scenes.length - 1, i + 1)); setScene7Phase("idle"); }}>
              Next
            </Button>
          )}
        </div>
      </section>
    </SoloShell>
  );
}
