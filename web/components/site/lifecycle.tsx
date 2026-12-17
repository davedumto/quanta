"use client";

import { motion, useReducedMotion, useScroll, useSpring } from "motion/react";
import { useRef } from "react";
import { Icon } from "@/components/icon";
import { Reveal, SectionHead } from "@/components/site/primitives";
import { evidence, txHref } from "@/lib/evidence";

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

export function Lifecycle() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 70%", "end 60%"] });
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.4 });

  return (
    <section id="lifecycle" className="relative mx-auto max-w-[1240px] px-5 py-28 sm:px-8 sm:py-36" aria-labelledby="lifecycle-title">
      <SectionHead id="lifecycle-title" index="04" kicker="The lifecycle" title={<>One vault, start to finish. <span className="text-muted">All on Testnet.</span></>}>
        The full migration ran end to end on 14 December 2026. Every step below links to its transaction on Stellar Expert. Expected traps are shown too: a policy is only as good as what it refuses.
      </SectionHead>

      <ol ref={ref} className="relative mt-16 grid gap-3 pl-10 sm:pl-16">
        <span className="absolute bottom-3 left-[15px] top-3 w-px bg-line sm:left-[23px]" aria-hidden="true" />
        <motion.span style={{ scaleY: reduce ? 1 : progress }}
          className="absolute bottom-3 left-[15px] top-3 w-px origin-top bg-gradient-to-b from-cl via-pq to-pq sm:left-[23px]" aria-hidden="true" />
        {chapters.map((c, i) => (
          <Reveal as="li" key={c.title} y={16} className="relative">
            <span className={`absolute -left-10 top-6 grid size-[31px] place-items-center rounded-full border bg-ink sm:-left-16 sm:size-[47px] ${
              c.tone === "cl" ? "border-cl/50 text-cl" : c.tone === "pq" ? "border-pq/50 text-pq" : "border-line-2 text-fg"}`}>
              <span className="pixel text-[11px] sm:text-sm">{String(i + 1).padStart(2, "0")}</span>
            </span>
            <div className="panel grid gap-5 p-6 sm:p-7 md:grid-cols-[1fr_auto] md:items-center">
              <div>
                <h3 className="text-xl font-semibold tracking-tight">{c.title}</h3>
                <p className="mt-2 max-w-2xl leading-relaxed text-muted">{c.body}</p>
              </div>
              <ul className="flex flex-wrap gap-2 md:max-w-[340px] md:justify-end">
                {c.steps.map((s) => {
                  const r = byStep.get(s);
                  if (!r) return null;
                  const cls = `mono inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                    r.kind === "pass" ? "border-pass/25 text-pass" : "border-trap/30 text-trap"}`;
                  const content = <>
                    <Icon name={r.kind === "pass" ? "check" : "block"} className="size-3" />
                    <span className="text-fg/80">{s}</span>
                    <span className="text-muted">{r.outcome}</span>
                  </>;
                  return (
                    <li key={s}>
                      {r.tx ? (
                        <a href={txHref(r.tx)} target="_blank" rel="noopener noreferrer" className={`${cls} hover:bg-white/5`} title={r.claim}>
                          {content}<Icon name="external" className="size-3 text-muted" /><span className="sr-only"> step {s} transaction (opens in a new tab)</span>
                        </a>
                      ) : (
                        <span className={`${cls} border-dashed`} title={`${r.claim}: trapped in simulation, no transaction sent`}>{content}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </Reveal>
        ))}
      </ol>
    </section>
  );
}
