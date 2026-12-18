"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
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
    <div className="relative grid gap-8 lg:grid-cols-12 lg:gap-10">
      <div className="lg:col-span-8">
        <Reveal className="flex items-center gap-4">
          <Kicker index={index}>{kicker}</Kicker>
          <span className="h-px flex-1 bg-gradient-to-r from-pq/40 via-line-2 to-transparent" aria-hidden="true" />
        </Reveal>
        <Reveal delay={0.05}><h2 id={id} className="h2 mt-7 text-[clamp(2.2rem,5.2vw,4.4rem)]">{title}</h2></Reveal>
      </div>
      <div className="flex flex-col justify-between gap-6 lg:col-span-4">
        <Reveal className="hidden lg:block" y={8}>
          <p className="pixel text-glow select-none text-right text-[clamp(5rem,9vw,8.5rem)] leading-[.8] text-pq/25" aria-hidden="true">{index}</p>
        </Reveal>
        {children && <Reveal delay={0.12}><div className="lede border-l border-pq/30 pl-5 text-[1.0625rem]">{children}</div></Reveal>}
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

const GLYPHS = "▓▒░<>/\\|{}[]#$%&*+=01ABCDEFΣΛΞΨΩ";

/** Text that decrypts itself into place when it scrolls into view. */
export function Scramble({ text, className = "", speed = 28 }: { text: string; className?: string; speed?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [out, setOut] = useState(text);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      let frame = 0;
      const total = text.length + 8;
      timer = setInterval(() => {
        frame += 1;
        setOut(text.split("").map((ch, i) => {
          if (ch === " " || i < frame - 8) return ch;
          return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        }).join(""));
        if (frame >= total && timer) { clearInterval(timer); setOut(text); }
      }, speed);
    }, { threshold: 0.6 });
    io.observe(el);
    return () => { io.disconnect(); if (timer) clearInterval(timer); };
  }, [text, speed]);
  return <span ref={ref} className={className}><span className="sr-only">{text}</span><span aria-hidden="true">{out}</span></span>;
}

/** Monad-style bracketed mono kicker: { 01 · THE THREAT } */
export function Kicker({ children, index, className = "" }: { children: string; index?: string; className?: string }) {
  return (
    <p className={`font-label inline-flex shrink-0 items-center gap-2 text-[11px] uppercase tracking-[.16em] text-pq ${className}`}>
      <span className="text-pq/60">{"{"}</span>
      {index && <><span className="text-fg/70">{index}</span><span className="text-pq/50">·</span></>}
      <Scramble text={children} />
      <span className="text-pq/60">{"}"}</span>
    </p>
  );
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

/** Holographic card: tilts toward the pointer with a moving iridescent sheen. */
export function Holo({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  function move(e: PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    el.style.setProperty("--px", `${px * 100}%`);
    el.style.setProperty("--py", `${py * 100}%`);
    el.style.setProperty("--rx", `${(0.5 - py) * 9}deg`);
    el.style.setProperty("--ry", `${(px - 0.5) * 11}deg`);
  }
  function leave() {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  }
  return (
    <div className="[perspective:1200px]">
      <div ref={ref} onPointerMove={move} onPointerLeave={leave} className={`holo ${className}`}>{children}</div>
    </div>
  );
}
