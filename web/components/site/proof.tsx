"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { CopyButton, CountUp, ExtLink, Reveal, SectionHead } from "@/components/site/primitives";
import {
  EXPLORER_CONTRACT, REPO_URL, RUN_DATE, VAULT_CONTRACT, WASM_BYTES, WASM_HASH, evidence, evidenceStats, short, txHref,
} from "@/lib/evidence";
import type { EvidenceKind } from "@/lib/evidence";
import { EVIDENCE_SOURCE_URL } from "@/lib/rehearsal";

type Filter = "all" | EvidenceKind;

export function Proof() {
  const [filter, setFilter] = useState<Filter>("all");
  const rows = evidence.filter((r) => filter === "all" || r.kind === filter);
  const tabs: [Filter, string, number][] = [
    ["all", "All", evidenceStats.total],
    ["pass", "Passed", evidenceStats.pass],
    ["trap", "Refused as expected", evidenceStats.trap],
  ];

  return (
    <section id="proof" className="relative mx-auto max-w-[1400px] px-5 py-28 sm:px-8 sm:py-40" aria-labelledby="proof-title">
      <SectionHead id="proof-title" index="05" kicker="The proof" title="Don’t trust the page. Read the ledger.">
        Every claim on this site traces to a row in the repository’s evidence file, and every on-chain row to a transaction you can open.
      </SectionHead>

      <dl className="mt-20 grid grid-cols-2 border-y border-line lg:grid-cols-4">
        {([
          [evidenceStats.onChain, "On-chain receipts", ""],
          [evidenceStats.total, "Recorded steps", ""],
          [3, "ML-DSA levels", ""],
          [WASM_BYTES, "Contract size", "B"],
        ] as const).map(([v, l, unit], i) => (
          <Reveal key={l} delay={i * 0.06}
            className={`flex flex-col-reverse py-8 sm:px-6 ${i % 2 ? "border-l border-line pl-5" : ""} ${i === 2 ? "max-lg:border-t lg:border-l" : ""} ${i === 3 ? "max-lg:border-t" : ""} ${i === 0 ? "sm:pl-0" : ""}`}>
            <dt className="font-label mt-4 text-[11px] uppercase tracking-[.14em] text-muted">{l}</dt>
            <dd className="pixel text-[clamp(3.75rem,7.5vw,7rem)]">
              <CountUp value={v} />{unit && <span className="font-label ml-2 text-sm text-muted">{unit}</span>}
            </dd>
          </Reveal>
        ))}
      </dl>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Reveal className="lg:col-span-4">
          <div className="panel flex h-full flex-col overflow-hidden">
            <div className="border-b border-line p-6 sm:p-7">
              <div className="flex items-center justify-between">
                <span>
                  <span className="h3 block text-2xl">quanta-vault</span>
                  <span className="font-label text-[10px] uppercase tracking-[.14em] text-muted">Soroban contract</span>
                </span>
                <span className="mono flex items-center gap-1.5 text-[10px] tracking-widest text-pass"><span className="size-1.5 rounded-full bg-pass" />DEPLOYED</span>
              </div>
              <div className="mt-5 flex items-start gap-2">
                <code className="mono flex-1 break-all text-[12px] leading-5 text-fg/90">{VAULT_CONTRACT}</code>
                <CopyButton value={VAULT_CONTRACT} label="contract ID" />
              </div>
            </div>
            <div className="flex flex-1 flex-col px-6 pb-6 pt-3 sm:px-7">
            <ExtLink href={EXPLORER_CONTRACT + VAULT_CONTRACT} className="mt-6 w-fit text-sm">Open on Stellar Expert</ExtLink>

            <dl className="mt-8 grid gap-4 border-t border-line pt-6 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-muted">WASM hash</dt><dd className="mono text-fg" title={WASM_HASH}>{short(WASM_HASH, 8, 6)}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted">WASM size</dt><dd className="mono text-fg">{WASM_BYTES.toLocaleString("en")} B</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted">Run date</dt><dd className="mono text-fg"><time dateTime={RUN_DATE}>14 Dec 2026</time></dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted">Network</dt><dd className="mono text-fg">Testnet · Protocol 30</dd></div>
            </dl>

            <div className="mt-8 grid grid-cols-3 gap-px overflow-hidden border border-line bg-line">
              {[[evidenceStats.onChain, "on-chain"], [evidenceStats.pass, "passed"], [evidenceStats.trap, "refused"]].map(([n, l]) => (
                <div key={String(l)} className="bg-ink-2 px-3 py-4 text-center">
                  <p className="pixel text-4xl">{n}</p><p className="mt-1 text-[11px] text-muted">{l}</p>
                </div>
              ))}
            </div>

            <div className="mt-auto flex flex-wrap gap-x-5 gap-y-2 pt-8 text-sm">
              <ExtLink href={EVIDENCE_SOURCE_URL}>EVIDENCE.md</ExtLink>
              <ExtLink href={REPO_URL}>Source</ExtLink>
            </div>
            </div>
          </div>
        </Reveal>

        <Reveal className="lg:col-span-8" delay={0.08}>
          <div className="panel overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div role="tablist" aria-label="Filter receipts" className="flex gap-1 rounded-xl border border-line bg-ink-2 p-1">
                {tabs.map(([k, l, n]) => (
                  <button key={k} role="tab" aria-selected={filter === k} aria-controls="ledger" onClick={() => setFilter(k)}
                    className={`relative rounded-lg px-3 py-1.5 text-sm transition ${filter === k ? "text-fg" : "text-muted hover:text-fg"}`}>
                    {filter === k && <motion.span layoutId="ledger-tab" className="absolute inset-0 rounded-lg bg-white/[.07] ring-1 ring-line-2" transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
                    <span className="relative">{l} <span className="mono text-xs text-faint">{n}</span></span>
                  </button>
                ))}
              </div>
              <span className="mono text-[11px] text-faint">stellar.expert/explorer/testnet</span>
            </div>
            <div id="ledger" role="tabpanel" className="max-h-[620px] overflow-y-auto [scrollbar-color:var(--line-2)_transparent]">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Recorded Testnet steps</caption>
                <thead className="sticky top-0 z-10 bg-ink-2/95 backdrop-blur">
                  <tr className="label !text-[10px]">
                    <th scope="col" className="px-5 py-3 font-normal">Step</th>
                    <th scope="col" className="px-3 py-3 font-normal">Claim</th>
                    <th scope="col" className="hidden px-3 py-3 font-normal sm:table-cell">Outcome</th>
                    <th scope="col" className="px-5 py-3 text-right font-normal">Transaction</th>
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence initial={false}>
                    {rows.map((r) => (
                      <motion.tr key={r.step} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
                        className="group border-t border-line transition-colors hover:bg-gradient-to-r hover:from-pq/[.06] hover:to-transparent">
                        <td className="px-5 py-3.5 align-top"><span className="mono text-xs text-muted">{r.step}</span></td>
                        <td className="px-3 py-3.5">
                          <p className="text-fg">{r.claim}</p>
                          <p className="mt-0.5 text-xs text-faint">{r.group}<span className="sm:hidden"> · {r.outcome}</span></p>
                        </td>
                        <td className="hidden px-3 py-3.5 sm:table-cell">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs ${r.kind === "pass" ? "bg-pass/10 text-pass" : "bg-trap/10 text-trap"}`}>
                            <Icon name={r.kind === "pass" ? "check" : "block"} className="size-3" />{r.outcome}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {r.tx ? (
                            <a href={txHref(r.tx)} target="_blank" rel="noopener noreferrer" className="mono inline-flex items-center gap-1 text-xs text-muted transition hover:text-pq">
                              {short(r.tx)}<Icon name="external" className="size-3" /><span className="sr-only"> (opens in a new tab)</span>
                            </a>
                          ) : <span className="text-xs text-faint">simulated</span>}
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
