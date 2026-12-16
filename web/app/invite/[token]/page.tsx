"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import "../../demo/demo.css";
import "../../app/app.css";
import {
  loadGuardianPot,
  saveGuardianPot,
  type GuardianPotRecord,
} from "../../../lib/potStore";
import {
  buildAddKeySlotTx,
  generateGuardianKeys,
  submitAddKeySlotAsGuardian,
} from "../../../lib/guardianKey";
import { bytesToHex, hexToBytes } from "../../../lib/payload";
import { readKeySlots, readPotState } from "../../../lib/readPot";
import { CopyButton } from "../../app/ui";

type Preview = {
  status: "waiting" | "joined" | "expired";
  role: string;
  expiresAt: string;
  pot: { pot_id: string; name: string; token: string; token_sac_id?: string; owner_public_key: string };
};

async function friendbot(publicKey: string): Promise<void> {
  try {
    await fetch(`https://friendbot.stellar.org?addr=${encodeURIComponent(publicKey)}`);
  } catch {
    // Already funded accounts error here; the build step re-checks.
  }
}

function InviteInner() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === "string" ? params.token : "";
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState(false);
  const [record, setRecord] = useState<GuardianPotRecord | null>(null);
  const [isOfficial, setIsOfficial] = useState(false);
  const [checking, setChecking] = useState(false);
  const [preparedTx, setPreparedTx] = useState<string | null>(null);
  const [ownerSignedTx, setOwnerSignedTx] = useState("");
  const [keyStepError, setKeyStepError] = useState<string | null>(null);
  const [keyAdded, setKeyAdded] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/invites/${encodeURIComponent(token)}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "This invite link is not valid.");
        if (cancelled) return;
        setPreview(data);
        const existing = loadGuardianPot(data.pot.pot_id);
        if (existing) {
          setRecord(existing);
          setName(existing.displayName);
          setJoined(true);
          if (existing.slotId !== null) setKeyAdded(`Your key is in the vault (slot ${existing.slotId}).`);
        }
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : "This invite link is not valid.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const accept = async () => {
    if (!preview) return;
    setError(null);
    if (!name.trim()) {
      setError("Please enter your name.");
      return;
    }
    setBusy(true);
    try {
      const keys = record
        ? null
        : await generateGuardianKeys();
      const publicKey = record?.publicKey ?? keys!.ed25519.publicKey();
      const res = await fetch("/api/invites/accept", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, publicKey, name: name.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "This invite could not be accepted.");
      let next = record;
      if (!next && keys) {
        next = {
          potId: preview.pot.pot_id,
          name: preview.pot.name,
          token: preview.pot.token as GuardianPotRecord["token"],
          tokenSacId: preview.pot.token_sac_id ?? "",
          ownerPublicKey: preview.pot.owner_public_key,
          publicKey,
          displayName: name.trim(),
          role: data.member?.role === "member" ? "member" : "guardian",
          guardianEdSecret: keys.ed25519.secret(),
          guardianMlDsaSecretHex: bytesToHex(keys.mlDsaSecretKey),
          guardianMlDsaPublicKeyHex: bytesToHex(keys.mlDsaPublicKey),
          slotId: null,
        };
        saveGuardianPot(next);
      }
      setRecord(next);
      setJoined(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "This invite could not be accepted.");
    } finally {
      setBusy(false);
    }
  };

  const checkOfficial = async () => {
    if (!preview || !record) return;
    setChecking(true);
    setKeyStepError(null);
    try {
      const state = await readPotState(preview.pot.pot_id);
      setIsOfficial(state.guardian === record.publicKey);
    } catch (e) {
      setKeyStepError(e instanceof Error ? e.message : "Could not read the pot.");
    } finally {
      setChecking(false);
    }
  };

  const prepareTx = async () => {
    if (!preview || !record) return;
    setKeyStepError(null);
    setPreparedTx(null);
    try {
      await friendbot(record.publicKey);
      const xdr = await buildAddKeySlotTx({
        contractId: preview.pot.pot_id,
        guardianPublicKey: record.publicKey,
        mlDsaPublicKey: hexToBytes(record.guardianMlDsaPublicKeyHex),
      });
      setPreparedTx(xdr);
    } catch (e) {
      setKeyStepError(e instanceof Error ? e.message : "Could not prepare the transaction.");
    }
  };

  const finishKeyStep = async () => {
    if (!preview || !record) return;
    setKeyStepError(null);
    setKeyAdded(null);
    try {
      if (!ownerSignedTx.trim()) throw new Error("Paste the transaction the owner signed first.");
      const { Keypair } = await import("@stellar/stellar-sdk");
      const guardian = Keypair.fromSecret(record.guardianEdSecret);
      const { hash } = await submitAddKeySlotAsGuardian(ownerSignedTx.trim(), guardian);
      const slots = await readKeySlots(preview.pot.pot_id);
      const mine = slots.find((slot) => slot.pubkeyHex === record.guardianMlDsaPublicKeyHex);
      const updated: GuardianPotRecord = { ...record, slotId: mine?.id ?? record.slotId };
      saveGuardianPot(updated);
      setRecord(updated);
      setKeyAdded(
        mine
          ? `Your key is in the vault (slot ${mine.id}). Transaction ${hash}`
          : `Transaction ${hash} was submitted. Your key will appear when the pot next loads.`,
      );
    } catch (e) {
      setKeyStepError(e instanceof Error ? e.message : "Your key could not be added.");
    }
  };

  return (
    <div className="demo-site app-site">
      <div className="testnet-banner" role="status">
        <div className="container testnet-banner-inner">
          <span className="testnet-banner-label">TESTNET ONLY</span>
          <span className="testnet-banner-text">Testnet only. Not audited. No real funds held.</span>
        </div>
      </div>

      <main className="app-main">
        <div className="container app-stack" style={{ maxWidth: 640 }}>
          <section className="app-card">
            <p className="app-kicker">Guardian invite</p>
            {loadError && <p role="alert">{loadError}</p>}
            {!preview && !loadError && <p className="muted">Checking your invite…</p>}
            {preview && (
              <>
                <h1 className="app-title" style={{ fontSize: 34 }}>{preview.pot.name}</h1>
                <p className="app-lead">
                  You have been invited to be a guardian of this {preview.pot.token} pot.
                </p>
                {preview.status === "expired" && !joined && (
                  <p role="alert">This invite has expired. Ask the owner for a new link.</p>
                )}
                {preview.status === "joined" && !joined && (
                  <p role="alert">This invite has already been used.</p>
                )}

                {!joined && preview.status === "waiting" && (
                  <>
                    <div className="app-field">
                      <label htmlFor="guardian-name">Your name</label>
                      <input
                        id="guardian-name"
                        type="text"
                        value={name}
                        maxLength={80}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your name"
                      />
                      <p className="app-field-hint">
                        This name shows on the pot for the owner and other members. Keys for this device are
                        created here and stay in this browser.
                      </p>
                    </div>
                    {error && <p role="alert">{error}</p>}
                    <div className="app-actions">
                      <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void accept()}>
                        {busy ? "Joining…" : "Accept invite"}
                      </button>
                    </div>
                  </>
                )}

                {joined && record && (
                  <>
                    <p className="app-status-text" style={{ marginTop: 12 }}>
                      You are in as <strong>{record.displayName}</strong>. This pot is now in your list.
                    </p>

                    {!keyAdded && (
                      <div style={{ marginTop: 16 }}>
                        <h2 style={{ margin: "0 0 8px", fontFamily: "var(--font-display), Georgia, serif" }}>
                          Add your key to the vault
                        </h2>
                        <p className="muted" style={{ marginTop: 0 }}>
                          Prepare the transaction that adds your key, send it to the owner to sign, then sign and
                          submit it here. The owner makes you the guardian official afterwards.
                        </p>
                        <div className="app-actions">
                          <button className="btn" type="button" disabled={checking} onClick={() => void checkOfficial()}>
                            {checking ? "Checking…" : "Check guardian status"}
                          </button>
                          {!preparedTx && (
                            <button className="btn btn-primary" type="button" onClick={() => void prepareTx()}>
                              Prepare your key transaction
                            </button>
                          )}
                        </div>
                        {isOfficial && (
                          <p className="muted" style={{ marginTop: 6 }}>You are the guardian on-chain for this pot.</p>
                        )}
                        <div className="app-field" style={{ maxWidth: "none" }}>
                          <label htmlFor="my-key-hex">Your public key (share this with the pot owner)</label>
                          <textarea
                            id="my-key-hex"
                            readOnly
                            rows={3}
                            value={record.guardianMlDsaPublicKeyHex}
                            style={{ fontFamily: "var(--font-mono), monospace", fontSize: 12 }}
                          />
                          <CopyButton text={record.guardianMlDsaPublicKeyHex} label="Copy your public key" />
                        </div>
                        {preparedTx && (
                          <>
                            <p className="muted">
                              Send this transaction to the pot owner. They sign it and send it back to you.
                            </p>
                            <textarea
                              readOnly
                              rows={4}
                              value={preparedTx}
                              style={{ width: "100%", fontFamily: "var(--font-mono), monospace", fontSize: 12 }}
                            />
                            <div className="app-actions">
                              <CopyButton text={preparedTx} label="Copy transaction for owner" />
                            </div>
                            <div className="app-field" style={{ maxWidth: "none" }}>
                              <label htmlFor="owner-signed-tx">Owner-signed transaction</label>
                              <textarea
                                id="owner-signed-tx"
                                rows={4}
                                value={ownerSignedTx}
                                onChange={(e) => setOwnerSignedTx(e.target.value)}
                                style={{ fontFamily: "var(--font-mono), monospace", fontSize: 12 }}
                              />
                            </div>
                            <div className="app-actions">
                              <button className="btn btn-primary" type="button" onClick={() => void finishKeyStep()}>
                                Sign and add my key
                              </button>
                            </div>
                          </>
                        )}
                        {keyStepError && <p role="alert">{keyStepError}</p>}
                      </div>
                    )}
                    {keyAdded && <p className="app-status-text" style={{ marginTop: 12 }}>{keyAdded}</p>}

                    <div className="app-actions">
                      <Link className="btn btn-primary" href={`/app/pot/${preview.pot.pot_id}`}>Open the pot</Link>
                      <Link className="btn" href="/app">My pots</Link>
                    </div>
                  </>
                )}
              </>
            )}
          </section>
        </div>
      </main>

      <footer className="footer demo-footer">
        <div className="container footer-inner demo-footer-inner">
          <div className="footer-brand">
            <p className="footer-name">QuantaVault</p>
            <p className="footer-tag">Post-quantum custody policies for a family&apos;s savings on Stellar.</p>
          </div>
          <div className="footer-meta">
            <p className="footer-banner demo-honesty">Testnet only. Not audited. No real funds held.</p>
            <p className="footer-note">Powered by QuantaVault. Running on the Quanta protocol.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function InvitePage() {
  return (
    <Suspense fallback={<div className="demo-site app-site"><main className="app-main"><div className="container"><p className="muted">Checking invite…</p></div></main></div>}>
      <InviteInner />
    </Suspense>
  );
}
