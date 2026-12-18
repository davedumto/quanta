"use client";

import { motion, useScroll, useTransform } from "motion/react";
import { ChromeArcs } from "@/components/ui/chrome-arcs";

/**
 * Site-wide background: Chrome Arcs fixed behind every section.
 * Full strength behind the hero and the footer; in between a dark scrim fades in,
 * so the arcs settle into a faint texture behind the reading sections.
 * The shader runs calmer than its defaults so the streaks never flash past text.
 * Decorative only, so it is hidden from assistive tech.
 */
export function SiteBackground() {
  const { scrollY } = useScroll();
  // 0 at the top, 0.92 once the hero has scrolled by, and back to 0 as the footer
  // (the last viewport of the page) comes into view: the arcs bookend the page.
  const dim = useTransform(scrollY, (y) => {
    if (typeof window === "undefined") return 0;
    const vh = window.innerHeight;
    const end = document.documentElement.scrollHeight - vh;
    const clamp = (v: number) => Math.min(Math.max(v, 0), 1);
    const leaveHero = clamp((y - vh * 0.25) / (vh * 0.75));
    const reachFooter = clamp((end - y) / (vh * 0.8));
    return Math.min(leaveHero, reachFooter) * 0.92;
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
