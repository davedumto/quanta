"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { Icon } from "@/components/icon";
import { Lattice } from "@/components/site/lattice";
import { evidenceStats, short, VAULT_CONTRACT, WASM_BYTES } from "@/lib/evidence";

const ease = [0.16, 1, 0.3, 1] as const;

const slots = [
  { id: 0, scheme: "Ed25519", note: "ops · grace only", tone: "cl" },
  { id: 1, scheme: "ML-DSA-65", note: "ops", tone: "pq" },
  { id: 2, scheme: "ML-DSA-44", note: "ops", tone: "pq" },
  { id: 3, scheme: "ML-DSA-87", note: "ops", tone: "pq" },
  { id: 4, scheme: "ML-DSA-65", note: "rotated in", tone: "pq" },
] as const;

const ticker = [
  "CAP-0087 ML-DSA host functions",
  "FIPS 204 · ML-DSA-44 / 65 / 87",
  "Soroban · Protocol 30 “Bell”",
  "139-byte canonical spend payload",
  "Per-tx cap 10 XLM · period ceiling 30 XLM / 24h",
  "Guardian veto on rotation",
  "Two-person rule for caps & key slots",
  "Passport digest anchored on-chain",
];

export function Hero() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, 0]);
  const lift = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -80]);

  const enter = (d: number) => ({
    initial: reduce ? false : { opacity: 0, y: 28, filter: "blur(8px)" },
    animate: { opacity: 1, y: 0, filter: "blur(0px)" },
    transition: { duration: 1.1, delay: d, ease },
  });

  return (
    <section ref={ref} id="top" className="relative isolate min-h-[100svh] overflow-hidden pt-28 sm:pt-32" aria-labelledby="hero-title">
      <motion.div style={{ opacity: fade }} className="absolute inset-0 -z-10">
        <Lattice className="h-full w-full" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_20%_60%,var(--ink)_10%,transparent_70%)] max-lg:bg-[linear-gradient(to_bottom,transparent_20%,var(--ink)_75%)]" />
        <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-b from-transparent to-ink" />
      </motion.div>

      <motion.div style={{ y: lift }} className="mx-auto grid max-w-[1240px] gap-14 px-5 sm:px-8 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-7">
          <motion.div {...enter(0.05)}>
            <a href="#proof" className="group inline-flex items-center gap-3 rounded-full border border-line bg-ink/60 py-1.5 pl-1.5 pr-4 text-sm text-muted backdrop-blur transition hover:border-line-2 hover:text-fg">
              <span className="rounded-full bg-pq/10 px-2.5 py-0.5 mono text-[11px] tracking-wider text-pq">STELLAR HACKS · FULL ORBIT</span>
              {evidenceStats.onChain} on-chain receipts
              <Icon name="arrow" className="size-3.5 transition group-hover:translate-x-0.5" />
            </a>
          </motion.div>

          <motion.h1 id="hero-title" {...enter(0.15)} className="display mt-8 text-[clamp(3.1rem,8.6vw,7.6rem)]">
            Treasuries<br />outlive their <span className="relative inline-block text-cl">keys<span className="absolute -right-1 top-[0.08em] translate-x-full mono text-[0.13em] font-normal tracking-wider text-cl/80 max-sm:hidden">ED25519</span></span><span className="text-pq">.</span>
          </motion.h1>

          <motion.p {...enter(0.3)} className="lede mt-8 max-w-[38rem] text-[1.125rem] sm:text-[1.2rem]">
            Every Stellar account signs with Ed25519, and its public key sits on the ledger for good, open to forgery once quantum computers can break it.{" "}
            <span className="text-fg">QuantaVault</span> is a Soroban custody policy that moves a treasury to{" "}
            <span className="text-pq">post-quantum ML-DSA</span> on a deadline you arm, with spend caps, a guardian veto and a timelocked key rotation.
          </motion.p>

          <motion.div {...enter(0.42)} className="mt-10 flex flex-wrap items-center gap-3">
            <a href="#console" className="btn btn-primary">Run the cutover <Icon name="arrow" /></a>
            <a href="#proof" className="btn btn-ghost"><Icon name="shield" /> Inspect the receipts</a>
          </motion.div>
        </div>

        <motion.aside {...enter(0.55)} className="lg:col-span-5 lg:pb-2 lg:pl-20 xl:pl-28" aria-label="Vault state after the recorded run">
          <div className="panel ticks overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <span className="label">Vault state · after cutover</span>
              <span className="flex items-center gap-2 rounded-full border border-pq/30 bg-pq/10 px-2.5 py-1 mono text-[11px] tracking-wider text-pq">
                <Icon name="lock" className="size-3" /> STRICT
              </span>
            </div>
            <div className="px-5 pb-4 pt-4">
              <p className="label !text-[10px]">Key slots</p>
              <ul className="mt-3 grid gap-1.5">
                {slots.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 rounded-lg border border-line bg-white/[.015] px-3 py-2">
                    <span className="pixel w-5 text-xs text-faint">{String(s.id).padStart(2, "0")}</span>
                    <span className={`size-1.5 rounded-full ${s.tone === "pq" ? "bg-pq shadow-[0_0_10px_var(--pq)]" : "bg-cl"}`} aria-hidden="true" />
                    <span className={`mono text-[13px] ${s.tone === "pq" ? "text-fg" : "text-cl"}`}>{s.scheme}</span>
                    <span className="ml-auto text-xs text-muted">{s.note}</span>
                  </li>
                ))}
              </ul>
              <p className="mono mt-3 flex justify-between text-[11px] text-muted"><span>cap 10 / tx</span><span>30 / 24h</span><span>{short(VAULT_CONTRACT, 4, 3)}</span></p>
              <p className="mt-2 text-[11px] leading-relaxed text-faint">As recorded on Testnet, 14 Dec 2026. Not a live read.</p>
            </div>
          </div>
        </motion.aside>
      </motion.div>

      <motion.dl {...enter(0.7)} className="mx-auto mt-16 grid max-w-[1240px] grid-cols-2 gap-px overflow-hidden border-y border-line bg-line px-0 sm:grid-cols-4 lg:mt-20">
        {[
          [String(evidenceStats.total), "recorded steps"],
          [String(evidenceStats.onChain), "Testnet transactions"],
          ["3", "ML-DSA security levels"],
          [WASM_BYTES.toLocaleString("en"), "bytes of WASM"],
        ].map(([n, l]) => (
          <div key={l} className="flex flex-col-reverse bg-ink px-5 py-6 sm:px-8">
            <dt className="mt-2 text-sm text-muted">{l}</dt>
            <dd className="pixel text-3xl text-fg sm:text-4xl">{n}</dd>
          </div>
        ))}
      </motion.dl>

      <div className="marquee overflow-hidden border-b border-line py-4" aria-hidden="true">
        <div className="marquee-track">
          {[...ticker, ...ticker].map((t, i) => (
            <span key={i} className="mono flex items-center gap-6 px-6 text-xs uppercase tracking-[.16em] text-faint">
              {t}<span className="text-pq/50">◇</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
