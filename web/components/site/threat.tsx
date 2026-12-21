"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import type { MotionValue } from "motion/react";
import { useRef } from "react";
import { HexWall } from "@/components/site/hexwall";

const STATEMENT =
  "Every G-address is a public key, written to the ledger forever. An attacker only has to read it once and wait.";
const words = STATEMENT.split(" ");

function Word({ word, i, progress }: { word: string; i: number; progress: MotionValue<number> }) {
  const color = useTransform(progress, [i / words.length, (i + 1) / words.length], ["rgb(233 237 241 / .16)", "rgb(233 237 241 / 1)"]);
  return <motion.span style={{ color }}>{word} </motion.span>;
}

/** One pinned screen: the statement lights up as you scroll, and your pointer is the attacker reading the wall. */
export function Threat() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.4", "end 1.05"] });
  return (
    <section ref={ref} id="threat" className="relative h-[180svh] bg-black motion-reduce:h-auto" aria-labelledby="threat-title">
      <div className="sticky top-0 flex h-[100svh] items-center overflow-hidden border-t border-line">
        <HexWall className="absolute inset-0 h-full w-full" />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgb(0_0_0/.92)_0%,rgb(0_0_0/.72)_45%,transparent_78%)] max-sm:bg-black/75" aria-hidden="true" />
        <h2 id="threat-title" className="h2 pointer-events-none relative mx-auto w-full max-w-[1400px] px-5 text-[clamp(3rem,min(7.4vw,12.5svh),7.5rem)] sm:px-8">
          <span className="block max-w-[15ch]">
            {reduce ? STATEMENT : words.map((w, i) => <Word key={i} word={w} i={i} progress={scrollYProgress} />)}
          </span>
        </h2>
      </div>
    </section>
  );
}
