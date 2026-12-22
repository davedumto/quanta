"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/** One place that makes every animation under /app honour the user's reduced-motion setting. */
export function AppMotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
