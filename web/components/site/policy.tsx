"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/icon";
import type { IconName } from "@/components/icon";
import { Reveal, SectionHead } from "@/components/site/primitives";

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

const glass = "w-full max-w-[220px] rounded-xl border border-white/15 bg-[#070a12]/80 p-3 shadow-[0_20px_50px_-15px_rgba(0,0,0,.8)] backdrop-blur-md";

const mockCutover = (
  <div className={glass} aria-hidden="true">
    <p className="mono flex justify-between text-[9px] tracking-widest text-white/60"><span>DEADLINE</span><span className="text-white">ARMED</span></p>
    <p className="mono mt-2 text-lg text-white">T-07d 00:00</p>
    <div className="mt-3 flex h-1.5 overflow-hidden rounded-full"><span className="w-[62%] bg-cl" /><span className="w-[2px] bg-white" /><span className="flex-1 bg-pq/40" /></div>
    <p className="mono mt-1.5 flex justify-between text-[9px] text-white/60"><span className="text-cl">GRACE</span><span className="text-pq">STRICT</span></p>
  </div>
);
const mockQuorum = (
  <div className={glass} aria-hidden="true">
    <p className="mono text-[9px] tracking-widest text-white/60">SET_CAPS · 10 / 30 XLM</p>
    {["Owner", "Guardian"].map((k) => (
      <p key={k} className="mt-2 flex items-center justify-between rounded-lg bg-white/5 px-2.5 py-1.5 text-xs text-white">
        {k}<span className="grid size-4 place-items-center rounded-full bg-pass/20 text-[10px] text-pass">✓</span>
      </p>
    ))}
    <p className="mono mt-2 text-center text-[10px] text-pass">2 / 2 AUTHORIZED</p>
  </div>
);
const mockRotation = (
  <div className={glass} aria-hidden="true">
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 36 36" className="size-11 -rotate-90"><circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="3" /><circle cx="18" cy="18" r="15" fill="none" stroke="var(--pq)" strokeWidth="3" strokeDasharray="94" strokeDashoffset="34" strokeLinecap="round" /></svg>
      <div><p className="mono text-[9px] tracking-widest text-white/60">ROTATION · SLOT 4</p><p className="mono text-sm text-white">ML-DSA-65</p></div>
    </div>
    <p className="mt-3 rounded-lg border border-trap/50 bg-trap/10 py-1.5 text-center text-[11px] font-medium text-trap">Guardian: cancel</p>
  </div>
);
const mockLockout = (
  <div className={glass} aria-hidden="true">
    {[["01", "ML-DSA-65", "retired"], ["04", "ML-DSA-65", "last active"]].map(([id, s2, st], i) => (
      <p key={id} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs ${i ? "mt-1.5 bg-white/10 text-white" : "text-white/40 line-through"}`}>
        <span className="mono text-[10px] text-white/50">{id}</span>{s2}<span className="ml-auto text-[10px] no-underline">{st}</span>
      </p>
    ))}
    <p className="mono mt-2 flex items-center justify-center gap-1.5 text-[10px] text-pass"><Icon name="lock" className="size-3" /> RETIRE BLOCKED</p>
  </div>
);

const guards: { icon: IconName; title: string; body: string; fn: string; stage: string; mock: ReactNode }[] = [
  { icon: "clock", title: "One-way cutover", fn: "arm_deadline", stage: "stage-cl", mock: mockCutover, body: "The owner arms a deadline with a minimum lead time. The guardian can cancel it until it fires. After that, Strict can’t be undone." },
  { icon: "key", title: "Two-person rule", fn: "set_caps · add_key_slot", stage: "stage-chrome", mock: mockQuorum, body: "Changing caps, adding key slots or replacing the guardian needs both owner and guardian authorization." },
  { icon: "rotate", title: "Timelocked rotation", fn: "initiate_rotation", stage: "stage-pq", mock: mockRotation, body: "Rotations wait out a timelock. The guardian can veto a hostile one, and anyone can complete it once it matures." },
  { icon: "lock", title: "No lockout", fn: "retire_key_slot", stage: "stage-pq", mock: mockLockout, body: "In Strict mode the last active post-quantum slot can’t be retired, so the treasury can never brick itself." },
];

export function Policy() {
  return (
    <section id="policy" className="relative mx-auto max-w-[1240px] px-5 py-28 sm:px-8 sm:py-36" aria-labelledby="policy-title">
      <SectionHead id="policy-title" index="02" kicker="The policy" title={<>Two modes. Two tiers. <span className="text-muted">One <span className="serif text-fg">deadline</span> between them.</span></>}>
        The contract derives its mode from the ledger clock on every call; it never stores a flag you could flip. Before the deadline the vault runs in <b className="font-medium text-cl">Grace</b>. After it, <b className="font-medium text-pq">Strict</b>.
      </SectionHead>

      <Reveal className="mt-16">
        <div className="border-y border-line-2">
          <div className="hidden grid-cols-[220px_1fr_1fr] border-b border-line md:grid">
            <span />
            <p className="label py-4">Up to 10 XLM</p>
            <p className="label py-4">Over 10 XLM</p>
          </div>
          {(["grace", "strict"] as const).map((mode) => (
            <div key={mode}>
              {mode === "strict" && (
                <div className="flex items-center gap-4 py-1" aria-label="Deadline">
                  <span className="h-px flex-1 bg-pq/50" aria-hidden="true" />
                  <span className="font-label text-[10px] uppercase tracking-[.2em] text-pq">Deadline</span>
                  <span className="h-px flex-1 bg-pq/50" aria-hidden="true" />
                </div>
              )}
              <div className="grid gap-6 py-8 md:grid-cols-[220px_1fr_1fr] md:gap-0">
                <div>
                  <p className={`text-2xl font-semibold tracking-tight ${mode === "grace" ? "text-cl" : "text-pq"}`}>{mode === "grace" ? "Grace" : "Strict"}</p>
                  <p className="mt-1 text-sm text-muted">{mode === "grace" ? "before the deadline" : "after the deadline"}</p>
                </div>
                {(["under", "over"] as const).map((tier) => (
                  <div key={tier}>
                    <p className="label mb-2 md:hidden">{tier === "under" ? "Up to 10 XLM" : "Over 10 XLM"}</p>
                    <p className="h2 text-[clamp(1.5rem,2.6vw,2.25rem)]">
                      {cells[mode][tier].sigs.map((sig, i) => (
                        <span key={sig.label}>
                          {i > 0 && <span className="text-faint"> + </span>}
                          <span className={sig.tone === "pq" ? "text-pq" : "text-cl"}>{sig.label.replace(/^(Ops|Owner) /, "")}</span>
                        </span>
                      ))}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-6 max-w-3xl text-sm leading-relaxed text-muted">
          Before any signature is checked, every spend must name this vault, arrive before the expiry it was signed with, carry an unused nonce and fit inside the 30 XLM daily ceiling. Spends that need ML-DSA must also use a key less than 30 days old.
        </p>
      </Reveal>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {guards.map((g, i) => (
          <Reveal key={g.title} delay={i * 0.06}>
            <article className="panel group flex h-full flex-col overflow-hidden transition duration-500 hover:-translate-y-1 hover:border-line-2">
              <div className={`stage ${g.stage} m-2 h-48 rounded-[12px] p-4`}>
                <div className="relative z-10 flex h-full items-center justify-center transition duration-700 group-hover:scale-[1.03]">{g.mock}</div>
              </div>
              <div className="flex flex-1 flex-col px-5 pb-5 pt-3">
                <div className="flex items-center gap-2.5">
                  <Icon name={g.icon} className="size-4 text-pq" />
                  <h3 className="text-[17px] font-semibold tracking-tight">{g.title}</h3>
                </div>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{g.body}</p>
                <code className="mono mt-4 text-xs text-pq/90">{g.fn}()</code>
              </div>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
