"use client";

import { Lottie } from "lottie-react";
import tickAnimation from "../lib/animations/tick.json";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

/**
 * Draw-in check mark shown when a line of work is Done. The animation JSON
 * is authored in this repo (see web/NOTICES.md). With reduced motion the
 * final tick is shown immediately as static text.
 */
export default function Tick() {
  const reduced = usePrefersReducedMotion();
  if (reduced) {
    return (
      <span className="app-tick" aria-hidden="true" style={{ fontSize: 20, lineHeight: 1 }}>
        ✓
      </span>
    );
  }
  return (
    <span className="app-tick" aria-hidden="true">
      <Lottie src={tickAnimation} loop={false} autoplay style={{ width: 28, height: 28 }} />
    </span>
  );
}
