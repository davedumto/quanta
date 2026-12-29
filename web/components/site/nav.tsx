"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import { REPO_URL } from "@/lib/evidence";

/** Vertex EV Hub's menu easing. */
const blade = [0.22, 1, 0.36, 1] as const;

const links = [
  { href: "#threat", label: "Threat" },
  { href: "#vault", label: "Vault" },
  { href: "#proof", label: "Proof" },
];

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("");

  useEffect(() => {
    // Active section = the last one whose top has passed the middle of the viewport.
    // Recomputed on every scroll/resize, so jumps and layout shifts can't leave it stale.
    let raf = 0;
    const update = () => {
      raf = 0;
      setScrolled(window.scrollY > 24);
      const mid = window.innerHeight * 0.5;
      let current = "";
      for (const l of links) {
        const el = document.querySelector(l.href);
        if (el && el.getBoundingClientRect().top <= mid) current = l.href;
      }
      setActive(current);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  // Freeze page scroll behind the open menu (as in Vertex EV Hub's header).
  useEffect(() => {
    if (!open) return;
    document.documentElement.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    // The menu is hidden from the lg breakpoint up; close it there so the lock is released.
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onDesktop = () => desktop.matches && setOpen(false);
    window.addEventListener("keydown", onKey);
    desktop.addEventListener("change", onDesktop);
    window.addEventListener("resize", onDesktop);
    onDesktop();
    return () => {
      document.documentElement.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      desktop.removeEventListener("change", onDesktop);
      window.removeEventListener("resize", onDesktop);
    };
  }, [open]);

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5">
      <nav aria-label="Primary"
        className={`mx-auto flex h-14 max-w-[1240px] items-center justify-between rounded-2xl border px-3 pl-4 transition-all duration-500 ${
          scrolled || open ? "border-line bg-ink/75 shadow-[0_20px_60px_-30px_rgba(0,0,0,.9)] backdrop-blur-xl" : "border-transparent"}`}>
        <a href="#top" className="flex items-center gap-2.5" aria-label="QuantaVault, back to top">
          <Image src="/logo-128.png" alt="" width={32} height={32} className="rounded-lg" />
          <span className="text-[15px] font-semibold tracking-tight">Quanta<span className="text-muted">Vault</span></span>
        </a>

        <ul className="hidden items-center gap-1 lg:flex">
          {links.map((l) => (
            <li key={l.href}>
              <a href={l.href} aria-current={active === l.href ? "true" : undefined}
                className={`relative rounded-lg px-3 py-2 text-sm transition ${active === l.href ? "text-fg" : "text-muted hover:text-fg"}`}>
                {l.label}
                {active === l.href && <span className="absolute inset-x-3 -bottom-px h-px bg-pq" aria-hidden="true" />}
              </a>
            </li>
          ))}
          <li>
            <Link href="/demo" className="relative rounded-lg px-3 py-2 text-sm text-muted transition hover:text-fg">Demo</Link>
          </li>
        </ul>

        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-2 rounded-full border border-line px-3 py-1.5 sm:flex">
            <span className="beacon" aria-hidden="true" />
            <span className="mono text-[11px] tracking-wider text-muted">TESTNET · P30</span>
          </span>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer"
            className="hidden size-9 place-items-center rounded-lg border border-line text-muted transition hover:border-line-2 hover:text-fg sm:grid"
            aria-label="Source code on GitHub (opens in a new tab)">
            <Icon name="github" className="size-4" />
          </a>
          <Link href="/app" className="btn btn-primary !h-9 !px-4 !text-[13px]">Open the app</Link>
          <button type="button" className="relative inline-flex size-10 items-center justify-center rounded-full border border-line text-fg lg:hidden"
            aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((v) => !v)}>
            <motion.span className="absolute h-px w-4 bg-current" aria-hidden="true"
              animate={open ? { rotate: 45, y: 0 } : { rotate: 0, y: -4 }} transition={{ duration: 0.35, ease: blade }} />
            <motion.span className="absolute h-px w-4 bg-current" aria-hidden="true"
              animate={open ? { rotate: -45, y: 0 } : { rotate: 0, y: 4 }} transition={{ duration: 0.35, ease: blade }} />
          </button>
        </div>
      </nav>
      <AnimatePresence>
        {open && (
          <motion.div id="mobile-menu" key="menu"
            initial={{ clipPath: "inset(0 0 100% 0)" }}
            animate={{ clipPath: "inset(0 0 0% 0)" }}
            exit={{ clipPath: "inset(0 0 100% 0)", transition: { duration: 0.45, ease: [0.76, 0, 0.24, 1], delay: 0.1 } }}
            transition={{ duration: 0.6, ease: [0.76, 0, 0.24, 1] }}
            className="fixed inset-x-0 bottom-0 top-0 -z-10 bg-ink pt-[84px] lg:hidden">
            <div className="mx-auto flex h-full max-w-[1240px] flex-col justify-between px-5 pb-10 pt-4 sm:px-8">
              <motion.ul initial="hidden" animate="show" exit="hidden"
                variants={{
                  show: { transition: { staggerChildren: 0.07, delayChildren: 0.2 } },
                  hidden: { transition: { staggerChildren: 0.03, staggerDirection: -1 } },
                }}>
                {links.map((l, i) => (
                  <li key={l.href} className="overflow-hidden border-b border-line">
                    <motion.div variants={{
                      hidden: { y: "100%", opacity: 0, transition: { duration: 0.25, ease: blade } },
                      show: { y: "0%", opacity: 1, transition: { duration: 0.7, ease: blade } },
                    }}>
                      <a href={l.href} onClick={() => setOpen(false)} aria-current={active === l.href ? "true" : undefined}
                        className="flex items-baseline justify-between py-4 text-3xl font-medium tracking-tight aria-[current=true]:text-pq">
                        {l.label}
                        <span className="mono text-xs text-muted">0{i + 1}</span>
                      </a>
                    </motion.div>
                  </li>
                ))}
                <li className="overflow-hidden border-b border-line">
                  <Link href="/demo" onClick={() => setOpen(false)}
                    className="flex items-baseline justify-between py-4 text-3xl font-medium tracking-tight">
                    Demo
                    <span className="mono text-xs text-muted">0{links.length + 1}</span>
                  </Link>
                </li>
              </motion.ul>
              <div className="space-y-3">
                <motion.div
                  initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.45, duration: 0.6, ease: blade } }} exit={{ opacity: 0 }}>
                  <Link href="/app" onClick={() => setOpen(false)}
                    className="flex items-center justify-between rounded-2xl border border-dashed border-line-2 p-5">
                    <span>
                      <span className="flex items-center gap-2 text-sm text-muted"><span className="beacon" aria-hidden="true" />Testnet · Protocol 30</span>
                      <span className="text-lg font-medium">Open the app</span>
                    </span>
                    <Icon name="arrow" className="size-5 text-pq" />
                  </Link>
                </motion.div>
                <motion.a href={REPO_URL} target="_blank" rel="noopener noreferrer"
                  initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.55, duration: 0.6, ease: blade } }} exit={{ opacity: 0 }}
                  className="flex items-center justify-between rounded-2xl border border-line bg-ink-3 p-5">
                  <span>
                    <span className="block text-sm text-muted">Source and evidence</span>
                    <span className="text-lg font-medium">Read the contract<span className="sr-only"> (opens in a new tab)</span></span>
                  </span>
                  <Icon name="external" className="size-5 text-pq" />
                </motion.a>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
