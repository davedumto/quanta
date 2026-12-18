"use client";

import { motion, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { ExtLink } from "@/components/site/primitives";
import { ED_BYTES, ML_BYTES, VaultDoor } from "@/components/site/vault-door";
import type { Shot } from "@/components/site/vault-door";
import { attempt } from "@/lib/attempt";
import type { Attempt, Keys, Verdict } from "@/lib/attempt";
import { txHref } from "@/lib/evidence";

const AMOUNTS = [1, 15, 40] as const;
const KEYS: Keys[] = ["ed", "pq", "both"];
const KEY_LABEL: Record<Keys, string> = { ed: "Ed25519", pq: "ML-DSA", both: "both keys" };
const FIRST: Attempt = { strict: false, amount: 1, keys: "ed" };
const next = <T,>(list: readonly T[], v: T) => list[(list.indexOf(v) + 1) % list.length];

/** A word in the sentence that changes when pressed. */
function Word({ value, label, tone, onClick }: { value: string; label: string; tone: string; onClick: () => void }) {
  const reduce = useReducedMotion();
  return (
    <button type="button" onClick={onClick} aria-label={`${label}: ${value}. Press to change.`} className={`swap ${tone}`}>
      <motion.span key={value} className="inline-block" initial={reduce ? false : { y: "0.35em", opacity: 0 }} animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}>{value}</motion.span>
    </button>
  );
}

export function Vault() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.45 });
  const [a, setA] = useState<Attempt>(FIRST);
  const [shot, setShot] = useState<Shot>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touched = useRef(false);
  const count = useRef(0);

  function sign(input: Attempt) {
    touched.current = true;
    const v = attempt(input);
    if (timer.current) clearTimeout(timer.current);
    setVerdict(null);
    setShot({ n: ++count.current, ok: v.ok, amount: `${input.amount} XLM` });
    // Show the result when the dots land, not before.
    timer.current = setTimeout(() => setVerdict(v), reduce ? 0 : v.ok ? 1300 : 650);
  }
  function change(patch: Partial<Attempt>) {
    touched.current = true;
    if (timer.current) clearTimeout(timer.current);
    setA((v) => ({ ...v, ...patch }));
    setShot(null);
    setVerdict(null);
  }

  // Play the first payment once, so the door explains itself.
  useEffect(() => {
    if (!seen) return;
    const t = setTimeout(() => { if (!touched.current) sign(FIRST); }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const ed = a.keys !== "pq", pq = a.keys !== "ed";
  const bytes = (ed ? ED_BYTES : 0) + (pq ? ML_BYTES : 0);

  return (
    <section ref={ref} id="vault" className="relative overflow-hidden border-y border-line bg-black" aria-labelledby="vault-title">
      <h2 id="vault-title" className="sr-only">Try to open the vault</h2>
      <div className="mx-auto grid min-h-[calc(100svh-3rem)] max-w-[1400px] items-center gap-6 px-5 pb-4 pt-16 lg:pt-20 sm:px-8 lg:grid-cols-12">
        <div className="relative z-10 max-lg:order-2 lg:col-span-6">
          <p className="h2 text-[clamp(2.9rem,5.6vw,5.75rem)]">
            It’s <Word label="Ledger clock" value={a.strict ? "after" : "before"} tone={a.strict ? "text-pq" : "text-cl"} onClick={() => change({ strict: !a.strict })} /> the deadline.{" "}
            Send <Word label="Amount" value={`${a.amount} XLM`} tone="text-fg" onClick={() => change({ amount: next(AMOUNTS, a.amount) })} /> signed
            with <Word label="Signature" value={KEY_LABEL[a.keys]} tone={a.keys === "ed" ? "text-cl" : a.keys === "pq" ? "text-pq" : "text-fg"} onClick={() => change({ keys: next(KEYS, a.keys) })} />.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 lg:mt-10">
            <button type="button" className="btn btn-glow" onClick={() => sign(a)}>Sign it</button>
            <p className="text-sm text-muted">Press any underlined word to change it.</p>
          </div>

          <div className="mt-8 min-h-[10.5rem] lg:mt-10" aria-live="polite">
            {verdict && (
              <motion.div initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
                <p className={`h2 text-[clamp(2.5rem,4vw,4rem)] ${verdict.ok ? "text-pass" : "text-trap"}`}>{verdict.ok ? "It opens." : "Refused."}</p>
                <p className="mt-3 max-w-md text-[1.0625rem] leading-relaxed text-fg/85">{verdict.why}</p>
                {verdict.recorded?.tx && (
                  <ExtLink href={txHref(verdict.recorded.tx)} className="mt-3 text-sm">See it happen on Testnet</ExtLink>
                )}
              </motion.div>
            )}
          </div>
        </div>

        <div className="relative max-lg:order-1 max-lg:-mx-5 lg:col-span-6 lg:-ml-16 lg:-mr-20">
          <VaultDoor ed={ed} pq={pq} strict={a.strict} shot={shot} className="aspect-[5/4] w-full max-lg:mx-auto max-lg:max-w-[560px] lg:aspect-auto lg:h-[78svh]" />
          <p className="font-label text-center text-xs text-muted">
            1 dot = 1 byte of signature. <span className="tnum text-fg">{bytes.toLocaleString("en")} here.</span>
          </p>
        </div>
      </div>
      <p className="mx-auto max-w-[1400px] px-5 pb-6 text-xs text-faint sm:px-8">Simulated from the contract’s rules, with ML-DSA-65. No wallet, and nothing is sent.</p>
    </section>
  );
}
