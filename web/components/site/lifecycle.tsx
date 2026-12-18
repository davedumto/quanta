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
      <SectionHead id="lifecycle-title" index="04" kicker="The lifecycle" title={<>One vault, start to finish. <span className="text-muted">All on <span className="serif text-pq">Testnet</span>.</span></>}>
        The full migration ran end to end on 14 December 2026. Every step below links to its transaction on Stellar Expert. Expected traps are shown too: a policy is only as good as what it refuses.
      </SectionHead>

      <ol ref={ref} className="relative mt-16 grid gap-6 pl-12 lg:gap-4 lg:pl-0">
        <span className="absolute bottom-3 left-[17px] top-3 w-px bg-line lg:left-1/2" aria-hidden="true" />
        <motion.span style={{ scaleY: reduce ? 1 : progress }}
          className="absolute bottom-3 left-[17px] top-3 w-[2px] origin-top -translate-x-[0.5px] bg-gradient-to-b from-cl via-pq to-violet shadow-[0_0_16px_rgba(127,230,255,.7)] lg:left-1/2" aria-hidden="true" />
        {chapters.map((c, i) => {
          const right = i % 2 === 1;
          const glow = c.tone === "cl" ? "var(--cl)" : c.tone === "pq" ? "var(--pq)" : "var(--violet)";
          return (
            <Reveal as="li" key={c.title} y={16} className="relative lg:grid lg:grid-cols-2 lg:gap-20">
              <span className="absolute -left-12 top-7 grid size-[35px] place-items-center rounded-full border bg-ink lg:left-1/2 lg:-translate-x-1/2"
                style={{ borderColor: glow, boxShadow: `0 0 0 5px var(--ink), 0 0 26px -2px ${glow}`, color: glow }}>
                <span className="mono text-[12px] font-semibold">{String(i + 1).padStart(2, "0")}</span>
              </span>
              <span className={`absolute top-[45px] hidden h-px w-14 lg:block ${right ? "left-[calc(50%+18px)]" : "right-[calc(50%+18px)]"}`}
                style={{ background: `linear-gradient(${right ? "90deg" : "270deg"}, ${glow}, transparent)` }} aria-hidden="true" />
              <div className={`panel group relative overflow-hidden p-6 transition duration-500 hover:border-line-2 sm:p-7 ${right ? "lg:col-start-2" : ""}`}>
                <span className="grad-plasma pointer-events-none absolute -right-2 -top-6 select-none text-[7rem] font-bold leading-none opacity-[.07] transition duration-700 group-hover:opacity-[.14]" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3 className="relative text-xl font-semibold tracking-tight">{c.title}</h3>
                <p className="relative mt-2 leading-relaxed text-muted">{c.body}</p>
                <ul className="relative mt-5 flex flex-wrap gap-2">
                  {c.steps.map((s) => {
                    const r = byStep.get(s);
                    if (!r) return null;
                    const cls = `mono inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                      r.kind === "pass" ? "border-pass/25 bg-pass/[.04] text-pass" : "border-trap/30 bg-trap/[.04] text-trap"}`;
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
          );
        })}
      </ol>
    </section>
  );
}
