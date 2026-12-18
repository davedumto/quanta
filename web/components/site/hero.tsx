"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { Icon } from "@/components/icon";
import { Kicker } from "@/components/site/primitives";
import { Lattice } from "@/components/site/lattice";
import { evidenceStats } from "@/lib/evidence";

const ease = [0.16, 1, 0.3, 1] as const;

export function Hero() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const drift = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 120]);
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, reduce ? 1 : 0.2]);

  const enter = (d: number) => ({
    initial: reduce ? false : { opacity: 0, y: 40 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 1.1, delay: d, ease },
  });

  return (
    <section ref={ref} id="top" className="relative isolate min-h-[100svh] overflow-hidden" aria-labelledby="hero-title">
      {/* The lattice sits top right on wide screens and fills the top on phones. */}
      <motion.div style={{ y: drift, opacity: fade }} className="absolute inset-x-0 top-0 -z-10 h-[46svh] lg:bottom-[34%] lg:left-[48%] lg:right-[2%] lg:top-[6%] lg:h-auto">
        <Lattice className="size-full" />
      </motion.div>

      <div className="mx-auto flex min-h-[100svh] max-w-[1400px] flex-col justify-end px-5 pb-12 pt-28 sm:px-8 lg:pb-16">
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
      </div>
    </section>
  );
}
