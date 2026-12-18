"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { Kicker } from "@/components/site/primitives";

/**
 * Full-bleed photography band (Tempo-style): one real photograph, a slow scroll
 * parallax, and a single line of copy over it. The image is self-hosted.
 */
export function PhotoBand() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["-8%", "8%"]);
  const scale = useTransform(scrollYProgress, [0, 0.5, 1], [1.14, 1.06, 1.14]);

  return (
    <section ref={ref} className="relative px-3 pt-24 sm:px-5 sm:pt-32" aria-labelledby="band-title">
      <div className="relative mx-auto h-[min(82vh,760px)] min-h-[480px] max-w-[1480px] overflow-hidden rounded-[22px] border border-line">
        <motion.img
          src="/media/band-cables.jpg"
          alt="Blue network cables running into a server rack"
          width={2400}
          height={1600}
          loading="lazy"
          decoding="async"
          style={reduce ? undefined : { y, scale }}
          className="absolute inset-0 h-full w-full object-cover"
        />
        {/* Only enough shade to keep the copy legible; the cables stay lit */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#05070a]/90 via-[#05070a]/25 to-transparent" aria-hidden="true" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#05070a]/55 via-transparent to-transparent" aria-hidden="true" />

        <div className="absolute inset-x-0 top-0 flex items-center justify-between p-5 sm:p-7">
          <span className="mono flex items-center gap-2 rounded-full border border-white/15 bg-black/30 px-3 py-1.5 text-[10px] tracking-[.18em] text-white/80 backdrop-blur-md">
            <span className="beacon" aria-hidden="true" /> STELLAR TESTNET · PROTOCOL 30
          </span>
          <span className="mono hidden text-[10px] tracking-[.18em] text-white/60 sm:block">KEY TTL · 30 DAYS</span>
        </div>

        <div className="absolute inset-x-0 bottom-0 grid gap-6 p-6 sm:p-10 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <Kicker>Long-lived custody</Kicker>
            <h2 id="band-title" className="h2 mt-5 text-[clamp(2rem,4.6vw,3.9rem)] text-white">
              Keys rotate in years.<br />Treasuries are held for <span className="serif text-pq">decades</span>.
            </h2>
          </div>
          <p className="lede text-[1.0625rem] text-white/75 lg:col-span-4">
            The infrastructure under a treasury gets replaced. Its signature scheme should be replaceable too, on a schedule the treasury controls.
          </p>
        </div>

        <p className="mono absolute bottom-3 right-4 text-[9px] text-white/45">
          Photo: Scott Rodgerson / Unsplash
        </p>
      </div>
    </section>
  );
}
