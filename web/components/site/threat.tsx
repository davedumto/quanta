"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import type { MotionValue } from "motion/react";
import { useRef } from "react";
import { HexWall } from "@/components/site/hexwall";
import { Reveal, SectionHead } from "@/components/site/primitives";

const STATEMENT =
  "Every G-address is a public key, written to the ledger forever. An attacker only has to read it once and wait.";

const threats: { n: string; title: string; body: string; note: string }[] = [
  {
    n: "01",
    title: "Harvest now, forge later",
    body: "Once an account holds funds, its Ed25519 key is readable by anyone, in every archive, indefinitely.",
    note: "Exposure · every funded account",
  },
  {
    n: "02",
    title: "Shor’s algorithm forges",
    body: "A large enough quantum computer solves the elliptic-curve discrete log. Then an attacker can sign as any Ed25519 key it has seen.",
    note: "Breaks · Ed25519 discrete log",
  },
  {
    n: "03",
    title: "Treasuries can’t move overnight",
    body: "DAOs, anchors and funds hold keys for years. Migration needs a deadline enforced on-chain, not a reminder in a runbook.",
    note: "Answer · a cutover the owner arms",
  },
];

const sizes = [
  { scheme: "Ed25519", pk: 32, sig: 64, tone: "cl", note: "classical" },
  { scheme: "ML-DSA-44", pk: 1312, sig: 2420, tone: "pq", note: "NIST level 2" },
  { scheme: "ML-DSA-65", pk: 1952, sig: 3309, tone: "pq", note: "NIST level 3" },
  { scheme: "ML-DSA-87", pk: 2592, sig: 4627, tone: "pq", note: "NIST level 5" },
] as const;
const MAX = 4627;

function Word({ word, i, total, progress }: { word: string; i: number; total: number; progress: MotionValue<number> }) {
  const start = i / total, end = start + 1 / total;
  const color = useTransform(progress, [start, end], ["rgb(233 237 241 / .16)", "rgb(233 237 241 / 1)"]);
  return <motion.span style={{ color }}>{word} </motion.span>;
}

/** A statement that lights up word by word as it crosses the viewport. */
function Statement() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.45"] });
  const words = STATEMENT.split(" ");
  return (
    <p ref={ref} className="h2 max-w-[18ch] text-[clamp(2.4rem,5.6vw,5.25rem)] lg:max-w-[20ch]">
      {reduce ? STATEMENT : words.map((w, i) => <Word key={i} word={w} i={i} total={words.length} progress={scrollYProgress} />)}
    </p>
  );
}

export function Threat() {
  const reduce = useReducedMotion();
  return (
    <section id="threat" className="relative mx-auto max-w-[1400px] px-5 py-28 sm:px-8 sm:py-40" aria-labelledby="threat-title">
      <SectionHead id="threat-title" index="01" kicker="The threat" title="Every signature on Stellar has a shelf life.">
        Treasury keys tend to outlast the security assumptions behind them. Quantum-safe signatures are already standardised as FIPS 204, and Protocol 30 brings ML-DSA verification to Soroban through CAP-0087. What’s missing is a safe way for a treasury to switch.
      </SectionHead>

      {/* Full-bleed band: public-key hex as it sits on the ledger, with a scan beam reading it. */}
      <div className="relative left-1/2 mt-24 w-screen -translate-x-1/2 overflow-hidden border-y border-line bg-black sm:mt-32">
        <HexWall className="absolute inset-0 h-full w-full [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]" />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#000_0%,rgb(0_0_0/.7)_38%,transparent_70%)]" aria-hidden="true" />
        <div className="relative mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-32">
          <p className="font-label mb-10 flex items-center gap-2 text-[11px] uppercase tracking-[.2em] text-cl">
            <span className="size-1.5 animate-pulse rounded-full bg-cl" aria-hidden="true" /> Harvest now · forge later
          </p>
          <Statement />
        </div>
      </div>

      <ol className="mt-20 border-t border-line sm:mt-24">
        {threats.map((t, i) => (
          <Reveal as="li" key={t.n} delay={i * 0.05} className="grid gap-4 border-b border-line py-10 lg:grid-cols-12 lg:gap-10">
            <span className="font-label text-xs text-faint lg:col-span-1 lg:pt-2">{t.n}</span>
            <h3 className="h3 text-[clamp(1.9rem,3.4vw,3rem)] lg:col-span-5">{t.title}</h3>
            <div className="lg:col-span-6 lg:pt-1">
              <p className="max-w-xl text-[1.0625rem] leading-relaxed text-fg/80">{t.body}</p>
              <p className="font-label mt-5 text-[11px] uppercase tracking-[.14em] text-muted">{t.note}</p>
            </div>
          </Reveal>
        ))}
      </ol>

      <div className="mt-28 grid gap-12 sm:mt-36 lg:grid-cols-12 lg:gap-10">
        <Reveal className="lg:col-span-5">
          <p className="eyebrow">The on-chain cost of quantum safety</p>
          <p className="pixel mt-8 text-[clamp(7rem,16vw,15rem)] text-pq">72×</p>
          <p className="mt-6 max-w-md text-[1.0625rem] leading-relaxed text-fg/80">
            Larger signatures, still within one Soroban call. The vault checks each key’s exact byte length when the slot is added, and verifies with the host’s native ML-DSA functions, not WASM-side crypto.
          </p>
          <div className="mt-6 flex gap-5 text-sm text-muted">
            <span className="flex items-center gap-2"><i className="h-2 w-5 bg-fg/30" aria-hidden="true" />Public key</span>
            <span className="flex items-center gap-2"><i className="h-2 w-5 bg-pq" aria-hidden="true" />Signature</span>
          </div>
        </Reveal>
        <Reveal className="lg:col-span-7 lg:pt-16" delay={0.08}>
          <table className="w-full text-left">
            <caption className="sr-only">Public key and signature sizes in bytes</caption>
            <thead className="sr-only"><tr><th>Scheme</th><th>Sizes</th></tr></thead>
            <tbody>
              {sizes.map((s, i) => (
                <tr key={s.scheme} className="border-t border-line">
                  <th scope="row" className="w-32 py-6 pr-4 align-top font-normal sm:w-44">
                    <span className={`h3 block text-xl ${s.tone === "pq" ? "text-fg" : "text-cl"}`}>{s.scheme}</span>
                    <span className="font-label text-[10px] uppercase tracking-[.14em] text-faint">{s.note}</span>
                  </th>
                  <td className="space-y-2 py-6">
                    {([["pk", s.pk, "Public key"], ["sig", s.sig, "Signature"]] as const).map(([k, v, name]) => (
                      <div key={k} className="flex items-center gap-3">
                        <div className="relative h-2 flex-1 bg-white/[.04]">
                          <motion.div
                            className={`absolute inset-y-0 left-0 ${k === "sig" ? (s.tone === "pq" ? "bg-pq" : "bg-cl") : "bg-fg/30"}`}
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
        </Reveal>
      </div>
    </section>
  );
}
