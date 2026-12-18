"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Icon } from "@/components/icon";
import { ExtLink, Reveal, SectionHead } from "@/components/site/primitives";
import { short, txHref } from "@/lib/evidence";
import {
  PER_PERIOD_CAP, PER_TX_CAP, PQ_LABEL, STROOPS_PER_XLM, requiredSignatures, simulateSpend,
} from "@/lib/policy";
import type { PqScheme, SpendInput, SpendResult } from "@/lib/policy";

const SIG_BYTES: Record<PqScheme, number> = { "ml-dsa-44": 2420, "ml-dsa-65": 3309, "ml-dsa-87": 4627 };
const SLOT: Record<PqScheme, number> = { "ml-dsa-65": 1, "ml-dsa-44": 2, "ml-dsa-87": 3 };

type Form = { strict: boolean; amount: number; spent: number; opsEd: boolean; ownerEd: boolean; pq: PqScheme | null; stale: boolean };

const presets: { id: string; label: string; form: Form }[] = [
  { id: "4", label: "Grace payout", form: { strict: false, amount: 1, spent: 0, opsEd: true, ownerEd: false, pq: null, stale: false } },
  { id: "6", label: "Hybrid OverCap", form: { strict: false, amount: 15, spent: 1, opsEd: false, ownerEd: true, pq: "ml-dsa-65", stale: false } },
  { id: "6b", label: "Break the ceiling", form: { strict: false, amount: 20, spent: 16, opsEd: false, ownerEd: true, pq: "ml-dsa-65", stale: false } },
  { id: "9", label: "Ed25519 after deadline", form: { strict: true, amount: 1, spent: 0, opsEd: true, ownerEd: false, pq: null, stale: false } },
  { id: "10", label: "ML-DSA-65 in Strict", form: { strict: true, amount: 0.5, spent: 0, opsEd: false, ownerEd: false, pq: "ml-dsa-65", stale: false } },
];

const TRAP_COPY = {
  Unauthorized: "A required signature is missing, so the contract panics before any funds move.",
  CapExceeded: "This spend would push the 24-hour total past the period ceiling. It is rejected before any signature is checked.",
  StaleKey: "The ML-DSA slot is older than the 30-day key TTL. Its age is checked before any cryptography runs.",
} as const;

const fmt = (n: number) => n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function toInput(f: Form): SpendInput {
  return {
    strict: f.strict, amountStroops: Math.round(f.amount * STROOPS_PER_XLM), spentStroops: Math.round(f.spent * STROOPS_PER_XLM),
    opsEd: f.opsEd, ownerEd: f.ownerEd, pq: f.pq, pqStale: f.stale,
  };
}

export function Console() {
  const reduce = useReducedMotion();
  const [form, setForm] = useState<Form>(presets[0].form);
  const [run, setRun] = useState<{ result: SpendResult; form: Form; n: number } | null>(null);
  const [shown, setShown] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const overCap = form.amount * STROOPS_PER_XLM > PER_TX_CAP;
  const required = requiredSignatures(form.strict, overCap);
  const dirty = run !== null && JSON.stringify(run.form) !== JSON.stringify(form);
  const activePreset = presets.find((p) => JSON.stringify(p.form) === JSON.stringify(form))?.id;
  const usedPct = Math.min(100, (form.spent * STROOPS_PER_XLM / PER_PERIOD_CAP) * 100);
  const addPct = Math.min(100 - usedPct, (form.amount * STROOPS_PER_XLM / PER_PERIOD_CAP) * 100);
  const overCeiling = (form.spent + form.amount) * STROOPS_PER_XLM > PER_PERIOD_CAP;

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  function set<K extends keyof Form>(k: K, v: Form[K]) { setForm((f) => ({ ...f, [k]: v })); }

  function execute(e?: FormEvent) {
    e?.preventDefault();
    const result = simulateSpend(toInput(form));
    if (timer.current) clearInterval(timer.current);
    const total = result.checks.length + 1;
    setRun((r) => ({ result, form, n: (r?.n ?? 0) + 1 }));
    if (reduce) { setShown(total); return; }
    setShown(0);
    let i = 0;
    timer.current = setInterval(() => {
      i += 1;
      setShown(i);
      if (i >= total && timer.current) clearInterval(timer.current);
    }, 170);
  }

  const result = run?.result;
  const done = result ? shown > result.checks.length : false;

  const args = useMemo(() => {
    const f = run?.form ?? form;
    return [
      ["ops_ed_sig", f.opsEd ? "Some(64 B)" : "None", f.opsEd ? "cl" : ""],
      ["ml_slot_id", f.pq ? `Some(${SLOT[f.pq]})` : "None", f.pq ? "pq" : ""],
      ["ml_sig", f.pq ? `Some(${SIG_BYTES[f.pq].toLocaleString("en")} B)` : "None", f.pq ? "pq" : ""],
      ["owner_ed_sig", f.ownerEd ? "Some(64 B)" : "None", f.ownerEd ? "cl" : ""],
    ] as const;
  }, [run, form]);

  return (
    <section id="console" className="relative mx-auto max-w-[1240px] px-5 py-28 sm:px-8 sm:py-36" aria-labelledby="console-title">
      <SectionHead id="console-title" index="03" kicker="The console" title={<>Cross the deadline <span className="serif grad-pq">yourself.</span></>}>
        Compose a spend, choose which keys sign it and step the clock across the deadline. The console applies the contract’s <code className="mono text-[.95em] text-fg">spend()</code> rules in the order the contract checks them, and links the Testnet transaction for each recorded path.
      </SectionHead>

      <Reveal className="mt-14">
        <div className="panel beam grid grid-cols-1 overflow-hidden shadow-[0_0_120px_-30px_rgba(127,230,255,.35)] lg:grid-cols-[1.05fr_1fr]">
          {/* ── Compose ── */}
          <form onSubmit={execute} className="min-w-0 border-line p-6 sm:p-8 lg:border-r" aria-label="Compose a simulated spend">
            <div className="flex flex-wrap items-center gap-2">
              <span className="label mr-1">Recorded paths</span>
              {presets.map((p) => (
                <button key={p.id} type="button" onClick={() => setForm(p.form)} aria-pressed={activePreset === p.id}
                  className={`rounded-full border px-3 py-1 text-xs transition ${activePreset === p.id ? "border-pq/50 bg-pq/10 text-pq" : "border-line text-muted hover:border-line-2 hover:text-fg"}`}>
                  <span className="mono mr-1.5 opacity-70">{p.id}</span>{p.label}
                </button>
              ))}
            </div>

            {/* Clock */}
            <fieldset className="mt-8">
              <legend className="label">Ledger clock</legend>
              <div className="relative mt-3 grid grid-cols-2 rounded-xl border border-line bg-ink-2 p-1" role="radiogroup" aria-label="Vault mode">
                <motion.span layout className={`absolute inset-y-1 w-[calc(50%-4px)] rounded-lg ${form.strict ? "left-[calc(50%+0px)] bg-pq/12 ring-1 ring-pq/40" : "left-1 bg-cl/12 ring-1 ring-cl/40"}`}
                  transition={{ type: "spring", stiffness: 420, damping: 36 }} aria-hidden="true" />
                {[false, true].map((s) => (
                  <button key={String(s)} type="button" role="radio" aria-checked={form.strict === s} onClick={() => set("strict", s)}
                    className={`relative z-10 flex flex-col items-start rounded-lg px-4 py-2.5 text-left transition ${form.strict === s ? (s ? "text-pq" : "text-cl") : "text-muted hover:text-fg"}`}>
                    <span className="text-sm font-semibold">{s ? "Strict" : "Grace"}</span>
                    <span className="text-xs opacity-80">{s ? "after the deadline" : "before the deadline"}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            {/* Amount */}
            <div className="mt-8">
              <div className="flex items-end justify-between">
                <label htmlFor="amount" className="label">Amount</label>
                <span className={`mono rounded-full border px-2 py-0.5 text-[10px] tracking-wider ${overCap ? "border-cl/40 text-cl" : "border-line text-muted"}`}>{overCap ? "OVERCAP" : "UNDERCAP"}</span>
              </div>
              <p className="mt-2 flex items-baseline gap-2"><span className="pixel text-5xl tnum">{fmt(form.amount)}</span><span className="text-muted">XLM</span></p>
              <div className="relative mt-2">
                <input id="amount" className="range relative z-10" type="range" min={0.5} max={25} step={0.5} value={form.amount}
                  onChange={(e) => set("amount", Number(e.currentTarget.value))} aria-valuetext={`${fmt(form.amount)} XLM`} />
                <span className="pointer-events-none absolute top-1/2 h-3 w-px -translate-y-1/2 bg-cl" style={{ left: `calc(${((10 - 0.5) / 24.5) * 100}% + ${9 - ((10 - 0.5) / 24.5) * 18}px)` }} aria-hidden="true" />
              </div>
              <div className="mono flex justify-between text-[10px] text-faint"><span>0.5</span><span className="text-cl/80">per-tx cap 10</span><span>25</span></div>
            </div>

            {/* Period */}
            <div className="mt-6">
              <div className="flex items-end justify-between">
                <label htmlFor="spent" className="label">Already spent in this 24 h window</label>
                <span className="mono text-xs text-muted tnum">{fmt(form.spent)} XLM</span>
              </div>
              <input id="spent" className="range mt-1" type="range" min={0} max={30} step={1} value={form.spent}
                onChange={(e) => set("spent", Number(e.currentTarget.value))} aria-valuetext={`${fmt(form.spent)} XLM`} />
              <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-white/[.04]" aria-hidden="true">
                <span className="h-full bg-fg/25" style={{ width: `${usedPct}%` }} />
                <span className={`h-full transition-all ${overCeiling ? "bg-trap" : "bg-pq/70"}`} style={{ width: `${overCeiling ? 100 - usedPct : addPct}%` }} />
              </div>
              <p className={`mt-2 text-xs ${overCeiling ? "text-trap" : "text-muted"}`}>
                {fmt(form.spent + form.amount)} of 30.00 XLM period ceiling{overCeiling ? ". This spend breaks it." : ""}
              </p>
            </div>

            {/* Signatures */}
            <fieldset className="mt-8">
              <legend className="label">Signatures attached</legend>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="chip" data-tone="cl" aria-pressed={form.opsEd} onClick={() => set("opsEd", !form.opsEd)}><span className="dot" />Ops Ed25519</button>
                <button type="button" className="chip" data-tone="cl" aria-pressed={form.ownerEd} onClick={() => set("ownerEd", !form.ownerEd)}><span className="dot" />Owner Ed25519</button>
              </div>
              <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="ML-DSA signature">
                {([null, "ml-dsa-44", "ml-dsa-65", "ml-dsa-87"] as const).map((k) => (
                  <button key={k ?? "none"} type="button" role="radio" className="chip" data-tone={k ? "pq" : undefined} aria-checked={form.pq === k} onClick={() => set("pq", k)}>
                    {k ? <><span className="dot" />{PQ_LABEL[k]}</> : "No ML-DSA"}
                  </button>
                ))}
              </div>
              <label className={`mt-4 flex w-fit cursor-pointer items-center gap-3 text-sm ${form.pq ? "text-muted" : "pointer-events-none text-faint opacity-50"}`}>
                <input type="checkbox" className="size-4 accent-[var(--trap)]" checked={form.stale} disabled={!form.pq} onChange={(e) => set("stale", e.currentTarget.checked)} />
                ML-DSA slot is older than 30 days
              </label>
            </fieldset>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
              <p className="text-sm text-muted">Policy requires <span className="text-fg">{required}</span></p>
              <button type="submit" className="btn btn-glow">
                <Icon name="bolt" /> {run ? "Run again" : "Simulate spend()"}
              </button>
            </div>
          </form>

          {/* ── Trace ── */}
          <div className="relative flex min-h-[560px] min-w-0 flex-col bg-ink-2/70 p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <span className="label">Execution trace</span>
              <span className="mono text-[11px] text-faint">simulated · no network</span>
            </div>

            <pre className="mono mt-5 overflow-x-auto rounded-xl border border-line bg-ink/80 p-4 text-[12.5px] leading-6 text-muted">
              <span className="text-pq">vault</span>.spend(payload<span className="text-faint">[139]</span>, token, recipient,{"\n"}
              {args.map(([k, v, tone], i) => (
                <span key={k}>{"  "}{k}: <span className={tone === "cl" ? "text-cl" : tone === "pq" ? "text-pq" : "text-faint"}>{v}</span>{i < args.length - 1 ? "," : ""}{"\n"}</span>
              ))}
              )
            </pre>

            <div className="mt-5 flex-1" aria-live="polite">
              {!result ? (
                <div className="grid h-full place-items-center rounded-xl border border-dashed border-line p-8 text-center">
                  <div>
                    <Icon name="spark" className="mx-auto size-6 text-faint" />
                    <p className="mt-3 text-sm text-muted">Pick a recorded path or build your own,<br />then run <span className="mono text-fg">spend()</span>.</p>
                  </div>
                </div>
              ) : (
                <div className={`transition-opacity ${dirty ? "opacity-40" : ""}`}>
                  <ol className="grid gap-1" key={run!.n}>
                    {result.checks.map((c, i) => {
                      const visible = i < shown;
                      const color = c.status === "ok" ? "text-pass" : c.status === "fail" ? "text-trap" : "text-faint";
                      return (
                        <motion.li key={c.id} initial={false} animate={{ opacity: visible ? 1 : 0.18 }} transition={{ duration: 0.2 }}
                          className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm">
                          <span className={`mono w-4 text-center ${visible ? color : "text-faint"}`} aria-hidden="true">
                            {!visible ? "·" : c.status === "ok" ? "✓" : c.status === "fail" ? "✕" : "–"}
                          </span>
                          <span className={visible && c.status === "fail" ? "text-trap" : "text-fg"}>{c.label}</span>
                          <span className="mono ml-auto truncate text-right text-xs text-muted">{visible ? c.detail : ""}</span>
                          <span className="sr-only">{c.status}</span>
                        </motion.li>
                      );
                    })}
                  </ol>

                  <AnimatePresence mode="wait">
                    {done && (
                      <motion.div key={run!.n} role="status"
                        initial={reduce ? false : { opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}
                        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                        className={`relative mt-5 overflow-hidden rounded-2xl border p-5 ${result.ok ? "border-pass/40 bg-pass/[.06]" : "border-trap/40 bg-trap/[.06]"}`}>
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <p className={`pixel text-2xl ${result.ok ? "text-pass" : "text-trap"}`}>{result.ok ? "SETTLED" : `TRAP · ${result.trap}`}</p>
                            <p className="mt-2 text-sm leading-relaxed text-fg/90">
                              {result.ok
                                ? `${fmt(run!.form.amount)} XLM would leave the vault. ${result.overCap ? "Hybrid owner Ed25519 + ML-DSA" : run!.form.strict ? "ML-DSA alone" : "Ops Ed25519"} satisfied ${run!.form.strict ? "Strict" : "Grace"} mode.`
                                : TRAP_COPY[result.trap!]}
                            </p>
                          </div>
                          <span className={`grid size-10 shrink-0 place-items-center rounded-full ${result.ok ? "bg-pass/15 text-pass" : "bg-trap/15 text-trap"}`}>
                            <Icon name={result.ok ? "check" : "block"} className="size-5" />
                          </span>
                        </div>
                        <div className="mt-4 border-t border-white/10 pt-4 text-sm">
                          {result.recorded ? (
                            result.recorded.tx ? (
                              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
                                <span className="mono rounded bg-white/5 px-1.5 py-0.5 text-[11px] text-fg">STEP {result.recorded.step}</span>
                                Same path on Testnet ({result.recorded.note})
                                <ExtLink href={txHref(result.recorded.tx)} className="mono text-xs">{short(result.recorded.tx, 8, 6)}</ExtLink>
                              </p>
                            ) : (
                              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
                                <span className="mono rounded bg-white/5 px-1.5 py-0.5 text-[11px] text-fg">STEP {result.recorded.step}</span>
                                Same trap in the recorded run. It fired in simulation, so no transaction was sent.
                              </p>
                            )
                          ) : (
                            <p className="text-muted">No recorded Testnet run for this exact path. The result comes from the contract’s rules.</p>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {dirty && <p className="mt-4 text-center text-xs text-muted">Inputs changed. Run again to update the trace.</p>}
                </div>
              )}
            </div>
            <p className="mt-6 flex items-center gap-2 text-xs text-faint"><Icon name="shield" className="size-3.5" /> No wallet, keys, signing or broadcast. Policy logic only.</p>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
