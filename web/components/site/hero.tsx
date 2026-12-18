"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { Icon } from "@/components/icon";
import { Kicker } from "@/components/site/primitives";
import { evidenceStats, WASM_BYTES } from "@/lib/evidence";

const ease = [0.16, 1, 0.3, 1] as const;

export function Hero() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const rise = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -60]);

  const enter = (d: number) => ({
    initial: reduce ? false : { opacity: 0, y: 40 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 1.1, delay: d, ease },
  });

  return (
    <section ref={ref} id="top" className="relative isolate min-h-[100svh] overflow-hidden" aria-labelledby="hero-title">
      {/* A dark halo behind the copy so it keeps its contrast where it crosses a bright arc. */}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_70%_55%_at_20%_85%,rgb(5_7_10/.8),transparent_70%)]" aria-hidden="true" />

      <motion.div style={{ y: rise }} className="mx-auto flex min-h-[100svh] max-w-[1400px] flex-col justify-end px-5 pb-10 pt-28 sm:px-8 lg:pb-16">
        <div className="grid items-end gap-10 lg:grid-cols-12">
          <motion.h1 id="hero-title" {...enter(0.1)} className="display text-[clamp(4rem,11.5vw,11.5rem)] lg:col-span-8">
            Treasuries outlive their <span className="text-cl">keys.</span>
          </motion.h1>

          <div className="lg:col-span-4 lg:pb-3">
            <motion.div {...enter(0.3)}><Kicker>Post-quantum custody · Stellar</Kicker></motion.div>
            <motion.p {...enter(0.38)} className="lede mt-5 max-w-[30rem] text-[1.0625rem]">
              Every <span className="text-cl">Ed25519</span> key on Stellar can be forged once quantum computers arrive. QuantaVault moves a Soroban treasury to{" "}
              <span className="text-pq">ML-DSA</span> on a deadline you arm, with spend caps, a guardian veto and timelocked rotation.
            </motion.p>
            <motion.div {...enter(0.46)} className="mt-8 flex flex-wrap items-center gap-3">
              <a href="#console" className="btn btn-glow">Cross the deadline <Icon name="arrow" /></a>
              <a href="#proof" className="btn btn-ghost">{evidenceStats.onChain} Testnet receipts</a>
            </motion.div>
          </div>
        </div>

        <motion.dl {...enter(0.6)} className="mt-14 grid grid-cols-2 border-t border-line-2 sm:grid-cols-4">
          {([
            [evidenceStats.onChain.toString(), "On-chain receipts"],
            [evidenceStats.total.toString(), "Recorded steps"],
            ["44 · 65 · 87", "ML-DSA levels"],
            [`${WASM_BYTES.toLocaleString("en")} B`, "Contract size"],
          ] as const).map(([v, l]) => (
            <div key={l} className="flex flex-col-reverse pt-5 pr-4">
              <dt className="font-label mt-1 text-[10px] uppercase tracking-[.14em] text-muted">{l}</dt>
              <dd className="pixel text-[1.75rem] text-fg">{v}</dd>
            </div>
          ))}
        </motion.dl>
      </motion.div>
    </section>
  );
}
