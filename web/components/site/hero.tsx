"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { Icon } from "@/components/icon";
import { Kicker } from "@/components/site/primitives";
import { evidenceStats } from "@/lib/evidence";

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

      <motion.div style={{ y: rise }} className="mx-auto flex min-h-[100svh] max-w-[1400px] flex-col justify-end px-5 pb-12 pt-28 sm:px-8 lg:pb-16">
        <div className="grid items-end gap-10 lg:grid-cols-12">
          <motion.h1 id="hero-title" {...enter(0.1)} className="display text-[clamp(4rem,11.5vw,11.5rem)] lg:col-span-8">
            Treasuries outlive their keys.
          </motion.h1>

          <div className="lg:col-span-4 lg:pb-3">
            <motion.div {...enter(0.3)}><Kicker>Post-quantum custody · Stellar</Kicker></motion.div>
            <motion.p {...enter(0.38)} className="lede mt-5 max-w-[30rem] text-[1.0625rem]">
              Every Ed25519 key on Stellar can be forged once quantum computers arrive. QuantaVault moves a Soroban treasury to{" "}
              <span className="text-pq">ML-DSA</span> on a deadline you arm, with spend caps, a guardian veto and timelocked rotation.
            </motion.p>
            <motion.div {...enter(0.46)} className="mt-8 flex flex-wrap items-center gap-3">
              <a href="#console" className="btn btn-glow">Cross the deadline <Icon name="arrow" /></a>
              <a href="#proof" className="btn btn-ghost">{evidenceStats.onChain} Testnet receipts</a>
            </motion.div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
