"use client";

import { motion, useReducedMotion } from "motion/react";
import { Icon } from "@/components/icon";
import { PassportCheck } from "@/components/passport-check";
import { ExtLink, Holo, Reveal, SectionHead } from "@/components/site/primitives";
import { short, txHref, VAULT_CONTRACT } from "@/lib/evidence";
import { PASSPORT_TX } from "@/lib/rehearsal";

const checks: [string, string, boolean][] = [
  ["pq_auth", "Post-quantum authorization", true],
  ["hybrid_enforced", "Hybrid signing above the cap", true],
  ["deadline_armed", "Cutover deadline armed", true],
  ["key_age_ok", "Key slots within TTL", true],
  ["quorum", "Multi-party quorum", false],
];
const POSTURE = 80;

export function Passport() {
  const reduce = useReducedMotion();
  const r = 52, c = 2 * Math.PI * r;

  return (
    <section id="passport" className="relative mx-auto max-w-[1240px] px-5 py-28 sm:px-8 sm:py-36" aria-labelledby="passport-title">
      <SectionHead id="passport-title" index="06" kicker="The passport" title={<>A posture you can <span className="serif grad-pq">verify</span>, not just read.</>}>
        The vault publishes a canonical JSON passport and anchors its SHA-256 on-chain. Auditors, counterparties and judges can check that the file they hold is the one the owner committed to.
      </SectionHead>

      <div className="mt-16 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Reveal>
          <Holo className="h-full">
          <article className="relative h-full overflow-hidden p-6 sm:p-8" aria-label="Policy passport">
            <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full border border-pq/10" aria-hidden="true" />
            <div className="pointer-events-none absolute -right-10 -top-10 size-44 rounded-full border border-pq/15" aria-hidden="true" />
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-lg border border-line-2 bg-ink-3 text-pq"><Icon name="logo" className="size-[18px]" /></span>
                <span><span className="block text-sm font-semibold">Policy passport</span><span className="mono text-[11px] text-muted">quanta-vault-passport/1</span></span>
              </span>
              <span className="mono rounded-full border border-pq/30 bg-pq/10 px-2.5 py-1 text-[11px] tracking-wider text-pq">MODE · STRICT</span>
            </div>

            <div className="mt-8 grid items-center gap-8 sm:grid-cols-[auto_1fr]">
              <div className="relative mx-auto size-[136px]">
                <svg viewBox="0 0 120 120" className="size-full -rotate-90" role="img" aria-label={`Posture score ${POSTURE} out of 100`}>
                  <circle cx="60" cy="60" r={r} fill="none" stroke="var(--line)" strokeWidth="6" />
                  <motion.circle cx="60" cy="60" r={r} fill="none" stroke="var(--pq)" strokeWidth="6" strokeLinecap="round"
                    strokeDasharray={c} initial={reduce ? false : { strokeDashoffset: c }} whileInView={{ strokeDashoffset: c * (1 - POSTURE / 100) }}
                    style={reduce ? { strokeDashoffset: c * (1 - POSTURE / 100) } : undefined}
                    viewport={{ once: true }} transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1] }} className="drop-shadow-[0_0_8px_var(--pq)]" />
                </svg>
                <div className="absolute inset-0 grid place-items-center text-center">
                  <div><p className="pixel text-4xl">{POSTURE}</p><p className="label !text-[9px]">posture</p></div>
                </div>
              </div>
              <ul className="grid gap-2">
                {checks.map(([k, label, ok]) => (
                  <li key={k} className="flex items-center gap-3 text-sm">
                    <span className={`grid size-5 place-items-center rounded-full ${ok ? "bg-pass/15 text-pass" : "bg-white/5 text-faint"}`}>
                      <Icon name={ok ? "check" : "x"} className="size-3" />
                    </span>
                    <span className={ok ? "text-fg" : "text-muted"}>{label}</span>
                    <code className="mono ml-auto text-[11px] text-faint">{k}</code>
                    <span className="sr-only">{ok ? "true" : "false"}</span>
                  </li>
                ))}
              </ul>
            </div>

            <dl className="mt-8 grid gap-3 border-t border-line pt-6 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-muted">Vault</dt><dd className="mono text-fg">{short(VAULT_CONTRACT, 6, 6)}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted">Asset</dt><dd className="mono text-fg">XLM SAC</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted">Policy hash</dt><dd className="mono text-fg">948609fd…be6932dc</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted">Anchor</dt><dd><ExtLink href={txHref(PASSPORT_TX)} className="mono text-xs">step 12 · {short(PASSPORT_TX)}</ExtLink></dd></div>
            </dl>
            <p className="mt-6 text-xs leading-relaxed text-faint">Values as published in the recorded run’s passport. The demo vault used one key for both owner and guardian, and the passport reports quorum as false.</p>
          </article>
          </Holo>
        </Reveal>

        <Reveal delay={0.08}>
          <div className="panel beam h-full p-6 sm:p-8"><PassportCheck /></div>
        </Reveal>
      </div>
    </section>
  );
}
