"use client";

import { ChromeArcs } from "@/components/ui/chrome-arcs";

/**
 * Site-wide background: Chrome Arcs fixed behind every section, with a dark
 * scrim on top so body text keeps its contrast over the brightest streaks.
 * Decorative only, so it is hidden from assistive tech.
 */
export function SiteBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10" aria-hidden="true">
      <ChromeArcs interactive={false} label="" className="h-full w-full" />
      <div className="absolute inset-0 bg-[#05070a]/45" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_70%_at_50%_45%,transparent_40%,#05070a_100%)]" />
    </div>
  );
}
