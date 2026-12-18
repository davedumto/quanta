"use client";

import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef, useState } from "react";

import { Reveal, SectionHead } from "@/components/site/primitives";

type Sig = { label: string; tone: "cl" | "pq" };
const cells: Record<"grace" | "strict", Record<"under" | "over", { sigs: Sig[]; note: string; changed?: boolean }>> = {
  grace: {
    under: { sigs: [{ label: "Ops Ed25519", tone: "cl" }], note: "Day-to-day payouts keep working with today’s keys." },
    over: { sigs: [{ label: "Owner Ed25519", tone: "cl" }, { label: "ML-DSA", tone: "pq" }], note: "Large moves already need a post-quantum co-signature." },
  },
  strict: {
    under: { sigs: [{ label: "ML-DSA", tone: "pq" }], note: "Ed25519 alone is rejected. Any active, fresh ML-DSA slot signs.", changed: true },
    over: { sigs: [{ label: "Owner Ed25519", tone: "cl" }, { label: "ML-DSA", tone: "pq" }], note: "Hybrid: both must verify against the same 139-byte payload." },
  },
};

const guards: { title: string; body: string; fn: string }[] = [
  { title: "One-way cutover", fn: "arm_deadline", body: "The owner arms a deadline with a minimum lead time. The guardian can cancel it until it fires. After that, Strict can’t be undone." },
  { title: "Two-person rule", fn: "set_caps · add_key_slot", body: "Changing caps, adding key slots or replacing the guardian needs both owner and guardian authorization." },
  { title: "Timelocked rotation", fn: "initiate_rotation", body: "Rotations wait out a timelock. The guardian can veto a hostile one, and anyone can complete it once it matures." },
  { title: "No lockout", fn: "retire_key_slot", body: "In Strict mode the last active post-quantum slot can’t be retired, so the treasury can never brick itself." },
];

const DEADLINE = 0.6;

/**
 * Scroll-driven deadline: a playhead crosses the armed deadline as the reader
 * scrolls. The mode flips from Grace to Strict and the same 1 XLM payout,
 * signed by the ops Ed25519 key alone, goes from accepted to rejected.
 * Both outcomes are recorded Testnet steps (4 and 9).
 */
function Deadline() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.4"] });
  const [strict, setStrict] = useState(false);
  useMotionValueEvent(scrollYProgress, "change", (v) => setStrict(v >= DEADLINE));
  const head = useTransform(scrollYProgress, (v) => `${Math.min(1, Math.max(0, v)) * 100}%`);
  const grace = useTransform(scrollYProgress, (v) => `${Math.min(DEADLINE, Math.max(0, v)) * 100}%`);
  const after = useTransform(scrollYProgress, (v) => `${Math.max(0, Math.min(1, v) - DEADLINE) * 100}%`);
  const swap = reduce ? {} : { initial: { y: "40%", opacity: 0 }, animate: { y: 0, opacity: 1 }, exit: { y: "-40%", opacity: 0 }, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] as const } };

  return (
    <div ref={ref} className="panel mt-20 overflow-hidden p-6 sm:p-10" role="img"
      aria-label="Before the deadline the vault is in Grace mode and a 1 XLM payout signed by the ops Ed25519 key settles. After it, the vault is in Strict mode and the same payout is rejected.">
      <div className="grid items-end gap-8 lg:grid-cols-12">
        <div className="relative h-[clamp(5rem,12vw,11rem)] overflow-hidden lg:col-span-7">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.p key={String(strict)} {...swap}
              className={`display absolute inset-0 text-[clamp(5rem,12vw,11rem)] ${strict ? "text-pq" : "text-cl"}`}>
              {strict ? "Strict" : "Grace"}
            </motion.p>
          </AnimatePresence>
        </div>
        <div className="lg:col-span-5 lg:pb-3">
          <p className="font-label text-[11px] uppercase tracking-[.14em] text-muted">1 XLM payout · ops Ed25519 only</p>
          <p className={`h3 mt-3 text-[2.25rem] transition-colors duration-500 ${strict ? "text-trap" : "text-pass"}`}>
            {strict ? "Rejected" : "Settles"}
          </p>
          <p className="mt-2 text-sm text-muted">{strict ? "Testnet step 9: failed on-chain after the deadline." : "Testnet step 4: passed in Grace mode."}</p>
        </div>
      </div>

      <div className="relative mt-12 h-3 bg-white/[.05]" aria-hidden="true">
        <motion.span className="absolute inset-y-0 left-0 bg-cl" style={{ width: grace }} />
        <motion.span className="absolute inset-y-0 bg-pq" style={{ left: `${DEADLINE * 100}%`, width: after }} />
        <span className="absolute -inset-y-3 w-px bg-fg/70" style={{ left: `${DEADLINE * 100}%` }} />
        <motion.span className="absolute -inset-y-2 w-0.5 -translate-x-1/2 bg-white" style={{ left: head }} />
      </div>
      <div className="font-label relative mt-4 h-4 text-[10px] uppercase tracking-[.14em] text-muted" aria-hidden="true">
        <span className="absolute left-0">Deadline armed</span>
        <span className="absolute -translate-x-1/2 text-fg" style={{ left: `${DEADLINE * 100}%` }}>Deadline</span>
        <span className="absolute right-0">Strict · can’t be undone</span>
      </div>
    </div>
  );
}

export function Policy() {
  return (
    <section id="policy" className="relative mx-auto max-w-[1400px] px-5 py-28 sm:px-8 sm:py-40" aria-labelledby="policy-title">
      <SectionHead id="policy-title" index="02" kicker="The policy" title="Two modes. Two tiers. One deadline.">
        The contract derives its mode from the ledger clock on every call; it never stores a flag you could flip. Before the deadline the vault runs in <b className="font-medium text-cl">Grace</b>. After it, <b className="font-medium text-pq">Strict</b>.
      </SectionHead>

      <Deadline />

      <Reveal className="mt-20">
        <div className="border-y border-line-2">
          <div className="hidden grid-cols-[220px_1fr_1fr] border-b border-line md:grid">
            <span />
            <p className="label py-4">Up to 10 XLM</p>
            <p className="label py-4">Over 10 XLM</p>
          </div>
          {(["grace", "strict"] as const).map((mode) => (
            <div key={mode}>
              {mode === "strict" && (
                <div className="flex items-center gap-4 py-1" aria-label="Deadline">
                  <span className="h-px flex-1 bg-pq/50" aria-hidden="true" />
                  <span className="font-label text-[10px] uppercase tracking-[.2em] text-pq">Deadline</span>
                  <span className="h-px flex-1 bg-pq/50" aria-hidden="true" />
                </div>
              )}
              <div className="grid gap-6 py-10 md:grid-cols-[220px_1fr_1fr] md:gap-0">
                <div>
                  <p className={`h3 text-[2.5rem] ${mode === "grace" ? "text-cl" : "text-pq"}`}>{mode === "grace" ? "Grace" : "Strict"}</p>
                  <p className="mt-1 text-sm text-muted">{mode === "grace" ? "before the deadline" : "after the deadline"}</p>
                </div>
                {(["under", "over"] as const).map((tier) => (
                  <div key={tier}>
                    <p className="label mb-2 md:hidden">{tier === "under" ? "Up to 10 XLM" : "Over 10 XLM"}</p>
                    <p className="h2 text-[clamp(2rem,4vw,3.75rem)]">
                      {cells[mode][tier].sigs.map((sig, i) => (
                        <span key={sig.label}>
                          {i > 0 && <span className="text-faint"> + </span>}
                          <span className={sig.tone === "pq" ? "text-pq" : "text-cl"}>{sig.label.replace(/^(Ops|Owner) /, "")}</span>
                        </span>
                      ))}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-6 max-w-3xl text-sm leading-relaxed text-muted">
          Before any signature is checked, every spend must name this vault, arrive before the expiry it was signed with, carry an unused nonce and fit inside the 30 XLM daily ceiling. Spends that need ML-DSA must also use a key less than 30 days old.
        </p>
      </Reveal>

      <ol className="mt-24 grid border-t border-line sm:grid-cols-2 lg:grid-cols-4">
        {guards.map((g, i) => (
          <Reveal as="li" key={g.title} delay={i * 0.06}
            className={`flex flex-col border-b border-line py-8 sm:px-6 lg:border-b-0 ${i % 2 ? "sm:border-l" : ""} ${i > 0 ? "lg:border-l" : ""} ${i === 0 ? "sm:pl-0" : ""} ${i === 2 ? "sm:pl-0 lg:pl-6" : ""}`}>
            <span className="font-label text-[11px] text-faint">0{i + 1}</span>
            <h3 className="h3 mt-10 text-[1.9rem]">{g.title}</h3>
            <p className="mt-3 flex-1 text-[0.95rem] leading-relaxed text-fg/75">{g.body}</p>
            <code className="mono mt-6 text-xs text-pq">{g.fn}()</code>
          </Reveal>
        ))}
      </ol>
    </section>
  );
}
