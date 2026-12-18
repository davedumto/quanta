"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { SectionHead } from "@/components/site/primitives";
import { evidence, short, txHref } from "@/lib/evidence";

const chapters: { title: string; body: string; steps: string[]; tone: "cl" | "pq" | "mix" }[] = [
  { title: "Deploy and fund", tone: "cl", steps: ["3a", "3b", "3c"], body: "A 13 KB policy contract goes live with an Ed25519 ops key in slot 0, caps of 10 XLM per transaction and 30 XLM per day, and 50 XLM inside." },
  { title: "Prove the two-person rule", tone: "mix", steps: ["1b+", "1b−"], body: "With owner and guardian on separate keys, changing caps needs both. The owner-only attempt failed on-chain." },
  { title: "Veto a hostile rotation", tone: "mix", steps: ["2a", "2b"], body: "A rotation starts its timelock. The guardian cancels it before it can complete." },
  { title: "Gate large moves with ML-DSA", tone: "mix", steps: ["5", "6", "6b"], body: "Over 10 XLM, the owner’s Ed25519 key alone traps. Owner plus ML-DSA-65 settles, and the period ceiling still holds." },
  { title: "Enrol every security level", tone: "pq", steps: ["7a", "7b"], body: "ML-DSA-44 and ML-DSA-87 public keys of 1,312 and 2,592 bytes join as new slots, each length-checked on-chain." },
  { title: "Arm the deadline", tone: "pq", steps: ["7c"], body: "The owner arms the cutover. The demo used a 75-second lead time; a production deployment would give at least 7 days." },
  { title: "Strict mode", tone: "pq", steps: ["9", "10", "7d", "7e"], body: "The same 1 XLM payout with Ed25519 alone is rejected on-chain. All three ML-DSA levels settle." },
  { title: "Rotate under timelock", tone: "pq", steps: ["11a", "11b", "11c", "11d"], body: "A second ML-DSA-65 slot rotates in. Completing early traps with TooEarly; after the timelock, anyone can complete it." },
  { title: "Anchor the passport", tone: "pq", steps: ["12"], body: "The SHA-256 of a canonical policy passport is anchored on-chain, so anyone can check the published posture." },
];

const byStep = new Map(evidence.map((r) => [r.step, r]));
const pad = (n: number) => String(n).padStart(2, "0");
const onChain = (steps: string[]) => steps.filter((s) => byStep.get(s)?.tx).length;

/**
 * Block-explorer log: a sticky chapter readout on the left, plain ledger rows on
 * the right. The row nearest the middle of the viewport is the active chapter.
 */
export function Lifecycle() {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const rows = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.index));
        }
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    rows.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  const c = chapters[active];

  return (
    <section id="lifecycle" className="relative mx-auto max-w-[1240px] px-5 py-28 sm:px-8 sm:py-36" aria-labelledby="lifecycle-title">
      <SectionHead id="lifecycle-title" index="04" kicker="The lifecycle" title={<>One vault, start to finish. <span className="text-muted">All on <span className="serif text-pq">Testnet</span>.</span></>}>
        The full migration ran end to end on 14 December 2026. Every step below links to its transaction on Stellar Expert. Expected traps are shown too: a policy is only as good as what it refuses.
      </SectionHead>

      <div className="mt-16 grid gap-10 lg:grid-cols-12">
        <aside className="hidden lg:col-span-4 lg:block" aria-hidden="true">
          <div className="sticky top-28">
            <p className="label">Chapter</p>
            <div className="relative mt-3 h-[8.5rem] overflow-hidden">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.p key={active}
                  initial={reduce ? false : { y: "60%", opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={reduce ? undefined : { y: "-60%", opacity: 0 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className={`pixel absolute inset-0 text-[8.5rem] leading-none ${c.tone === "cl" ? "text-cl" : "text-pq"}`}>
                  {pad(active + 1)}
                </motion.p>
              </AnimatePresence>
            </div>
            <p className="mt-5 min-h-[4rem] text-2xl font-semibold leading-tight tracking-tight">{c.title}</p>
            <div className="mt-6 flex gap-1.5">
              {chapters.map((ch, i) => (
                <span key={ch.title} className={`h-1 flex-1 rounded-full transition-colors duration-500 ${i <= active ? (ch.tone === "cl" ? "bg-cl" : "bg-pq") : "bg-line-2"}`} />
              ))}
            </div>
            <p className="mono mt-4 flex justify-between text-xs text-muted">
              <span>{pad(active + 1)} / {pad(chapters.length)}</span>
              <span>{onChain(c.steps)} of {c.steps.length} on-chain</span>
            </p>
          </div>
        </aside>

        <ol className="panel !rounded-2xl px-5 sm:px-8 lg:col-span-8">
          {chapters.map((ch, i) => (
            <li key={ch.title} ref={(el) => { rows.current[i] = el; }} data-index={i}
              className="relative grid gap-4 border-b border-line py-9 last:border-b-0 sm:grid-cols-[72px_1fr]">
              {/* Active chapter: a coloured rail instead of dimming the others, so every row stays readable. */}
              <span aria-hidden="true" className={`absolute -left-5 top-9 bottom-9 hidden w-0.5 rounded-full transition-opacity duration-500 sm:-left-8 lg:block ${ch.tone === "cl" ? "bg-cl" : "bg-pq"} ${i === active ? "opacity-100" : "opacity-0"}`} />
              <p className="mono text-sm"><span className={i === active ? (ch.tone === "cl" ? "text-cl" : "text-pq") : "text-muted"}>{pad(i + 1)}</span></p>
              <div className="min-w-0">
                <h3 className="text-xl font-semibold tracking-tight sm:text-2xl">{ch.title}</h3>
                <p className="mt-2 max-w-2xl leading-relaxed text-fg/75">{ch.body}</p>
                <ul className="mono mt-6 divide-y divide-line border-y border-line text-[13px]">
                  {ch.steps.map((step) => {
                    const r = byStep.get(step);
                    if (!r) return null;
                    const ok = r.kind === "pass";
                    return (
                      <li key={step} className="flex items-center gap-3 py-2.5 sm:gap-4">
                        <span className={`w-4 ${ok ? "text-pass" : "text-trap"}`} aria-hidden="true">{ok ? "✓" : "✕"}</span>
                        <span className="w-8 shrink-0 text-muted sm:w-10">{step}</span>
                        <span className={`min-w-0 flex-1 break-words sm:truncate ${ok ? "text-fg" : "text-trap"}`}>{r.outcome}</span>
                        {r.tx ? (
                          <a href={txHref(r.tx)} target="_blank" rel="noopener noreferrer" title={r.claim}
                            className="flex shrink-0 items-center gap-1.5 text-muted transition hover:text-pq">
                            {short(r.tx)} <Icon name="external" className="size-3" />
                            <span className="sr-only"> step {step} transaction (opens in a new tab)</span>
                          </a>
                        ) : (
                          <span className="shrink-0 text-muted" title={`${r.claim}: trapped in simulation, no transaction sent`}>simulated · no tx</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
