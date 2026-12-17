"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import type { IconName } from "@/components/icon";
import { Reveal, SectionHead, SpotPanel } from "@/components/site/primitives";

type Sig = { label: string; tone: "cl" | "pq" };
const cells: Record<"grace" | "strict", Record<"under" | "over", { sigs: Sig[]; note: string; changed?: boolean }>> = {
  grace: {
    under: { sigs: [{ label: "Ops Ed25519", tone: "cl" }], note: "Day-to-day payouts keep working with today’s keys." },
    over: { sigs: [{ label: "Owner Ed25519", tone: "cl" }, { label: "ML-DSA", tone: "pq" }], note: "Large moves already need a post-quantum co-signature." },
  },
  strict: {
    under: { sigs: [{ label: "ML-DSA", tone: "pq" }], note: "Ed25519 alone is rejected. Any active, fresh ML-DSA slot signs.", changed: true },
    over: { sigs: [{ label: "Owner Ed25519", tone: "cl" }, { label: "ML-DSA", tone: "pq" }], note: "Hybrid: both must verify against the same 139-byte payload." },
  },
};

const always = [
  ["Vault binding", "payload names this contract"],
  ["Expiry", "300 s signing window"],
  ["Nonce", "single use, stored on-chain"],
  ["Period ceiling", "30 XLM per 24 h, checked first"],
  ["Key age", "ML-DSA slot ≤ 30 days old"],
];

const guards: { icon: IconName; title: string; body: string; fn: string }[] = [
  { icon: "clock", title: "One-way cutover", fn: "arm_deadline", body: "The owner arms a deadline with a minimum lead time. The guardian can cancel it until it fires. After that, Strict can’t be undone." },
  { icon: "key", title: "Two-person rule", fn: "set_caps · add_key_slot", body: "Changing caps, adding key slots or replacing the guardian needs both owner and guardian authorization." },
  { icon: "rotate", title: "Timelocked rotation", fn: "initiate_rotation", body: "Rotations wait out a timelock. The guardian can veto a hostile one, and anyone can complete it once it matures." },
  { icon: "lock", title: "No lockout", fn: "retire_key_slot", body: "In Strict mode the last active post-quantum slot can’t be retired, so the treasury can never brick itself." },
];

export function Policy() {
  const [focus, setFocus] = useState<string | null>("strict-under");

  return (
    <section id="policy" className="relative mx-auto max-w-[1240px] px-5 py-28 sm:px-8 sm:py-36" aria-labelledby="policy-title">
      <SectionHead id="policy-title" index="02" kicker="The policy" title={<>Two modes. Two tiers. <span className="text-muted">One deadline between them.</span></>}>
        The contract derives its mode from the ledger clock on every call; it never stores a flag you could flip. Before the deadline the vault runs in <b className="font-medium text-cl">Grace</b>. After it, <b className="font-medium text-pq">Strict</b>.
      </SectionHead>

      <Reveal className="mt-16">
        <div className="panel ticks overflow-hidden">
          <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-[180px_1fr_1fr]">
            <div className="hidden border-b border-line md:block" />
            {[["UnderCap", "≤ 10 XLM per tx"], ["OverCap", "> 10 XLM per tx"]].map(([t, d]) => (
              <div key={t} className="hidden border-b border-l border-line px-6 py-4 md:block">
                <p className="text-sm font-medium">{t}</p><p className="mono text-xs text-muted">{d}</p>
              </div>
            ))}

            {(["grace", "strict"] as const).map((mode) => (
              <div key={mode} className="contents">
                {mode === "strict" && (
                  <div className="relative col-span-full flex items-center gap-3 border-b border-line bg-pq/[.03] px-6 py-2.5">
                    <span className="h-px flex-1 bg-gradient-to-r from-cl/60 via-pq/60 to-pq/0" aria-hidden="true" />
                    <span className="mono flex items-center gap-2 text-[11px] tracking-[.14em] text-pq"><Icon name="clock" className="size-3.5" /> LEDGER TIME ≥ ARMED DEADLINE</span>
                    <span className="h-px flex-1 bg-gradient-to-l from-cl/60 via-pq/60 to-pq/0" aria-hidden="true" />
                  </div>
                )}
                <div className={`flex items-center gap-3 border-line px-6 py-5 md:border-b ${mode === "grace" ? "" : "md:border-b-0"}`}>
                  <span className={`size-2 rounded-full ${mode === "grace" ? "bg-cl" : "bg-pq shadow-[0_0_12px_var(--pq)]"}`} aria-hidden="true" />
                  <div>
                    <p className={`text-lg font-semibold ${mode === "grace" ? "text-cl" : "text-pq"}`}>{mode === "grace" ? "Grace" : "Strict"}</p>
                    <p className="text-xs text-muted">{mode === "grace" ? "before deadline" : "after deadline"}</p>
                  </div>
                </div>
                {(["under", "over"] as const).map((tier) => {
                  const c = cells[mode][tier];
                  const key = `${mode}-${tier}`;
                  const on = focus === key;
                  return (
                    <button type="button" key={key} onClick={() => setFocus(key)} onMouseEnter={() => setFocus(key)} aria-pressed={on}
                      className={`group relative border-t border-line px-6 py-6 text-left transition md:border-l md:border-t-0 ${mode === "grace" ? "md:border-b" : ""} ${on ? "bg-white/[.035]" : "hover:bg-white/[.02]"}`}>
                      <span className="mb-3 block text-xs text-muted md:hidden">{tier === "under" ? "UnderCap ≤ 10 XLM" : "OverCap > 10 XLM"}</span>
                      <span className="flex flex-wrap items-center gap-2">
                        {c.sigs.map((s, i) => (
                          <span key={s.label} className="contents">
                            {i > 0 && <span className="text-faint" aria-hidden="true">+</span>}
                            <span className={`mono rounded-md border px-2.5 py-1 text-[13px] ${s.tone === "pq" ? "border-pq/40 bg-pq/10 text-pq" : "border-cl/40 bg-cl/10 text-cl"}`}>{s.label}</span>
                          </span>
                        ))}
                        {c.changed && <span className="mono ml-auto rounded-full border border-pq/30 px-2 py-0.5 text-[10px] tracking-wider text-pq">CHANGES AT CUTOVER</span>}
                      </span>
                      <span className={`mt-4 block text-sm leading-relaxed transition ${on ? "text-fg" : "text-muted"}`}>{c.note}</span>
                      {on && <span className="absolute inset-y-0 left-0 w-px bg-pq" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="border-t border-line bg-ink-2/60 px-6 py-5">
            <p className="label mb-3">Enforced on every spend, before any signature is checked</p>
            <ul className="flex flex-wrap gap-2">
              {always.map(([k, v]) => (
                <li key={k} className="flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm">
                  <Icon name="check" className="size-3.5 text-pass" /><span>{k}</span><span className="text-faint">·</span><span className="text-muted">{v}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Reveal>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {guards.map((g, i) => (
          <Reveal key={g.title} delay={i * 0.06}>
            <SpotPanel className="flex h-full flex-col p-6">
              <div className="flex items-center justify-between">
                <span className="grid size-10 place-items-center rounded-xl border border-line-2 bg-ink-3 text-pq"><Icon name={g.icon} className="size-[18px]" /></span>
                <span className="pixel text-xs text-faint">0{i + 1}</span>
              </div>
              <h3 className="mt-8 text-lg font-semibold tracking-tight">{g.title}</h3>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{g.body}</p>
              <code className="mono mt-5 block border-t border-line pt-4 text-xs text-pq/90">{g.fn}()</code>
            </SpotPanel>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
