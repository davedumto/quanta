"use client";

import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Icon } from "@/components/icon";
import { defaultScenario, DEMO_PAYOUT_CAP, evaluate, findScenario, formatXlm, receiptHref, scenarios, SIGNATURE_LABEL } from "@/lib/rehearsal";
import type { ReplayResult, Signature, StageId } from "@/lib/rehearsal";

const modes = { grace: "Grace", strict: "Strict" } as const;
const stageLabels: Record<StageId, string> = { grace: "Before cutover", cutover: "After cutover", recover: "New key in Strict" };
const signatures: Signature[] = ["ed25519", "ml-dsa-65"];

function CardArt({ strict }: { strict: boolean }) {
  return (
    <svg className="card-art" viewBox="0 0 540 330" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <pattern id="vault-matrix" width="21" height="21" patternUnits="userSpaceOnUse"><path d="M0 5V0h5" fill="none" stroke="#9693cd" strokeOpacity=".3"/></pattern>
        <linearGradient id="strand" x1="30" x2="480" y1="250" y2="40" gradientUnits="userSpaceOnUse"><stop stopColor="#7675be" stopOpacity=".04"/><stop offset=".59" stopColor="#9b94f9" stopOpacity=".82"/><stop offset="1" stopColor="#cec9ff" stopOpacity=".43"/></linearGradient>
      </defs>
      <rect x="153" y="38" width="390" height="318" fill="url(#vault-matrix)"/>
      {Array.from({length: 24}, (_, i) => <path key={i}
        d={`M 570 ${28+i*12} C ${449+i*3} ${-35+i*11}, ${239+i*5} ${36+i*7}, ${326+i*3} ${127+i*3} S ${456+i*2} ${246+i*4}, ${190+i*5} ${329+i*4}`}
        fill="none" stroke="url(#strand)" strokeWidth={i % 5 === 0 ? 1.8 : .75}/>)}
      <g transform="translate(429 139)">
        <path d="m0-52 45 26v52L0 52l-45-26v-52Z" fill="#1b1a35" stroke="#aca4f7"/>
        <path d="m0-32 28 16v32L0 32l-28-16v-32Z" fill="none" stroke="#9e95ef"/>
        <path d="m0-12 10 6v12L0 12l-10-6V-6Z" fill={strict ? "#dfbdff" : "#c5bbff"}/>
        <path d="M0-61v-8m53 100 7 4m-113-4-7 4" stroke="#ccc6ff" strokeWidth="2"/>
      </g>
    </svg>
  );
}

export function Experience() {
  const [stage,setStage] = useState<StageId>(defaultScenario.id);
  const [signature,setSignature] = useState<Signature>(defaultScenario.preset);
  const [result,setResult] = useState<ReplayResult | null>(null);
  const [error,setError] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const dialogTitle = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const scenario = findScenario(stage);
  const mode = modes[scenario.mode];
  const next = scenarios[scenarios.indexOf(scenario) + 1];

  function selectStage(value: StageId) {
    setStage(value);
    setSignature(findScenario(value).preset);
    setResult(null);
    setError(false);
  }

  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      setResult(evaluate(stage,signature));
      setError(false);
    } catch {
      setResult(null);
      setError(true);
    }
  }

  return (
    <>
      <div className="wallet-grid">
        <article className="vault-card" aria-labelledby="vault-card-name">
          <CardArt strict={scenario.mode === "strict"}/>
          <div className="vault-content">
            <div className="vault-id">
              <span className="vault-logo"><Icon name="logo"/></span>
              <div><h2 id="vault-card-name">QuantaVault</h2><p>Treasury · Sandbox</p></div>
            </div>
            <div className="vault-amount">
              <p>Preview amount</p>
              <div><b>{formatXlm(scenario.amountStroops)}</b><abbr title="Stellar lumens">XLM</abbr></div>
            </div>
            <button type="button" className="button button-primary" ref={trigger}
              onClick={() => { dialog.current?.showModal(); dialogTitle.current?.focus(); }}>
              Preview transfer <Icon name="arrow"/>
            </button>
          </div>
          <span className="vault-folio" aria-hidden="true">QV / 001</span>
        </article>

        <section className="policy" aria-labelledby="policy-title">
          <div className="policy-title"><span className="policy-icon"><Icon name="shield"/></span><div><h2 id="policy-title">Vault policy</h2><p>Sandbox scenario</p></div></div>
          <dl className="policy-list">
            <div><dt>Mode</dt><dd><span className="mode"><i/>{mode}</span></dd></div>
            <div><dt>Required key</dt><dd>{scenario.mode === "grace" ? "Ed25519" : "ML-DSA-65"}</dd></div>
            <div><dt>Single-key limit</dt><dd>{formatXlm(DEMO_PAYOUT_CAP)} <small>XLM</small></dd></div>
          </dl>
          <label className="scenario-label">Preview scenario
            <select className="scenario-select" value={stage} onChange={(event) => selectStage(event.currentTarget.value as StageId)}>
              {scenarios.map(({id}) => <option value={id} key={id}>{stageLabels[id]}</option>)}
            </select>
          </label>
        </section>
      </div>

      <dialog ref={dialog} className="transfer" aria-labelledby="transfer-title" onClose={() => trigger.current?.focus()}>
        <div className="transfer-inner">
          <header><div><p className="eyebrow">OFFLINE / SIMULATION</p><h2 id="transfer-title" ref={dialogTitle} tabIndex={-1}>Preview transfer</h2></div>
            <button type="button" className="close" onClick={() => dialog.current?.close()} aria-label="Close transfer preview">×</button></header>
          <div className="transfer-amount"><span>Transfer amount</span><strong>{formatXlm(scenario.amountStroops)} <small>XLM</small></strong></div>
          <form onSubmit={preview}>
            <label className="scenario-label">Scenario
              <select className="scenario-select" value={stage} onChange={(event) => selectStage(event.currentTarget.value as StageId)}>
                {scenarios.map(({id}) => <option value={id} key={id}>{stageLabels[id]}</option>)}
              </select>
            </label>
            <fieldset className="signature-fieldset">
              <legend>Vault signature</legend>
              <div className="signatures">
                {signatures.map((key) => <label className="signature" key={key}>
                  <input type="radio" name="vault-signature" value={key} checked={signature === key} onChange={() => {setSignature(key);setResult(null);setError(false);}}/>
                  {SIGNATURE_LABEL[key]}
                </label>)}
              </div>
            </fieldset>
            <button className="button button-run" type="submit">Run preview <Icon name="arrow"/></button>
          </form>
          <p className="transfer-note"><Icon name="shield"/> No wallet, signing, live vault reads, or broadcasts.</p>
          <div className="result" role="status" aria-atomic="true" data-result={error ? "error" : result ? result.allowed ? "allowed" : "blocked" : "ready"}>
            {error ? <p>Preview unavailable. Re-select a scenario and try again.</p> : result ? <>
              <strong>{result.allowed ? "Allowed by this policy" : "Blocked by this policy"}</strong>
              <p>{result.reasoning}</p>
              {result.receipt
                ? <a className="text-link" href={receiptHref(result.receipt.hash)} target="_blank" rel="noopener noreferrer">View recorded step {result.receipt.step} <Icon name="external"/><span className="sr-only"> (new tab)</span></a>
                : <p>No Testnet receipt exists for this alternate input.</p>}
            </> : <span>Ready to preview.</span>}
          </div>
          {result && next && <button type="button" className="button button-next" onClick={() => { selectStage(next.id); dialogTitle.current?.focus(); }}>Next: {stageLabels[next.id]} <Icon name="arrow"/></button>}
        </div>
      </dialog>
      <noscript><p>The transfer preview requires JavaScript. Recorded Testnet activity is available below.</p></noscript>
    </>
  );
}
