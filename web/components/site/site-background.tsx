"use client";

import { motion, useScroll, useTransform } from "motion/react";
import { ChromeArcs } from "@/components/ui/chrome-arcs";

/**
 * Site-wide background: Chrome Arcs fixed behind every section.
 * Full strength behind the hero; as the hero scrolls away a dark scrim fades in,
 * so the arcs settle into a faint texture behind the reading sections.
 * The shader runs calmer than its defaults so the streaks never flash past text.
 * Decorative only, so it is hidden from assistive tech.
 */
export function SiteBackground() {
  const { scrollY } = useScroll();
  // 0 at the top, 0.92 once roughly one viewport (the hero) has scrolled by.
  const dim = useTransform(scrollY, (y) => {
    const vh = typeof window === "undefined" ? 900 : window.innerHeight;
    return Math.min(Math.max((y - vh * 0.25) / (vh * 0.75), 0), 1) * 0.92;
  });

  return (
    <div className="pointer-events-none fixed inset-0 -z-10" aria-hidden="true">
      <ChromeArcs interactive={false} speed={0.5} intensity={0.6} label="" className="h-full w-full" />
      <div className="absolute inset-0 bg-[#05070a]/55" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_70%_at_50%_45%,transparent_40%,#05070a_100%)]" />
      <motion.div className="absolute inset-0 bg-[#05070a]" style={{ opacity: dim }} />
    </div>
  );
}
