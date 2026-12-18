"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import { REPO_URL } from "@/lib/evidence";

const links = [
  { href: "#threat", label: "Threat" },
  { href: "#policy", label: "Policy" },
  { href: "#console", label: "Console" },
  { href: "#lifecycle", label: "Lifecycle" },
  { href: "#proof", label: "Proof" },
  { href: "#passport", label: "Passport" },
];

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState("");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const sections = links.map((l) => document.querySelector(l.href)).filter(Boolean) as Element[];
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setActive("#" + e.target.id);
    }, { rootMargin: "-45% 0px -50% 0px" });
    sections.forEach((s) => io.observe(s));
    return () => { window.removeEventListener("scroll", onScroll); io.disconnect(); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5">
      <nav aria-label="Primary"
        className={`mx-auto flex h-14 max-w-[1240px] items-center justify-between rounded-2xl border px-3 pl-4 transition-all duration-500 ${
          scrolled || open ? "border-line bg-ink/75 shadow-[0_20px_60px_-30px_rgba(0,0,0,.9)] backdrop-blur-xl" : "border-transparent"}`}>
        <a href="#top" className="flex items-center gap-2.5" aria-label="QuantaVault, back to top">
          <span className="grid size-8 place-items-center rounded-lg border border-line-2 bg-ink-3 text-pq">
            <Icon name="logo" className="size-[18px]" />
          </span>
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
          <a href="#console" className="btn btn-primary !h-9 !px-4 !text-[13px]">Launch console</a>
          <button type="button" className="grid size-9 place-items-center rounded-lg border border-line lg:hidden"
            aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((v) => !v)}>
            {open ? <Icon name="x" className="size-4" /> : <span className="flex flex-col gap-1" aria-hidden="true"><i className="block h-px w-4 bg-fg" /><i className="block h-px w-4 bg-fg" /></span>}
          </button>
        </div>
      </nav>
      {open && (
        <div id="mobile-menu" className="panel mx-auto mt-2 max-w-[1240px] p-2 lg:hidden">
          <ul className="grid">
            {links.map((l, i) => (
              <li key={l.href}>
                <a href={l.href} onClick={() => setOpen(false)} className="flex items-center justify-between rounded-xl px-4 py-3.5 text-lg hover:bg-white/5">
                  {l.label}<span className="mono text-[10px] text-faint">0{i + 1}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </header>
  );
}
