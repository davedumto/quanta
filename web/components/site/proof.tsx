"use client";

import { motion, useReducedMotion } from "motion/react";
import { useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { ExtLink } from "@/components/site/primitives";
import { EVIDENCE_URL, EXPLORER_CONTRACT, VAULT_CONTRACT, evidence, evidenceStats, short, txHref } from "@/lib/evidence";
import { comparePassportBytes } from "@/lib/passport";
import { getBundledPassportBytes } from "@/lib/reference-bytes";

const FIRST = evidence.findIndex((r) => r.step === "9"); // Ed25519 refused after the deadline
const last = evidence.length - 1;

/** Hashes the bundled passport in the browser and compares it with the digest anchored in step 12. */
function PassportHash() {
  const [state, setState] = useState<"idle" | "match" | "differ" | "error">("idle");
  async function run() {
    try {
      const { matched } = await comparePassportBytes(getBundledPassportBytes(), globalThis.crypto?.subtle);
      setState(matched ? "match" : "differ");
    } catch { setState("error"); }
  }
  return (
    <span role="status">
      {state === "idle" ? <button type="button" onClick={run} className="text-pq underline decoration-pq/40 underline-offset-4 hover:decoration-pq">Hash the passport in your browser</button>
        : state === "match" ? <span className="text-pass">SHA-256 matches the anchored digest</span>
        : <span className="text-trap">{state === "differ" ? "The digest doesn’t match" : "This browser can’t hash it here"}</span>}
    </span>
  );
}

/**
 * The whole recorded run as one strip you scrub: one bar per step.
 * It is a single slider, so arrow keys, touch drags and hover all do the same thing.
 */
export function Proof() {
  const reduce = useReducedMotion();
  const strip = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(FIRST);
  const r = evidence[i];
  const ok = r.kind === "pass";
  const go = (n: number) => setI(Math.min(last, Math.max(0, n)));

  function scrub(e: PointerEvent<HTMLDivElement>) {
    // Hover scrubs with a mouse; touch and pen scrub while pressed.
    const box = strip.current!.getBoundingClientRect();
    go(Math.floor(((e.clientX - box.left) / box.width) * evidence.length));
  }
  function onKey(e: KeyboardEvent) {
    const to = ({ ArrowRight: i + 1, ArrowUp: i + 1, ArrowLeft: i - 1, ArrowDown: i - 1, Home: 0, End: last } as Record<string, number>)[e.key];
    if (to === undefined) return;
    e.preventDefault();
    go(to);
  }

  return (
    <section id="proof" className="relative mx-auto flex min-h-[100svh] max-w-[1400px] flex-col justify-between gap-12 px-5 pb-16 pt-28 sm:px-8" aria-labelledby="proof-title">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <h2 id="proof-title" className="h3 max-w-[22ch] text-[clamp(1.75rem,2.6vw,2.5rem)]">
          We ran it on Testnet. {evidenceStats.total} steps, <span className="text-trap">{evidenceStats.trap} meant to fail.</span>
        </h2>
        <p className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <ExtLink href={EXPLORER_CONTRACT + VAULT_CONTRACT}>Contract {short(VAULT_CONTRACT, 4, 4)}</ExtLink>
          <ExtLink href={EVIDENCE_URL}>Evidence file</ExtLink>
        </p>
      </div>

      <div className="min-h-[18rem]">
        <p className={`text-base ${ok ? "text-pass" : "text-trap"}`}>{ok ? "Passed" : "Refused, as it should be"}</p>
        <motion.p key={r.step} initial={reduce ? false : { opacity: 0.2, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}
          className="h2 mt-4 max-w-[17ch] text-[clamp(3rem,min(7.6vw,13svh),7.5rem)]">{r.plain}</motion.p>
        <p className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted">
          {r.tx ? <ExtLink href={txHref(r.tx)} className="mono">{short(r.tx)}</ExtLink> : <span>Stopped in simulation, so there’s no transaction</span>}
          {r.step === "12" && <PassportHash />}
        </p>
      </div>

      <div>
        <div ref={strip} role="slider" tabIndex={0} aria-label="Recorded Testnet step" aria-valuemin={1} aria-valuemax={evidence.length} aria-valuenow={i + 1}
          aria-valuetext={`Step ${i + 1} of ${evidence.length}. ${r.plain}. ${ok ? "Passed" : "Refused, as it should be"}.`}
          onPointerMove={scrub} onPointerDown={scrub} onKeyDown={onKey}
          className="flex h-32 cursor-ew-resize touch-pan-y items-end sm:h-40">
          {evidence.map((e, n) => (
            <span key={e.step} className="flex h-full flex-1 items-end justify-center" aria-hidden="true">
              <span className={`transition-[height,width,background-color] duration-300 ${n === i ? "w-[70%]" : "w-[3px]"} ${e.kind === "trap" ? "bg-trap" : n === i ? "bg-fg" : "bg-fg/40"}`}
                style={{ height: n === i ? "100%" : `${Math.max(30, 88 - Math.abs(n - i) * 12)}%` }} />
            </span>
          ))}
        </div>
        <p className="mt-4 flex justify-between text-sm text-muted"><span className="tnum">{i + 1} of {evidence.length}</span><span>Drag across the run</span></p>
      </div>
    </section>
  );
}
