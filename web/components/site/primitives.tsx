"use client";

import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import type { ReactNode, PointerEvent, ElementType } from "react";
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
      initial={reduce ? false : { opacity: 0, y, filter: "blur(6px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "0px 0px -12% 0px" }}
      transition={{ duration: 0.9, delay, ease }}
    >
      {children}
    </Tag>
  );
}

export function SectionHead({ index, kicker, title, children, id }: {
  index: string; kicker: string; title: ReactNode; children?: ReactNode; id: string;
}) {
  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
      <Reveal className="lg:col-span-4">
        <div className="flex items-center gap-3">
          <span className="pixel text-pq text-sm">{index}</span>
          <span className="h-px w-10 bg-line-2" aria-hidden="true" />
          <span className="label">{kicker}</span>
        </div>
      </Reveal>
      <div className="lg:col-span-8">
        <Reveal delay={0.05}><h2 id={id} className="h2 text-[clamp(2.1rem,4.6vw,4rem)]">{title}</h2></Reveal>
        {children && <Reveal delay={0.12}><div className="lede mt-6 max-w-2xl text-[1.0625rem]">{children}</div></Reveal>}
      </div>
    </div>
  );
}

/** Panel that tracks the pointer for a soft spotlight. */
export function SpotPanel({ children, className = "", as = "div" }: { children: ReactNode; className?: string; as?: "div" | "article" | "li" }) {
  const Tag = as as ElementType;
  function move(e: PointerEvent<HTMLElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  }
  return <Tag onPointerMove={move} className={`panel ticks spot ${className}`}>{children}</Tag>;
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
