"use client";

import { motion, useReducedMotion } from "motion/react";
import { Icon } from "@/components/icon";
import type { IconName } from "@/components/icon";
import { HexWall } from "@/components/site/hexwall";
import { Reveal, SectionHead, SpotPanel } from "@/components/site/primitives";

const threats: { icon: IconName; title: string; body: string }[] = [
  {
    icon: "eye",
    title: "Every G-address is a public key, on the ledger forever.",
    body: "Once an account holds funds, its Ed25519 key is readable by anyone, in every archive, indefinitely. An attacker only has to collect it once.",
  },
  {
    icon: "bolt",
    title: "Shor’s algorithm forges",
    body: "A large enough quantum computer solves the elliptic-curve discrete log. Then an attacker can sign as any Ed25519 key it has seen.",
  },
  {
    icon: "clock",
    title: "Treasuries can’t move overnight",
    body: "DAOs, anchors and funds hold keys for years. Migration needs a deadline enforced on-chain, not a reminder in a runbook.",
  },
];

const sizes = [
  { scheme: "Ed25519", pk: 32, sig: 64, tone: "cl", note: "classical" },
  { scheme: "ML-DSA-44", pk: 1312, sig: 2420, tone: "pq", note: "NIST level 2" },
  { scheme: "ML-DSA-65", pk: 1952, sig: 3309, tone: "pq", note: "NIST level 3" },
  { scheme: "ML-DSA-87", pk: 2592, sig: 4627, tone: "pq", note: "NIST level 5" },
] as const;
const MAX = 4627;

export function Threat() {
  const reduce = useReducedMotion();
  return (
    <section id="threat" className="relative mx-auto max-w-[1240px] px-5 py-28 sm:px-8 sm:py-36" aria-labelledby="threat-title">
      <SectionHead id="threat-title" index="01" kicker="The threat" title={<>Every signature on Stellar has a <span className="serif text-cl">shelf life</span>.</>}>
        Treasury keys tend to outlast the security assumptions behind them. Quantum-safe signatures are already standardised as FIPS 204, and Protocol 30 brings ML-DSA verification to Soroban through CAP-0087. What’s missing is a safe way for a treasury to switch.
      </SectionHead>

      <div className="mt-16 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Reveal className="lg:col-span-2 lg:row-span-2">
          <article className="panel relative h-full min-h-[420px] overflow-hidden">
            <HexWall className="absolute inset-0 h-full w-full" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_70%_at_20%_100%,var(--ink)_15%,transparent_70%)]" aria-hidden="true" />
            <div className="relative flex h-full flex-col justify-end p-7 sm:p-9">
              <p className="mono flex items-center gap-2 text-[11px] tracking-[.2em] text-cl">
                <span className="size-1.5 animate-pulse rounded-full bg-cl shadow-[0_0_10px_var(--cl)]" aria-hidden="true" /> HARVEST NOW · FORGE LATER
              </p>
              <h3 className="mt-4 max-w-md text-2xl font-semibold tracking-tight sm:text-[2rem] sm:leading-[1.15]">{threats[0].title}</h3>
              <p className="mt-3 max-w-md leading-relaxed text-muted">{threats[0].body}</p>
            </div>
          </article>
        </Reveal>
        {threats.slice(1).map((t, i) => (
          <Reveal key={t.title} delay={0.08 + i * 0.08}>
            <SpotPanel className="h-full overflow-hidden p-7">
              <div className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-[radial-gradient(circle,rgb(255_162_92/.22),transparent_65%)]" aria-hidden="true" />
              <span className="relative grid size-12 place-items-center rounded-2xl border border-cl/30 bg-cl/10 text-cl shadow-[0_0_30px_-6px_var(--cl)]">
                <Icon name={t.icon} className="size-5" />
              </span>
              <h3 className="mt-8 text-xl font-semibold tracking-tight">{t.title}</h3>
              <p className="mt-3 leading-relaxed text-muted">{t.body}</p>
            </SpotPanel>
          </Reveal>
        ))}
      </div>

      <Reveal className="mt-4">
        <SpotPanel className="beam grid gap-10 p-7 sm:p-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="label">The on-chain cost of quantum safety</p>
            <h3 className="mt-4 text-2xl font-semibold tracking-tight sm:text-[1.75rem]">Up to 72× larger signatures, still within one Soroban call.</h3>
            <p className="mt-4 leading-relaxed text-muted">
              The vault checks each key’s exact byte length when the slot is added, and verifies signatures with the host’s native ML-DSA functions, not WASM-side crypto.
            </p>
            <div className="mt-6 flex gap-5 text-sm text-muted">
              <span className="flex items-center gap-2"><i className="h-2 w-5 rounded-sm bg-fg/30" aria-hidden="true" />Public key</span>
              <span className="flex items-center gap-2"><i className="h-2 w-5 rounded-sm bg-pq" aria-hidden="true" />Signature</span>
            </div>
          </div>
          <div className="lg:col-span-8">
            <table className="w-full border-separate border-spacing-y-4 text-left">
              <caption className="sr-only">Public key and signature sizes in bytes</caption>
              <thead className="sr-only"><tr><th>Scheme</th><th>Sizes</th></tr></thead>
              <tbody>
                {sizes.map((s, i) => (
                  <tr key={s.scheme}>
                    <th scope="row" className="w-32 pr-4 align-top font-normal sm:w-40">
                      <span className={`mono block text-sm ${s.tone === "pq" ? "text-fg" : "text-cl"}`}>{s.scheme}</span>
                      <span className="text-xs text-faint">{s.note}</span>
                    </th>
                    <td className="space-y-1.5">
                      {([["pk", s.pk, "Public key"], ["sig", s.sig, "Signature"]] as const).map(([k, v, name]) => (
                        <div key={k} className="flex items-center gap-3">
                          <div className="relative h-2.5 flex-1 overflow-hidden rounded-sm bg-white/[.03]">
                            <motion.div
                              className={`absolute inset-y-0 left-0 rounded-sm ${k === "sig" ? (s.tone === "pq" ? "bg-gradient-to-r from-pq to-violet shadow-[0_0_16px_rgba(127,230,255,.6)]" : "bg-cl shadow-[0_0_12px_var(--cl)]") : "bg-fg/30"}`}
                              initial={reduce ? false : { width: 0 }}
                              whileInView={{ width: `${Math.max(0.6, (v / MAX) * 100)}%` }}
                              viewport={{ once: true }}
                              transition={{ duration: 1.2, delay: 0.1 + i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                              style={reduce ? { width: `${Math.max(0.6, (v / MAX) * 100)}%` } : undefined}
                            />
                          </div>
                          <span className="mono w-16 text-right text-xs text-muted tnum"><span className="sr-only">{name}: </span>{v.toLocaleString("en")} B</span>
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SpotPanel>
      </Reveal>
    </section>
  );
}
