"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { ReactNode, ElementType } from "react";
import { Icon } from "@/components/icon";

const ease = [0.16, 1, 0.3, 1] as const;

export function Reveal({ children, delay = 0, y = 24, className, as = "div" }: {
  children: ReactNode; delay?: number; y?: number; className?: string; as?: "div" | "li" | "section" | "article";
}) {
  const reduce = useReducedMotion();
  const Tag = motion[as] as ElementType;
  return (
    <Tag
      className={className}
      initial={reduce ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -12% 0px" }}
      transition={{ duration: 0.9, delay, ease }}
    >
      {children}
    </Tag>
  );
}

/**
 * Section opener: a hairline rule, a small eyebrow with the section number on
 * the right, then a poster-scale heading with the lede beside it.
 */
export function SectionHead({ index, kicker, title, children, id }: {
  index: string; kicker: string; title: ReactNode; children?: ReactNode; id: string;
}) {
  return (
    <div className="border-t border-line-2 pt-6">
      <Reveal className="flex items-center justify-between gap-6">
        <Kicker>{kicker}</Kicker>
        <span className="font-label text-[11px] tracking-[.16em] text-faint">{index} / 06</span>
      </Reveal>
      <div className="mt-12 grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-10">
        <Reveal className="lg:col-span-8"><h2 id={id} className="h2 text-[clamp(3rem,8vw,7.5rem)]">{title}</h2></Reveal>
        {children && <Reveal className="lg:col-span-4" delay={0.1}><div className="lede text-[1.0625rem]">{children}</div></Reveal>}
      </div>
    </div>
  );
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      setTimeout(() => setDone(false), 1600);
    } catch { /* clipboard unavailable: value stays visible for manual copy */ }
  }
  return (
    <button type="button" onClick={copy} aria-label={done ? `${label} copied` : `Copy ${label}`}
      className="inline-grid size-8 shrink-0 place-items-center rounded-lg border border-line text-muted transition hover:border-line-2 hover:text-fg">
      <Icon name={done ? "check" : "copy"} className={`size-3.5 ${done ? "text-pass" : ""}`} />
    </button>
  );
}

export function ExtLink({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer"
      className={`group inline-flex items-center gap-1.5 text-fg underline decoration-line-2 underline-offset-4 transition hover:decoration-pq ${className}`}>
      {children}
      <Icon name="external" className="size-3.5 text-muted transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-pq" />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** Small mono line with an accent dot. */
export function Kicker({ children, className = "" }: { children: string; className?: string }) {
  return <p className={`eyebrow ${className}`}>{children}</p>;
}

/** Number that counts up once when visible. */
export function CountUp({ value, className = "" }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setN(value); return; }
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / 1400);
        setN(Math.round(value * (1 - Math.pow(1 - p, 4))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.1 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [value]);
  return <span ref={ref} className={`tnum ${className}`}><span className="sr-only">{value.toLocaleString("en")}</span><span aria-hidden="true">{n.toLocaleString("en")}</span></span>;
}
