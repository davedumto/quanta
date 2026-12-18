"use client";

import {
  motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform,
} from "motion/react";
import { useRef, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/icon";
import { REPO_URL } from "@/lib/evidence";
import { EVIDENCE_SOURCE_URL } from "@/lib/rehearsal";

/**
 * Cinematic curtain footer, ported from StellarCade's `CinematicFooter`
 * (itself adapted from 21st.dev's "Cinematic Footer"). GSAP replaced with
 * `motion`, which this site already ships. On desktop the page lifts off a
 * fixed footer; on small screens it renders in flow so nothing is cut off.
 */

const MARQUEE = [
  "Post-quantum by deadline",
  "ML-DSA-44 · 65 · 87",
  "Two-person rule",
  "Timelocked rotation",
  "21 Testnet receipts",
  "Built on Soroban",
];

function MarqueeRun() {
  return (
    <div className="flex items-center gap-12 px-6">
      {MARQUEE.map((item, i) => (
        <span key={item} className="flex items-center gap-12">
          <span>{item}</span>
          <span className={i % 2 ? "text-violet/70" : "text-pq/70"} aria-hidden="true">✦</span>
        </span>
      ))}
    </div>
  );
}

/** A link that leans toward the pointer and springs back on leave. */
function Magnetic({ href, external, className = "", children }: {
  href: string; external?: boolean; className?: string; children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 220, damping: 14, mass: 0.6 });
  const sy = useSpring(y, { stiffness: 220, damping: 14, mass: 0.6 });
  const rotateX = useTransform(sy, (v) => -v * 0.15);
  const rotateY = useTransform(sx, (v) => v * 0.15);

  function move(e: React.PointerEvent<HTMLAnchorElement>) {
    if (reduce || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    x.set((e.clientX - r.left - r.width / 2) * 0.35);
    y.set((e.clientY - r.top - r.height / 2) * 0.35);
  }
  function leave() { x.set(0); y.set(0); }

  return (
    <motion.a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      onPointerMove={move}
      onPointerLeave={leave}
      style={{ x: sx, y: sy, rotateX, rotateY }}
      whileHover={reduce ? undefined : { scale: 1.05 }}
      className={`footer-pill group ${className}`}
    >
      {children}
      {external && <span className="sr-only"> (opens in a new tab)</span>}
    </motion.a>
  );
}

const big: { href: string; label: string; icon: IconName; external?: boolean }[] = [
  { href: "#console", label: "Open the console", icon: "arrow" },
  { href: REPO_URL, label: "Read the contract", icon: "github", external: true },
];
const small: { href: string; label: string; external?: boolean }[] = [
  { href: "#threat", label: "Threat" },
  { href: "#policy", label: "Policy" },
  { href: "#lifecycle", label: "Lifecycle" },
  { href: "#proof", label: "Proof" },
  { href: "#passport", label: "Passport" },
  { href: EVIDENCE_SOURCE_URL, label: "Evidence file", external: true },
  { href: "https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail", label: "Full Orbit", external: true },
];

export function Footer() {
  const wrapper = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress: p } = useScroll({ target: wrapper, offset: ["start end", "end end"] });

  const giantY = useTransform(p, [0, 1], ["10vh", "0vh"]);
  const giantScale = useTransform(p, [0, 1], [0.8, 1]);
  const giantOpacity = useTransform(p, [0, 1], [0, 1]);
  const headY = useTransform(p, [0.35, 1], [50, 0]);
  const headOpacity = useTransform(p, [0.35, 0.9], [0, 1]);
  const linksY = useTransform(p, [0.45, 1], [50, 0]);
  const linksOpacity = useTransform(p, [0.45, 1], [0, 1]);

  const still = reduce ?? false;

  return (
    <div
      ref={wrapper}
      className="relative w-full sm:h-[100svh]"
      style={{ clipPath: "polygon(0% 0, 100% 0%, 100% 100%, 0 100%)" }}
    >
      <footer className="relative flex min-h-[100svh] w-full flex-col justify-between overflow-hidden text-fg sm:fixed sm:bottom-0 sm:left-0 sm:h-[100svh]">
        {/* No fill of its own: the site's Chrome Arcs background returns here at full strength,
            bookending the hero. A dark halo keeps the headline and links readable over it. */}
        <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(ellipse_60%_45%_at_50%_45%,rgb(5_7_10/.7),transparent_75%)] max-sm:bg-[radial-gradient(ellipse_95%_50%_at_50%_45%,rgb(5_7_10/.75),transparent_80%)]" aria-hidden="true" />

        <motion.p
          style={still ? undefined : { y: giantY, scale: giantScale, opacity: giantOpacity }}
          className="footer-giant pointer-events-none absolute -bottom-[3vh] left-1/2 z-0 -translate-x-1/2 select-none whitespace-nowrap"
          aria-hidden="true"
        >
          QUANTAVAULT
        </motion.p>

        <div className="absolute left-0 top-12 z-10 w-full -rotate-2 scale-110 overflow-hidden border-y border-line-2 bg-ink/60 py-4 shadow-2xl backdrop-blur-md" aria-hidden="true">
          <div className="font-label flex w-max animate-[footer-marquee_40s_linear_infinite] text-xs font-bold uppercase tracking-[0.3em] text-muted md:text-sm">
            <MarqueeRun />
            <MarqueeRun />
          </div>
        </div>

        <div className="relative z-10 mx-auto mt-36 flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-6 sm:mt-20">
          <motion.h2
            style={still ? undefined : { y: headY, opacity: headOpacity }}
            className="display footer-text-glow mb-12 text-center text-[clamp(2.6rem,8vw,6.5rem)]"
          >
            Ready before <span className="serif">Q-Day</span>?
          </motion.h2>

          <motion.nav
            aria-label="Footer"
            style={still ? undefined : { y: linksY, opacity: linksOpacity }}
            className="flex w-full flex-col items-center gap-6 [perspective:800px]"
          >
            <div className="flex w-full flex-wrap justify-center gap-4">
              {big.map((b) => (
                <Magnetic key={b.label} href={b.href} external={b.external}
                  className="flex items-center gap-3 rounded-full px-8 py-4 text-sm font-bold md:px-10 md:py-5 md:text-base">
                  <Icon name={b.icon} className="size-5 text-muted transition-colors group-hover:text-pq" />
                  {b.label}
                </Magnetic>
              ))}
            </div>
            <div className="flex w-full flex-wrap justify-center gap-3 md:gap-4">
              {small.map((s) => (
                <Magnetic key={s.label} href={s.href} external={s.external}
                  className="rounded-full px-5 py-2.5 text-xs font-medium text-muted hover:text-fg md:px-6 md:py-3 md:text-sm">
                  {s.label}
                </Magnetic>
              ))}
            </div>
          </motion.nav>
        </div>

        <div className="relative z-20 flex w-full flex-col items-center justify-between gap-5 px-6 pb-8 pt-10 md:flex-row md:px-12">
          <p className="order-2 max-w-md text-center text-[10px] font-semibold uppercase leading-relaxed tracking-widest text-faint md:order-1 md:text-left md:text-xs">
            © 2026 QuantaVault · Stellar Testnet. Read-only explainer: no wallet, no transactions.
          </p>
          <div className="footer-pill order-1 flex cursor-default items-center gap-2 rounded-full px-6 py-3 md:order-2">
            {["Post-quantum", "Two-person", "On-chain"].map((t, i) => (
              <span key={t} className="flex items-center gap-2">
                {i > 0 && <span className="text-muted/40" aria-hidden="true">·</span>}
                <span className="text-[10px] font-bold uppercase tracking-widest text-muted md:text-xs">{t}</span>
              </span>
            ))}
          </div>
          <a href="#top" aria-label="Back to top"
            className="footer-pill group order-3 flex size-12 items-center justify-center rounded-full text-muted hover:text-fg">
            <svg className="size-5 transition-transform duration-300 group-hover:-translate-y-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 10l7-7m0 0l7 7m-7-7v18" />
            </svg>
          </a>
        </div>
      </footer>
    </div>
  );
}
