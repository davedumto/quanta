"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { Icon } from "@/components/icon";
import { CountUp, Kicker } from "@/components/site/primitives";
import { evidenceStats, WASM_BYTES } from "@/lib/evidence";

const ease = [0.16, 1, 0.3, 1] as const;

const stats: { label: string; value: number; unit?: string }[] = [
  { label: "On-chain receipts", value: evidenceStats.onChain },
  { label: "Recorded steps", value: evidenceStats.total },
  { label: "ML-DSA levels", value: 3 },
  { label: "Contract size", value: WASM_BYTES, unit: "B" },
];

const ticker = [
  "Stellar", "Soroban", "Protocol 30 “Bell”", "CAP-0087", "FIPS 204", "ML-DSA-44", "ML-DSA-65", "ML-DSA-87",
  "Guardian veto", "Two-person rule", "Timelocked rotation", "Anchored passport",
];

export function Hero() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const fade = useTransform(scrollYProgress, [0, 0.7], [1, 0]);
  const sink = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 140]);
  const rise = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -60]);

  const enter = (d: number) => ({
    initial: reduce ? false : { opacity: 0, y: 26, filter: "blur(10px)" },
    animate: { opacity: 1, y: 0, filter: "blur(0px)" },
    transition: { duration: 1.2, delay: d, ease },
  });

  return (
    <section ref={ref} id="top" className="relative isolate flex min-h-[100svh] flex-col overflow-hidden" aria-labelledby="hero-title">
      <div className="relative flex min-h-[100svh] flex-1 flex-col justify-center pb-10 lg:min-h-0">
        {/* Dark halo so the copy keeps its contrast where it crosses a bright streak. */}
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_55%_42%_at_50%_50%,rgb(5_7_10/.72),transparent_75%)] max-sm:bg-[radial-gradient(ellipse_95%_45%_at_50%_45%,rgb(5_7_10/.75),transparent_80%)]" aria-hidden="true" />
        {/* Copy */}
        <motion.div style={{ y: rise }} className="mx-auto flex max-w-[1100px] flex-col items-center px-5 pt-24 text-center">
          <motion.div {...enter(0.05)}><Kicker>Post-quantum custody on Stellar</Kicker></motion.div>

          <motion.h1 id="hero-title" {...enter(0.15)} className="display text-glow mt-7 text-[clamp(2.9rem,7.4vw,6rem)]">
            Treasuries outlive<br />their <span className="serif glitch text-cl" data-text="keys">keys</span><span className="text-pq">.</span>
          </motion.h1>

          <motion.p {...enter(0.3)} className="lede mt-7 max-w-[40rem] text-[1.0625rem] sm:text-[1.15rem]">
            Every Ed25519 key on Stellar can be forged once quantum computers arrive.{" "}
            <span className="text-fg">QuantaVault</span> moves a Soroban treasury to{" "}
            <span className="grad-plasma font-medium">ML-DSA</span> on a deadline you arm, with spend caps, a guardian veto and timelocked rotation.
          </motion.p>

          <motion.div {...enter(0.42)} className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <a href="#console" className="btn btn-glow">Cross the deadline <Icon name="arrow" /></a>
            <a href="#proof" className="btn btn-ghost backdrop-blur-md"><Icon name="shield" /> {evidenceStats.onChain} Testnet receipts</a>
          </motion.div>
        </motion.div>
      </div>

      {/* Stat rail */}
      <motion.dl {...enter(0.6)} className="relative mx-auto grid w-full max-w-[1240px] grid-cols-2 border-y border-line bg-ink/85 backdrop-blur-md lg:grid-cols-4">
        {stats.map((s, i) => (
          <div key={s.label} className={`flex flex-col-reverse px-6 py-7 sm:px-8 ${i % 2 ? "border-l border-line" : ""} ${i === 2 ? "max-lg:border-t lg:border-l" : ""} ${i === 3 ? "max-lg:border-t" : ""}`}>
            <dt className="mono mt-3 text-[11px] uppercase tracking-[.18em] text-muted">{s.label}</dt>
            <dd className="pixel text-glow text-5xl text-fg sm:text-6xl">
              <CountUp value={s.value} />{s.unit && <span className="font-label ml-2 text-sm text-muted">{s.unit}</span>}
            </dd>
          </div>
        ))}
      </motion.dl>

      <div className="marquee overflow-hidden border-b border-line py-5" aria-hidden="true">
        <div className="marquee-track">
          {[...ticker, ...ticker].map((t, i) => (
            <span key={i} className="flex items-center gap-8 px-8 text-sm font-medium tracking-tight text-faint">
              {t}<span className="text-pq/50">✦</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
