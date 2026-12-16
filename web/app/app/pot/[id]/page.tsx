"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { MotionConfig, AnimatePresence, motion } from "motion/react";
import { readKeySlots, readPotState, readTokenBalance, type KeySlot, type PotState } from "../../../../lib/readPot";
import { explorerTx } from "../../../../lib/stellar";
import {
  appendActivity,
  clearPot,
  defaultSacForToken,
  loadActivity,
  loadGuardianPot,
  loadPot,
  type GuardianPotRecord,
  type PotActivity,
  type StoredPot,
} from "../../../../lib/potStore";
import {
  fundPot,
  paySchoolFees,
  type ActionResult,
} from "../../../../lib/potActions";
import { formatAmount, parseUnits, type TokenSymbol } from "../../../../lib/amounts";
import { CopyButton, ShortIdWithCopy, formatFriendlyDate, shortId } from "../../ui";
import { pollBalanceValue } from "../../../../lib/balanceRetry";
import Tick from "../../../../components/Tick";
import { usePrefersReducedMotion } from "../../../../components/usePrefersReducedMotion";
import { approveSigningMessage, freshNonceAndTimestamp, inviteSigningMessage, pendingSigningMessage } from "../../../../lib/inviteMessage";
import { buildSpendPayload, bytesToHex, hexToBytes } from "../../../../lib/payload";
import { buildWalletFundTx, isValidTxHash, pollTxConfirmed } from "../../../../lib/wallet";
import { connectViaKit, disconnectKit, signWithKit } from "../../../../lib/walletKit";
import { useVisiblePolling } from "../../../../lib/useVisiblePolling";
import { addKeySlotAsOwner, setGuardianOnChain, signAuthEntryForSigner } from "../../../../lib/guardianKey";

type ApiMember = { public_key: string; role: string; display_name: string; joined_at: string };
type ApiPayment = {
  tx_hash: string; kind: string; amount_units: string; token: TokenSymbol;
  from_address: string; to_address: string | null; purpose: string | null;
  funded_by_name: string | null; ledger: number; confirmed_at: string;
};
type ApiInvite = { role: string; created_at: string; expires_at: string; status: string };
type ApiPending = {
  id: string; amount_units: string; token: TokenSymbol; purpose: string | null;
  requested_by: string; status: string; approved_by: string | null; tx_hash: string | null; created_at: string;
  recipient_public_key: string | null; payload_hex: string | null;
  guardian_ml_sig_hex: string | null; guardian_ml_slot_id: number | null;
};
type ApiDetails = { members: ApiMember[]; invites: ApiInvite[]; payments: ApiPayment[]; pendingPayments: ApiPending[] };

function AnimatedBalance({ units, token, reduced }: { units: bigint | null; token: TokenSymbol | null; reduced: boolean }) {
  // Show the reconciled value immediately: a counting tween displays
  // intermediate figures that look like different balances.
  if (units === null) return <p className="app-pot-balance" style={{ fontSize: 40 }}>{token ? "…" : "Not available here"}</p>;
  return (
    <motion.p
      key={units.toString()}
      className="app-pot-balance"
      style={{ fontSize: 40 }}
      aria-label={formatAmount(units, token)}
      initial={reduced ? false : { opacity: 0.4 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
    >
      {formatAmount(units, token)}
    </motion.p>
  );
}

function ResultNote({ title, result }: { title: string; result: ActionResult }) {
  const tone = result.status === "SUCCESS" ? "app-success" : result.status === "FAILED" ? "app-error" : "";
  return (
    <div className={`app-status ${tone}`} aria-live="polite">
      <p className="app-status-text" style={{ margin: 0 }}>
        {result.status === "SUCCESS"
          ? `${title} — done. `
          : result.submitted
            ? `${title} — something went wrong. `
            : `${title} — stopped before sending. `}
        {result.error || ""}
      </p>
      {result.prep && (
        <p className="app-status-text" style={{ marginTop: 6 }}>
          Before that: {result.prep.label}{" "}
          <a className="scene-link" href={result.prep.explorer} target="_blank" rel="noopener noreferrer">
            View on explorer
          </a>
        </p>
      )}
      {result.status === "SUCCESS" && result.hash && (
        <div className="app-status-text" style={{ marginTop: 6 }}>
          <Tick />{" "}
          <a className="scene-link" href={result.explorer} target="_blank" rel="noopener noreferrer">
            View transaction on explorer
          </a>
        </div>
      )}
    </div>
  );
}

type PanelKind = "fund" | "pay" | null;

function PotPageInner() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : Array.isArray(params?.id) ? params.id[0] : "";
  const [state, setState] = useState<PotState | null>(null);
  const [keySlots, setKeySlots] = useState<KeySlot[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pot, setPot] = useState<StoredPot | null>(null);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [balanceUpdating, setBalanceUpdating] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  const [activity, setActivity] = useState<PotActivity[]>([]);
  const [panel, setPanel] = useState<PanelKind>(null);
  const [amountText, setAmountText] = useState("");
  const [panelError, setPanelError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearMessage, setClearMessage] = useState<string | null>(null);
  const [fundBusy, setFundBusy] = useState(false);
  const [payBusy, setPayBusy] = useState(false);
  const [fundResult, setFundResult] = useState<ActionResult | null>(null);
  const [payResult, setPayResult] = useState<ActionResult | null>(null);
  const [apiDetails, setApiDetails] = useState<ApiDetails | null>(null);
  const [inviteLinkText, setInviteLinkText] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [payPurpose, setPayPurpose] = useState("School fees");
  const [guardianTxInput, setGuardianTxInput] = useState("");
  const [ownerSignedTx, setOwnerSignedTx] = useState<string | null>(null);
  const [guardianTxError, setGuardianTxError] = useState<string | null>(null);
  const [setGuardianBusy, setSetGuardianBusy] = useState(false);
  const [setGuardianResult, setSetGuardianResult] = useState<string | null>(null);
  const [guardianRecord, setGuardianRecord] = useState<GuardianPotRecord | null>(null);
  const [pendingNotice, setPendingNotice] = useState<string | null>(null);
  const [pendingBusyId, setPendingBusyId] = useState<string | null>(null);
  const [updatedText, setUpdatedText] = useState<string | null>(null);
  const prevBalanceRef = useRef<bigint | null>(null);
  const balanceRequestRef = useRef(0);
  const prevPaymentsCountRef = useRef<number | null>(null);
  const lastChangeAtRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      setWalletAddress(window.localStorage.getItem(`quanta-vault:wallet:${id}`));
    } catch {
      setWalletAddress(null);
    }
    const loaded = loadPot(id);
    setPot(loaded);
    if (loaded && loaded.contractId === id) {
      // Pots created before registration existed join the index on first
      // load, so their payments can be recorded like any other pot.
      void fetch("/api/pots", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          potId: loaded.contractId,
          name: loaded.name ?? "Family pot",
          token: loaded.token,
          tokenSacId: loaded.tokenSacId,
          createdAt: loaded.createdAt,
          ownerPublicKey: loaded.parentPublicKey,
        }),
      }).catch(() => {});
    }
    setGuardianRecord(loadGuardianPot(id));
    setActivity(loadActivity(id));
    setApiDetails(null);
    setUpdatedText(null);
    prevBalanceRef.current = null;
    prevPaymentsCountRef.current = null;
    lastChangeAtRef.current = null;
    setGuardianTxInput("");
    setOwnerSignedTx(null);
    setInviteLinkText(null);
  }, [id]);

  const refreshApiDetails = async (potId: string) => {
    try {
      const res = await fetch(`/api/pots/${potId}`);
      if (!res.ok) {
        setApiDetails(null);
        return;
      }
      const data = await res.json();
      const payments: ApiPayment[] = data.payments ?? [];
      if (prevPaymentsCountRef.current !== null && payments.length !== prevPaymentsCountRef.current) {
        markUpdated();
      }
      prevPaymentsCountRef.current = payments.length;
      setApiDetails({ members: data.members ?? [], invites: data.invites ?? [], payments, pendingPayments: data.pendingPayments ?? [] });
    } catch {
      // The shared index is optional locally; chain reads still work.
    }
  };

  const markUpdated = () => {
    lastChangeAtRef.current = Date.now();
    setUpdatedText("Updated just now");
  };

  // Keep the "Updated …" label honest as time passes.
  useEffect(() => {
    const timer = setInterval(() => {
      const at = lastChangeAtRef.current;
      if (at === null) return;
      setUpdatedText(Date.now() - at < 20000 ? "Updated just now" : `Updated ${formatFriendlyDate(new Date(at).toISOString())}`);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/pots/${id}`);
        if (cancelled) return;
        if (!res.ok) {
          setApiDetails(null);
          return;
        }
        const data = await res.json();
        if (!cancelled) {
          const payments: ApiPayment[] = data.payments ?? [];
          prevPaymentsCountRef.current = payments.length;
          setApiDetails({ members: data.members ?? [], invites: data.invites ?? [], payments, pendingPayments: data.pendingPayments ?? [] });
        }
      } catch {
        // The shared index is optional locally; chain reads still work.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    if (!id) return;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const read = await readPotState(id);
        if (!cancelled) setState(read);
        try {
          const slots = await readKeySlots(id);
          if (!cancelled) setKeySlots(slots);
        } catch {
          if (!cancelled) setKeySlots([]);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const applyBalance = (requestId: number, value: bigint) => {
    if (requestId !== balanceRequestRef.current) return; // a newer read already won
    if (prevBalanceRef.current !== null && value !== prevBalanceRef.current) markUpdated();
    prevBalanceRef.current = value;
    setBalance(value);
  };

  const refreshBalance = async (record: { contractId: string; tokenSacId: string } | null) => {
    if (!record) return;
    const requestId = ++balanceRequestRef.current;
    try {
      const value = await readTokenBalance(record.contractId, record.tokenSacId);
      applyBalance(requestId, value);
    } catch {
      // Keep the last known balance; the action result still reports its own read.
    }
  };

  // After a confirmed payment, re-read until the balance matches the value
  // expected from that transaction, so a stale figure is never final.
  const refreshBalanceWithRetry = async (record: { contractId: string; tokenSacId: string }, expected: bigint | null) => {
    const requestId = ++balanceRequestRef.current;
    setBalanceUpdating(true);
    try {
      const value = await pollBalanceValue(
        () => readTokenBalance(record.contractId, record.tokenSacId),
        expected,
        { attempts: 3, delayMs: 1500, onRead: (v) => applyBalance(requestId, v) },
      );
      applyBalance(requestId, value);
    } catch {
      // Keep the last known balance.
    } finally {
      setBalanceUpdating(false);
    }
  };

  useEffect(() => {
    if (pot) void refreshBalance(pot);
    else if (guardianRecord)
      void refreshBalance({ contractId: id, tokenSacId: guardianRecord.tokenSacId || defaultSacForToken(guardianRecord.token) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pot?.contractId, guardianRecord?.potId]);

  const token: TokenSymbol | null = pot?.token ?? guardianRecord?.token ?? null;
  const viewerPublicKey = pot?.parentPublicKey ?? guardianRecord?.publicKey ?? null;
  const apiMemberForViewer = viewerPublicKey
    ? (apiDetails?.members ?? []).find((m) => m.public_key === viewerPublicKey)
    : undefined;
  const viewerRole: "owner" | "guardian" | "member" | null =
    apiMemberForViewer?.role === "owner" || apiMemberForViewer?.role === "guardian" || apiMemberForViewer?.role === "member"
      ? (apiMemberForViewer.role as "owner" | "guardian" | "member")
      : pot
        ? "owner"
        : guardianRecord
          ? (guardianRecord.role ?? "guardian")
          : null;
  const isOwnerViewer = viewerRole === "owner";
  const isGuardianViewer = viewerRole === "guardian";
  const isMemberViewer = viewerRole === "member";
  const canFund = isOwnerViewer || isMemberViewer;
  const fundSecret = pot?.parentSecret ?? guardianRecord?.guardianEdSecret ?? null;
  const fundSacId = pot?.tokenSacId ?? (guardianRecord ? guardianRecord.tokenSacId || defaultSacForToken(guardianRecord.token) : "");

  const busy = fundBusy || payBusy;

  const refreshState = async () => {
    try {
      setState(await readPotState(id));
    } catch {
      // Keep the last good read.
    }
  };

  // Live updates: poll the index and on-chain state every 12 seconds while
  // this tab is visible (useVisiblePolling pauses when hidden).
  useVisiblePolling(() => {
    void refreshApiDetails(id);
    void refreshState();
    if (pot) void refreshBalance(pot);
    else if (guardianRecord)
      void refreshBalance({ contractId: id, tokenSacId: guardianRecord.tokenSacId || defaultSacForToken(guardianRecord.token) });
  }, 12000, !!id);

  const openPanel = (kind: Exclude<PanelKind, null>) => {
    setPanel(kind);
    setPanelError(null);
    setAmountText("");
    if (kind === "pay") setPayPurpose("");
  };

  const parsePanelAmount = (): bigint | null => {
    try {
      const value = parseUnits(amountText);
      if (value <= BigInt(0)) {
        setPanelError("Enter an amount above zero.");
        return null;
      }
      setPanelError(null);
      return value;
    } catch (e) {
      setPanelError(e instanceof Error ? e.message : "Check the amount and try again.");
      return null;
    }
  };

  const liveAmount: bigint | null = (() => {
    if (!amountText.trim()) return null;
    try {
      const v = parseUnits(amountText);
      return v > BigInt(0) ? v : null;
    } catch {
      return null;
    }
  })();
  const amountInlineError =
    amountText.trim() && liveAmount === null
      ? "Enter an amount above zero, with at most 7 decimal places."
      : null;
  const overLimit = panel === "pay" && liveAmount !== null && state !== null && liveAmount > state.perTxCap;

  const recordActivity = (label: string, amount: bigint, result: ActionResult, purpose?: string | null) => {
    if (result.status !== "SUCCESS" || !result.hash || !result.explorer || !token) return;
    const next = appendActivity(id, {
      label,
      amountUnits: amount.toString(),
      token,
      hash: result.hash,
      explorer: result.explorer,
      at: new Date().toISOString(),
      purpose: purpose ?? null,
    });
    setActivity(next);
  };

  const reportPayment = async (kind: "fund" | "spend", result: ActionResult, amount: bigint, purpose: string | null, fundedByName?: string | null) => {
    if (!result.hash) return;
    try {
      await fetch("/api/payments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ txHash: result.hash, potId: id, kind, purpose, fundedByName: fundedByName ?? null }),
      });
    } catch {
      // Local activity still records the payment in this browser.
    }
    void refreshApiDetails(id);
    void amount;
  };

  const createGuardianInvite = async (role: "guardian" | "member" = "guardian") => {
    if (!pot || pot.contractId !== id) return;
    setInviteBusy(true);
    setInviteError(null);
    try {
      const { Keypair } = await import("@stellar/stellar-sdk");
      const owner = Keypair.fromSecret(pot.parentSecret);
      const { nonce, timestamp } = freshNonceAndTimestamp();
      const message = new TextEncoder().encode(inviteSigningMessage(id, nonce, timestamp));
      const signature = Buffer.from(Array.from(owner.sign(message as never))).toString("base64");
      const res = await fetch("/api/invites", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ potId: id, nonce, timestamp, signature, role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Invite could not be created.");
      const link = `${window.location.origin}/invite/${data.token}`;
      setInviteLinkText(link);
      try {
        window.localStorage.setItem(`quanta-vault:invite:v1:${id}`, JSON.stringify({ token: data.token, createdAt: new Date().toISOString() }));
      } catch {}
      void refreshApiDetails(id);
    } catch (e) {
      setInviteError(e instanceof Error ? e.message : "Invite could not be created.");
    } finally {
      setInviteBusy(false);
    }
  };

  const onSetGuardianOfficial = async (newGuardianAddress: string) => {
    if (!pot || pot.contractId !== id) return;
    setSetGuardianBusy(true);
    setSetGuardianResult(null);
    setGuardianTxError(null);
    try {
      const { Keypair } = await import("@stellar/stellar-sdk");
      const slots = await readKeySlots(id);
      const guardianSlot = slots.find(
        (slot) => slot.scheme === "MlDsa65" && slot.active && slot.pubkeyHex !== pot.guardianMlDsaPublicKeyHex,
      );
      if (!guardianSlot) {
        throw new Error("Add the guardian's key to the vault first, then make them official.");
      }
      const result = await setGuardianOnChain({
        contractId: id,
        owner: Keypair.fromSecret(pot.parentSecret),
        currentGuardian: Keypair.fromSecret(pot.guardianEdSecret),
        newGuardianAddress,
        guardianMlSlotId: guardianSlot.id,
      });
      setSetGuardianResult(`Guardian made official. Transaction ${result.hash}`);
      await refreshState();
    } catch (e) {
      setGuardianTxError(e instanceof Error ? e.message : "Could not update the guardian.");
    } finally {
      setSetGuardianBusy(false);
    }
  };

  const [memberKeyHex, setMemberKeyHex] = useState("");
  const [memberKeyBusy, setMemberKeyBusy] = useState(false);
  const [memberKeyResult, setMemberKeyResult] = useState<string | null>(null);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [walletBusy, setWalletBusy] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [walletMenuOpen, setWalletMenuOpen] = useState(false);
  const [walletDoneHash, setWalletDoneHash] = useState<string | null>(null);
  const [walletAmount, setWalletAmount] = useState("");
  const [manualHash, setManualHash] = useState("");

  const onAddMemberKey = async () => {
    if (!pot || pot.contractId !== id) return;
    setMemberKeyBusy(true);
    setMemberKeyResult(null);
    setGuardianTxError(null);
    try {
      const { Keypair } = await import("@stellar/stellar-sdk");
      const hex = memberKeyHex.trim().toLowerCase();
      if (!/^[0-9a-f]+$/.test(hex) || hex.length !== 3904) {
        throw new Error("Paste the member's full key (1952 bytes as hex) from their invite page.");
      }
      const result = await addKeySlotAsOwner({
        contractId: id,
        owner: Keypair.fromSecret(pot.parentSecret),
        currentGuardian: Keypair.fromSecret(pot.guardianEdSecret),
        mlDsaPublicKey: hexToBytes(hex),
      });
      setMemberKeyResult(`Member key added. Transaction ${result.hash}`);
    } catch (e) {
      setGuardianTxError(e instanceof Error ? e.message : "Could not add the member key.");
    } finally {
      setMemberKeyBusy(false);
    }
  };

  const onSignGuardianTx = async () => {
    if (!pot || pot.contractId !== id) return;
    setGuardianTxError(null);
    setOwnerSignedTx(null);
    try {
      const { Keypair } = await import("@stellar/stellar-sdk");
      const xdr = guardianTxInput.trim();
      if (!xdr) throw new Error("Paste the guardian's transaction first.");
      const signed = await signAuthEntryForSigner(
        xdr,
        Keypair.fromSecret(pot.parentSecret),
        Keypair.fromSecret(pot.guardianEdSecret),
      );
      setOwnerSignedTx(signed);
    } catch (e) {
      setGuardianTxError(e instanceof Error ? e.message : "Could not sign that transaction.");
    }
  };

  const createPendingApproval = async (amount: bigint) => {
    if (!pot || pot.contractId !== id) return;
    try {
      const { Keypair } = await import("@stellar/stellar-sdk");
      const owner = Keypair.fromSecret(pot.parentSecret);
      const school = Keypair.random();
      const pendingId = crypto.randomUUID();
      const payloadNonce = BigInt(Date.now());
      const payloadExpiryS = BigInt(Math.floor(Date.now() / 1000) + 3600);
      const payload = buildSpendPayload(id, BigInt(0), amount, pot.tokenSacId, school.publicKey(), payloadNonce, payloadExpiryS);
      const { nonce, timestamp } = freshNonceAndTimestamp();
      const message = Buffer.from(pendingSigningMessage(id, amount.toString(), nonce, timestamp), "utf8");
      const signature = Buffer.from(Array.from(owner.sign(message as never))).toString("base64");
      const res = await fetch("/api/pending-payments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: pendingId,
          potId: id,
          amountUnits: amount.toString(),
          purpose: payPurpose.trim() || null,
          recipientPublicKey: school.publicKey(),
          payloadHex: bytesToHex(payload),
          nonce,
          timestamp,
          signature,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not send this for approval.");
      // Keep the throwaway recipient secret on this device only, so the
      // account can be funded and given a USDC trustline at send time.
      try {
        window.localStorage.setItem(`quanta-vault:pending-recipient:v1:${pendingId}`, school.secret());
      } catch {}
      setPendingNotice("Sent to your guardian for approval. Nothing has been paid yet.");
      setPanel(null);
      void refreshApiDetails(id);
    } catch (e) {
      setPanelError(e instanceof Error ? e.message : "Could not send this for approval.");
    }
  };

  const approvePending = async (pending: ApiPending) => {
    if (!guardianRecord) return;
    setPendingBusyId(pending.id);
    try {
      if (guardianRecord.slotId === null || guardianRecord.slotId === undefined) {
        throw new Error("Your key is not in the vault yet. Add it first, then approve payments.");
      }
      if (!pending.payload_hex) throw new Error("This payment has no stored payload to sign.");
      const { Keypair } = await import("@stellar/stellar-sdk");
      const { ml_dsa65 } = await import("@noble/post-quantum/ml-dsa");
      const guardian = Keypair.fromSecret(guardianRecord.guardianEdSecret);
      const payload = hexToBytes(pending.payload_hex);
      const mlSig = ml_dsa65.sign(
        hexToBytes(guardianRecord.guardianMlDsaSecretHex),
        payload,
        new TextEncoder().encode("QuantaVault:v1:spend"),
      );
      const { nonce, timestamp } = freshNonceAndTimestamp();
      const message = Buffer.from(approveSigningMessage(pending.id, nonce, timestamp), "utf8");
      const signature = Buffer.from(Array.from(guardian.sign(message as never))).toString("base64");
      const res = await fetch(`/api/pots/${id}/pending/${pending.id}/approve`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          approverPublicKey: guardianRecord.publicKey,
          mlSignatureHex: bytesToHex(mlSig),
          mlSlotId: guardianRecord.slotId,
          nonce,
          timestamp,
          signature,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Approval failed.");
      void refreshApiDetails(id);
    } catch (e) {
      setPendingNotice(e instanceof Error ? e.message : "Approval failed.");
    } finally {
      setPendingBusyId(null);
    }
  };

  const executePendingSpend = async (pending: ApiPending) => {
    if (!pot || pot.contractId !== id) return;
    setPendingBusyId(pending.id);
    setPayResult(null);
    try {
      if (!pending.payload_hex || !pending.guardian_ml_sig_hex || pending.guardian_ml_slot_id === null) {
        throw new Error("This payment has no guardian signature yet.");
      }
      const { Keypair } = await import("@stellar/stellar-sdk");
      const schoolSecret = window.localStorage.getItem(`quanta-vault:pending-recipient:v1:${pending.id}`);
      const schoolKeypair = schoolSecret ? Keypair.fromSecret(schoolSecret) : undefined;
      const amount = BigInt(pending.amount_units);
      const result = await paySchoolFees({
        contractId: id,
        parentSecret: pot.parentSecret,
        opsEdSecret: pot.opsEdSecret,
        spendPayload: hexToBytes(pending.payload_hex),
        mlSignature: { slotId: pending.guardian_ml_slot_id, signature: hexToBytes(pending.guardian_ml_sig_hex) },
        recipientPublicKey: pending.recipient_public_key ?? undefined,
        schoolKeypair,
        token: pot.token,
        tokenSacId: pot.tokenSacId,
        amountUnits: amount,
      });
      setPayResult(result);
      if (result.status === "SUCCESS" && result.hash) {
        await reportPayment("spend", result, amount, pending.purpose);
        await fetch(`/api/pots/${id}/pending/${pending.id}/execute`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ txHash: result.hash }),
        }).catch(() => {});
        recordActivity("Paid school fees", amount, result, pending.purpose);
        await refreshState();
        await refreshApiDetails(id);
      }
    } finally {
      setPendingBusyId(null);
    }
  };

  const connectWallet = async () => {
    setWalletBusy(true);
    setWalletError(null);
    setWalletDoneHash(null);
    try {
      const withTimeout = async <T,>(promise: Promise<T>, ms: number): Promise<T> =>
        Promise.race([
          promise,
          new Promise<T>((_, reject) =>
            setTimeout(() => reject(new Error("Wallet connection timed out. Unlock your wallet and try again.")), ms),
          ),
        ]);
      const { address } = await withTimeout(connectViaKit(), 120000);
      if (!address) throw new Error("Wallet connection was cancelled or failed.");
      setWalletAddress(address);
      try {
        window.localStorage.setItem(`quanta-vault:wallet:${id}`, address);
      } catch {}
      setWalletMenuOpen(false);
    } catch (e) {
      setWalletError(e instanceof Error ? e.message : "Wallet connection failed.");
    } finally {
      setWalletBusy(false);
    }
  };

  const disconnectWallet = async () => {
    setWalletAddress(null);
    setWalletMenuOpen(false);
    setWalletDoneHash(null);
    try {
      window.localStorage.removeItem(`quanta-vault:wallet:${id}`);
    } catch {}
    await disconnectKit();
  };

  const fundWithWallet = async () => {
    if (!walletAddress || !token) return;
    setWalletBusy(true);
    setWalletError(null);
    try {
      let amount: bigint;
      try {
        amount = parseUnits(walletAmount);
      } catch {
        throw new Error("Enter an amount above zero, with at most 7 decimal places.");
      }
      if (amount <= BigInt(0)) throw new Error("Enter an amount above zero, with at most 7 decimal places.");
      const { rpc, Networks, TransactionBuilder } = await import("@stellar/stellar-sdk");
      const server = new rpc.Server("https://soroban-testnet.stellar.org");
      let account;
      try {
        account = await server.getAccount(walletAddress);
      } catch {
        throw new Error("This wallet account is not on testnet yet. Fund it with Friendbot first.");
      }
      const unsigned = buildWalletFundTx({
        walletAddress,
        potId: id,
        tokenSacId: fundSacId,
        amountUnits: amount,
        sequenceNumber: account.sequenceNumber(),
      });
      const sim = await server.simulateTransaction(unsigned);
      if (rpc.Api.isSimulationError(sim)) {
        throw new Error(`Simulation failed: ${String((sim as unknown as { error?: unknown }).error || "unknown error")}`);
      }
      const assembled = rpc.assembleTransaction(unsigned, sim).build();
      const signedTxXdr = await signWithKit(assembled.toXDR(), walletAddress);
      if (!signedTxXdr) throw new Error("Wallet signing was cancelled or failed.");
      const signedTx = TransactionBuilder.fromXDR(signedTxXdr, Networks.TESTNET);
      const sent = await server.sendTransaction(signedTx);
      if (sent.status === "ERROR") {
        const record = sent as unknown as Record<string, unknown>;
        throw new Error(`Send failed: ${record.errorResultXdr || JSON.stringify(sent)}`);
      }
      const hash = String(sent.hash || "");
      if (!hash) throw new Error("Send failed: no transaction hash returned.");
      await pollTxConfirmed(hash);
      const report = await fetch("/api/payments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ txHash: hash, potId: id, kind: "fund", fundedByName: `wallet ${shortId(walletAddress)}` }),
      });
      const reportBody = (await report.json().catch(() => ({}))) as { error?: string };
      if (!report.ok) throw new Error(reportBody.error || "Payment could not be recorded.");
      setWalletDoneHash(hash);
      setWalletAmount("");
      void refreshApiDetails(id);
      void refreshBalance({ contractId: id, tokenSacId: fundSacId });
    } catch (e) {
      setWalletError(e instanceof Error ? e.message : "Wallet payment failed.");
    } finally {
      setWalletBusy(false);
    }
  };

  const recordManualHash = async () => {
    setWalletBusy(true);
    setWalletError(null);
    try {
      const hash = manualHash.trim();
      if (!isValidTxHash(hash)) throw new Error("Paste a full 64-character transaction hash.");
      // Label by the actual sender on the transaction when we can read it.
      let funderLabel: string | null = walletAddress ? `wallet ${shortId(walletAddress)}` : null;
      try {
        const ops = await fetch(
          `https://horizon-testnet.stellar.org/transactions/${hash.toLowerCase()}/operations`,
        ).then((r) => r.json());
        const record = (ops?._embedded?.records ?? [])[0] as { parameters?: { value: string }[] } | undefined;
        const fromParam = record?.parameters?.[2]?.value;
        if (fromParam) {
          const { xdr, Address } = await import("@stellar/stellar-sdk");
          const from = Address.fromScVal(xdr.ScVal.fromXDR(fromParam, "base64")).toString();
          funderLabel = `wallet ${shortId(from)}`;
        }
      } catch {}
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          txHash: hash.toLowerCase(),
          potId: id,
          kind: "fund",
          fundedByName: funderLabel,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "That transaction could not be verified for this pot.");
      setWalletDoneHash(hash.toLowerCase());
      setManualHash("");
      setWalletAmount("");
      void refreshApiDetails(id);
      void refreshBalance({ contractId: id, tokenSacId: fundSacId });
    } catch (e) {
      setWalletError(e instanceof Error ? e.message : "That transaction could not be verified.");
    } finally {
      setWalletBusy(false);
    }
  };

  const onFund = async () => {
    if (!fundSecret || !token || !canFund) return;
    if (pot && pot.contractId !== id) return;
    const amount = parsePanelAmount();
    if (amount === null) return;
    setFundBusy(true);
    setFundResult(null);
    const result = await fundPot({
      contractId: id,
      parentSecret: fundSecret,
      token,
      tokenSacId: fundSacId,
      amountUnits: amount,
    });
    setFundResult(result);
    if (result.status === "SUCCESS") {
      void reportPayment("fund", result, amount, null, isMemberViewer ? guardianRecord?.displayName ?? null : null);
      recordActivity("Added money", amount, result);
      if (result.balance !== undefined) setBalance(result.balance);
      setPanel(null);
      await refreshState();
      const before = balance;
      await refreshBalanceWithRetry({ contractId: id, tokenSacId: fundSacId }, result.balance ?? (before !== null ? before + amount : null));
    }
    setFundBusy(false);
  };

  const onPaySchoolFees = async () => {
    if (!pot || pot.contractId !== id || !isOwnerViewer) return;
    const amount = parsePanelAmount();
    if (amount === null) return;
    if (state && amount > state.perTxCap) {
      setPayBusy(true);
      await createPendingApproval(amount);
      setPayBusy(false);
      return;
    }
    setPayBusy(true);
    setPayResult(null);
    const result = await paySchoolFees({
      contractId: id,
      parentSecret: pot.parentSecret,
      opsEdSecret: pot.opsEdSecret,
      guardianMlDsaSecretHex: pot.guardianMlDsaSecretHex,
      mlSlotId: pot.mlSlotId,
      token: pot.token,
      tokenSacId: pot.tokenSacId,
      amountUnits: amount,
    });
    setPayResult(result);
    if (result.status === "SUCCESS") {
      void reportPayment("spend", result, amount, payPurpose.trim() || null);
      recordActivity("Paid school fees", amount, result, payPurpose.trim() || null);
      if (result.accumulator !== undefined) {
        const accumulator = result.accumulator;
        setState((prev) => (prev ? { ...prev, accumulator } : prev));
      }
      setPanel(null);
      await refreshState();
      const before = balance;
      await refreshBalanceWithRetry(pot, before !== null ? before - amount : null);
    }
    setPayBusy(false);
  };

  const onClearKeys = () => {
    const removed = clearPot(id);
    setPot(null);
    setActivity([]);
    setPanel(null);
    setConfirmClear(false);
    setFundResult(null);
    setPayResult(null);
    setClearMessage(
      removed ? "Keys for this pot were removed from this browser." : "No keys for this pot were stored in this browser.",
    );
  };


  const spent = state?.accumulator ?? BigInt(0);
  const monthlyCap = state?.perPeriodCap ?? BigInt(0);
  const meterPercent = monthlyCap > BigInt(0) ? Math.min(100, Number((spent * BigInt(10000)) / monthlyCap) / 100) : 0;
  const apiMembers = apiDetails?.members ?? [];
  const memberName = (publicKey: string | null | undefined): string | null => {
    if (!publicKey) return null;
    const hit = apiMembers.find((m) => m.public_key === publicKey);
    return hit && hit.display_name !== "Owner" ? hit.display_name : null;
  };
  const joinedGuardian = apiMembers.find((m) => m.role === "guardian") ?? null;
  const chainGuardianIsJoined = !!joinedGuardian && state?.guardian === joinedGuardian.public_key;
  const latestInvite = apiDetails?.invites?.[0] ?? null;
  const apiPayments = apiDetails?.payments ?? [];

  const secondKeySlot = keySlots.find((slot) => slot.scheme === "MlDsa65");
  const hasKeys = !!pot && pot.contractId === id;

  return (
    <div className="demo-site app-site">
      <div className="testnet-banner" role="status">
        <div className="container testnet-banner-inner">
          <span className="testnet-banner-label">TESTNET ONLY</span>
          <span className="testnet-banner-text">Testnet only. Not audited. No real funds held.</span>
        </div>
      </div>

      <header className="site-header demo-header">
        <div className="container header-inner">
          <div className="wordmark">
            <Link className="wordmark-name" href="/">QuantaVault</Link>
            <span className="wordmark-tag">Family pot</span>
          </div>
          <div className="demo-header-right">
            <span className="powered-badge">Powered by QuantaVault</span>
            <div style={{ position: "relative" }}>
              {!walletAddress ? (
                <button className="btn btn-primary" type="button" disabled={walletBusy} onClick={() => void connectWallet()}>
                  {walletBusy ? "Connecting…" : "Connect wallet"}
                </button>
              ) : (
                <button
                  className="btn"
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={walletMenuOpen}
                  onClick={() => setWalletMenuOpen((open) => !open)}
                >
                  <span className="mono">{shortId(walletAddress)}</span>
                </button>
              )}
              {walletAddress && walletMenuOpen && (
                <div className="app-panel" role="menu" style={{ position: "absolute", right: 0, top: "calc(100% + 8px)", zIndex: 20, minWidth: 220, marginTop: 0 }}>
                  <p className="app-status-text mono" style={{ marginTop: 0 }}>{shortId(walletAddress)}</p>
                  <div className="app-actions" style={{ marginTop: 0 }}>
                    <CopyButton text={walletAddress} label="Copy address" />
                    <button className="btn" type="button" role="menuitem" onClick={() => void disconnectWallet()}>
                      Disconnect
                    </button>
                  </div>
                </div>
              )}
              {walletError && (
                <p className="muted" role="alert" style={{ marginTop: 6, maxWidth: 300 }}>{walletError}</p>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="app-main">
        <MotionConfig reducedMotion="user">
        <div className="container app-stack">
          <section className="app-card">
            <p className="app-kicker">{token ? `${token} pot` : "Family pot"}</p>
            <h1 className="app-title">{pot?.name ?? guardianRecord?.name ?? "Family pot"}</h1>
            <p className="app-lead">
              Pot ID: <ShortIdWithCopy id={id || "(missing)"} />{" "}
              {id && (
                <a className="scene-link" href={`https://stellar.expert/explorer/testnet/contract/${id}`} target="_blank" rel="noopener noreferrer">
                  View on explorer
                </a>
              )}{" "}
              <Link className="btn" href="/app">
                Exit pot
              </Link>
            </p>

            {loading && <p className="muted" style={{ marginTop: 14 }}>Reading this pot…</p>}
            {error && (
              <div className="app-status app-error" aria-live="polite" style={{ marginTop: 14 }}>
                <p className="app-status-label">Could not read this pot</p>
                <p className="app-status-text">{error}</p>
              </div>
            )}

            {state && !error && (
              <>
                <p className="app-kicker" style={{ marginTop: 18 }}>Total balance</p>
                <AnimatedBalance units={balance} token={token} reduced={reducedMotion} />
                {balanceUpdating ? (
                  <p className="muted" style={{ marginTop: 2 }}>Updating balance…</p>
                ) : (
                  updatedText && <p className="muted" style={{ marginTop: 2 }}>{updatedText}</p>
                )}

                <p className="app-status-text" style={{ marginTop: 16 }}>
                  <strong>Limit in the last 24 hours:</strong> {formatAmount(spent, token)} of {formatAmount(monthlyCap, token)} used in the last 24 hours
                </p>
                <div
                  className="app-meter"
                  role="progressbar"
                  aria-label="Limit used in the last 24 hours"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(meterPercent)}
                >
                  <motion.div
                    className="app-meter-fill"
                    initial={reducedMotion ? false : { width: "0%" }}
                    animate={{ width: `${meterPercent}%` }}
                    transition={{ duration: 0.8, ease: "easeOut" }}
                  />
                </div>
                <p className="muted" style={{ marginTop: 6 }}>
                  One payment can be up to {formatAmount(state.perTxCap, token)}.
                </p>

                {(canFund || isOwnerViewer) && (
                  <>
                <div className="app-actions" style={{ marginTop: 0 }}>
                  {canFund && (
                    <button className="btn btn-primary" type="button" disabled={busy} onClick={() => openPanel("fund")}>
                      Add money from this browser
                    </button>
                  )}
                  {isOwnerViewer && (
                    <button className="btn" type="button" disabled={busy} onClick={() => openPanel("pay")}>
                      Pay school fees
                    </button>
                  )}
                </div>
                {pendingNotice && <p className="app-status-text" style={{ marginTop: 10 }}>{pendingNotice}</p>}

                <AnimatePresence>
                {panel && (
                  <motion.div
                    className="app-panel"
                    role="group"
                    aria-label={panel === "fund" ? "Add money from this browser" : "Pay school fees"}
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                  >
                    <h3 style={{ margin: 0, fontFamily: "var(--font-display), Georgia, serif" }}>
                      {panel === "fund" ? "Add money from this browser" : "Pay school fees"}
                    </h3>
                    {panel === "pay" && (
                      <div className="app-field" style={{ marginTop: 6 }}>
                        <label htmlFor="action-purpose">What is this payment for?</label>
                        <input
                          id="action-purpose"
                          type="text"
                          list="purpose-suggestions"
                          value={payPurpose}
                          disabled={busy}
                          onChange={(e) => setPayPurpose(e.target.value)}
                        />
                        <datalist id="purpose-suggestions">
                          <option value="School fees" />
                          <option value="Rent" />
                          <option value="Electricity" />
                          <option value="Other" />
                        </datalist>
                      </div>
                    )}
                    <div className="app-field" style={{ marginTop: 6 }}>
                      <label htmlFor="action-amount">Amount ({token})</label>
                      <input
                        id="action-amount"
                        type="text"
                        inputMode="decimal"
                        value={amountText}
                        disabled={busy}
                        onChange={(e) => setAmountText(e.target.value)}
                      />
                      <p className="app-field-hint">Network fee: a small amount, paid in XLM by your account, on top of this.</p>
                    </div>
                    {amountInlineError && (
                      <p className="app-status-text" role="alert">{amountInlineError}</p>
                    )}
                    {overLimit && (
                      <p className="app-status-text" role="alert">
                        Over {formatAmount(state!.perTxCap, token)} needs your guardian&apos;s approval before it is sent.
                      </p>
                    )}
                    {panelError && (
                      <p className="app-status-text" role="alert" style={{ color: "inherit" }}>{panelError}</p>
                    )}
                    <div className="app-actions">
                      <button
                        className="btn btn-primary"
                        type="button"
                        disabled={busy || liveAmount === null}
                        onClick={() => void (panel === "fund" ? onFund() : onPaySchoolFees())}
                      >
                        {panel === "fund"
                          ? fundBusy
                            ? "Adding money…"
                            : "Confirm and send"
                          : payBusy
                            ? "Paying…"
                            : overLimit
                              ? "Send for approval"
                              : "Confirm and send"}
                      </button>
                      <button className="btn" type="button" disabled={busy} onClick={() => setPanel(null)}>
                        Cancel
                      </button>
                    </div>
                  </motion.div>
                )}
                </AnimatePresence>

                {fundResult && <ResultNote title="Added money" result={fundResult} />}
                {payResult && <ResultNote title="Paid school fees" result={payResult} />}
                  </>
                )}
              </>
            )}
          </section>

          {!viewerPublicKey && (
          <section className="app-card">
            <p className="app-kicker">Actions</p>
            <h2 style={{ margin: "8px 0 10px", fontFamily: "var(--font-display), Georgia, serif" }}>Add money or pay</h2>
                <p className="muted" style={{ marginTop: 0 }}>
                  Keys for this pot are not in this browser. Open this pot from the browser where you created it.
                </p>
                {clearMessage && <p className="muted">{clearMessage}</p>}
                <div className="app-actions">
                  <Link className="btn" href="/app">Back to my pots</Link>
                  <Link className="btn btn-primary" href="/app/new">Create a pot</Link>
                </div>
          </section>
          )}

          {viewerPublicKey && (
            <section className="app-card">
              <p className="app-kicker">Wallet</p>
              <h2 style={{ margin: "8px 0 10px", fontFamily: "var(--font-display), Georgia, serif" }}>Fund from wallet</h2>
              {!walletAddress ? (
                <p className="muted" style={{ marginTop: 0 }}>
                  Connect your wallet above to fund from it.
                </p>
              ) : (
                <>
                  <div className="app-field">
                    <label htmlFor="wallet-amount">Amount ({token})</label>
                    <input
                      id="wallet-amount"
                      type="text"
                      inputMode="decimal"
                      value={walletAmount}
                      disabled={walletBusy}
                      onChange={(e) => setWalletAmount(e.target.value)}
                    />
                  </div>
                  <div className="app-actions">
                    <button className="btn btn-primary" type="button" disabled={walletBusy} onClick={() => void fundWithWallet()}>
                      {walletBusy ? "Funding…" : "Fund from wallet"}
                    </button>
                  </div>
                </>
              )}
              {walletDoneHash && (
                <div className="app-status app-success" aria-live="polite" style={{ marginTop: 10 }}>
                  <p className="app-status-text" style={{ margin: 0 }}>
                    Added money — done.{" "}
                    <a className="scene-link" href={explorerTx(walletDoneHash)} target="_blank" rel="noopener noreferrer">
                      View transaction on explorer
                    </a>
                  </p>
                </div>
              )}
              <div className="app-field" style={{ marginTop: 14 }}>
                <label htmlFor="manual-tx-hash">Already paid? Paste the transaction hash</label>
                <input
                  id="manual-tx-hash"
                  type="text"
                  value={manualHash}
                  disabled={walletBusy}
                  onChange={(e) => setManualHash(e.target.value)}
                  style={{ fontFamily: "var(--font-mono), monospace", fontSize: 13 }}
                />
                <p className="app-field-hint">We check it on Horizon before recording it.</p>
              </div>
              <div className="app-actions">
                <button className="btn" type="button" disabled={walletBusy} onClick={() => void recordManualHash()}>
                  Add payment by hash
                </button>
              </div>
            </section>
          )}

          {(apiDetails?.pendingPayments ?? []).length > 0 && (
            <section className="app-card">
              <p className="app-kicker">Approvals</p>
              <h2 style={{ margin: "8px 0 10px", fontFamily: "var(--font-display), Georgia, serif" }}>Payments waiting for approval</h2>
              <ul className="app-activity">
                {(apiDetails?.pendingPayments ?? []).map((pending) => (
                  <li key={pending.id}>
                    <strong>{formatAmount(BigInt(pending.amount_units), pending.token)}</strong>
                    <span className="muted">{pending.purpose ? `for ${pending.purpose}` : ""}</span>
                    <span className="muted">
                      {pending.status === "pending"
                        ? "Waiting for guardian approval"
                        : pending.status === "approved"
                          ? "Approved — ready to send"
                          : "Paid"}
                    </span>
                    {isGuardianViewer && pending.status === "pending" && (
                      <button className="btn btn-primary" type="button" disabled={pendingBusyId === pending.id} onClick={() => void approvePending(pending)}>
                        {pendingBusyId === pending.id ? "Approving…" : "Approve"}
                      </button>
                    )}
                    {isOwnerViewer && pending.status === "approved" && (
                      <button className="btn btn-primary" type="button" disabled={pendingBusyId === pending.id} onClick={() => void executePendingSpend(pending)}>
                        {pendingBusyId === pending.id ? "Sending…" : "Send payment"}
                      </button>
                    )}
                    {pending.status === "executed" && pending.tx_hash && (
                      <a className="scene-link" href={`https://stellar.expert/explorer/testnet/tx/${pending.tx_hash}`} target="_blank" rel="noopener noreferrer">
                        View transaction
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="app-card">
            <p className="app-kicker">History</p>
            <h2 style={{ margin: "8px 0 10px", fontFamily: "var(--font-display), Georgia, serif" }}>Recent activity</h2>
            {apiPayments.length > 0 ? (
              <ul className="app-activity">
                {apiPayments.map((payment) => (
                  <li key={payment.tx_hash}>
                    <strong>{payment.kind === "fund" ? "Added money" : "Paid school fees"}</strong>
                    <span>{formatAmount(BigInt(payment.amount_units), payment.token)}</span>
                    <span className="muted">
                      {payment.kind === "fund" ? "from " : ""}
                      {payment.kind === "fund"
                        ? payment.funded_by_name ?? memberName(payment.from_address) ?? shortId(payment.from_address)
                        : payment.purpose ? `for ${payment.purpose}` : ""}
                    </span>
                    <span className="muted">{formatFriendlyDate(payment.confirmed_at)}</span>
                    <a className="scene-link" href={`https://stellar.expert/explorer/testnet/tx/${payment.tx_hash}`} target="_blank" rel="noopener noreferrer">
                      View transaction
                    </a>
                  </li>
                ))}
              </ul>
            ) : activity.length === 0 ? (
              <p className="muted" style={{ marginTop: 0 }}>No activity recorded in this browser yet.</p>
            ) : (
              <ul className="app-activity">
                {activity.map((entry) => (
                  <li key={entry.id}>
                    <strong>{entry.label}</strong>
                    {entry.amountUnits !== null && <span>{formatAmount(BigInt(entry.amountUnits), entry.token)}</span>}
                    {entry.purpose && <span className="muted">for {entry.purpose}</span>}
                    <span className="muted">{formatFriendlyDate(entry.at)}</span>
                    <a className="scene-link" href={entry.explorer} target="_blank" rel="noopener noreferrer">
                      View transaction
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="app-card">
            <p className="app-kicker">People</p>
            <h2 style={{ margin: "8px 0 10px", fontFamily: "var(--font-display), Georgia, serif" }}>Members</h2>
            <dl className="app-meta">
              <div className="app-meta-row">
                <dt>Owner</dt>
                <dd>
                  {memberName(state?.owner ?? pot?.parentPublicKey) ?? "You"}{" "}
                  <span className="mono" title={state?.owner ?? pot?.parentPublicKey}>
                    ({shortId(state?.owner ?? pot?.parentPublicKey ?? "")})
                  </span>
                </dd>
              </div>
              <div className="app-meta-row">
                <dt>Guardian</dt>
                <dd>
                  {memberName(state?.guardian) ?? (joinedGuardian && state?.guardian === joinedGuardian.public_key ? joinedGuardian.display_name : "Second trusted adult")}{" "}
                  <span className="mono" title={state?.guardian ?? pot?.guardianPublicKey}>
                    ({shortId(state?.guardian ?? pot?.guardianPublicKey ?? "")})
                  </span>
                </dd>
              </div>
              {apiMembers
                .filter((m) => m.public_key !== (state?.owner ?? pot?.parentPublicKey) && m.public_key !== state?.guardian)
                .map((m) => (
                  <div className="app-meta-row" key={m.public_key}>
                    <dt>{m.role === "guardian" ? "Guardian" : "Member"}</dt>
                    <dd>
                      {m.display_name}{" "}
                      <span className="mono" title={m.public_key}>({shortId(m.public_key)})</span>
                    </dd>
                  </div>
                ))}
            </dl>

            {hasKeys && (
              <>
                <div className="app-actions">
                  <button className="btn btn-primary" type="button" disabled={inviteBusy} onClick={() => void createGuardianInvite("guardian")}>
                    {inviteBusy ? "Creating invite…" : "Invite a guardian"}
                  </button>
                  <button className="btn" type="button" disabled={inviteBusy} onClick={() => void createGuardianInvite("member")}>
                    Invite a member
                  </button>
                  {inviteLinkText && <CopyButton text={inviteLinkText} label="Copy invite link" />}
                </div>
                {inviteLinkText && (
                  <p className="app-status-text mono" style={{ marginTop: 8, overflowWrap: "anywhere" }}>{inviteLinkText}</p>
                )}
                {inviteError && <p className="app-status-text" role="alert">{inviteError}</p>}
                <p className="muted" style={{ marginTop: 8 }}>
                  {latestInvite
                    ? latestInvite.status === "joined"
                      ? "Your guardian has joined this pot."
                      : latestInvite.status === "expired"
                        ? "The last invite expired. Create a new one."
                        : "Invite waiting — share the link with your guardian. It expires in 7 days."
                    : "Share the link with your guardian. It expires in 7 days and can be used once."}
                </p>

                {joinedGuardian && !chainGuardianIsJoined && (
                  <div style={{ marginTop: 12 }}>
                    <p className="app-status-text" style={{ marginTop: 0 }}>
                      {joinedGuardian.display_name} has joined. Make them the guardian on-chain next:
                    </p>
                    <div className="app-actions">
                      <button className="btn" type="button" disabled={setGuardianBusy} onClick={() => void onSetGuardianOfficial(joinedGuardian.public_key)}>
                        {setGuardianBusy ? "Updating guardian…" : "Make guardian official"}
                      </button>
                    </div>
                  </div>
                )}
                {setGuardianResult && <p className="app-status-text" style={{ marginTop: 8 }}>{setGuardianResult}</p>}
                {guardianTxError && !chainGuardianIsJoined && <p className="app-status-text" role="alert" style={{ marginTop: 8 }}>{guardianTxError}</p>}

                {joinedGuardian && (
                  <div style={{ marginTop: 12 }}>
                    <p className="app-status-text" style={{ marginTop: 0 }}>
                      When {joinedGuardian.display_name} sends you their add-key transaction, paste it here:
                    </p>
                    <div className="app-field" style={{ maxWidth: "none" }}>
                      <label htmlFor="guardian-tx-input">Guardian transaction</label>
                      <textarea
                        id="guardian-tx-input"
                        rows={4}
                        value={guardianTxInput}
                        onChange={(e) => setGuardianTxInput(e.target.value)}
                        style={{ fontFamily: "var(--font-mono), monospace", fontSize: 12 }}
                      />
                    </div>
                    <div className="app-actions">
                      <button className="btn" type="button" onClick={() => void onSignGuardianTx()}>
                        Sign as owner
                      </button>
                      {ownerSignedTx && <CopyButton text={ownerSignedTx} label="Copy signed transaction" />}
                    </div>
                    {ownerSignedTx && (
                      <>
                        <div className="app-field" style={{ maxWidth: "none" }}>
                          <label htmlFor="owner-signed-tx">Signed transaction for your guardian</label>
                          <textarea
                            id="owner-signed-tx"
                            readOnly
                            rows={4}
                            value={ownerSignedTx}
                            style={{ fontFamily: "var(--font-mono), monospace", fontSize: 12 }}
                          />
                        </div>
                        <p className="muted" style={{ marginTop: 8 }}>
                          Send the signed transaction back to your guardian so they can finish adding their key.
                        </p>
                      </>
                    )}
                    {guardianTxError && <p className="app-status-text" role="alert">{guardianTxError}</p>}
                  </div>
                )}
              </>
            )}

          </section>

          {state && (
            <details className="app-tech">
              <summary>Technical details</summary>
              <dl className="app-meta">
                <div className="app-meta-row"><dt>Pot ID</dt><dd className="mono">{id}</dd></div>
                {pot && <div className="app-meta-row"><dt>Token contract</dt><dd className="mono">{pot.tokenSacId}</dd></div>}
                <div className="app-meta-row">
                  <dt>Per-payment limit</dt>
                  <dd className="mono">{formatAmount(state.perTxCap, token)} ({state.perTxCap.toString()} base units)</dd>
                </div>
                <div className="app-meta-row">
                  <dt>Limit per 24 hours</dt>
                  <dd className="mono">{formatAmount(state.perPeriodCap, token)} ({state.perPeriodCap.toString()} base units)</dd>
                </div>
                <div className="app-meta-row">
                  <dt>Used in the last 24 hours</dt>
                  <dd className="mono">{formatAmount(state.accumulator, token)} ({state.accumulator.toString()} base units)</dd>
                </div>
                <div className="app-meta-row">
                  <dt>Limit period</dt>
                  <dd className="mono">{state.periodS.toString()} seconds ({(Number(state.periodS) / 3600).toString()} hours)</dd>
                </div>
                <div className="app-meta-row"><dt>Owner address</dt><dd className="mono">{state.owner}</dd></div>
                <div className="app-meta-row"><dt>Guardian address</dt><dd className="mono">{state.guardian}</dd></div>
                {secondKeySlot && (
                  <div className="app-meta-row">
                    <dt>Second key</dt>
                    <dd className="mono">slot {secondKeySlot.id}, post-quantum key, active={String(secondKeySlot.active)}</dd>
                  </div>
                )}
                <div className="app-meta-row">
                  <dt>Read from</dt>
                  <dd className="mono">Stellar testnet, ledger {state.ledger}{state.closeTime ? ` (close time ${state.closeTime})` : ""}</dd>
                </div>
              </dl>

                <div style={{ marginTop: 12 }}>
                  <div className="app-field" style={{ maxWidth: "none" }}>
                    <label htmlFor="member-key-hex">Member key to add (from their invite page)</label>
                    <textarea
                      id="member-key-hex"
                      rows={3}
                      value={memberKeyHex}
                      onChange={(e) => setMemberKeyHex(e.target.value)}
                      style={{ fontFamily: "var(--font-mono), monospace", fontSize: 12 }}
                    />
                  </div>
                  <div className="app-actions">
                    <button className="btn" type="button" disabled={memberKeyBusy} onClick={() => void onAddMemberKey()}>
                      {memberKeyBusy ? "Adding member key…" : "Add member key"}
                    </button>
                  </div>
                  {memberKeyResult && <p className="app-status-text" style={{ marginTop: 8 }}>{memberKeyResult}</p>}
                </div>

              {hasKeys && (
                <div style={{ marginTop: 14 }}>
                  {!confirmClear ? (
                    <button className="btn" type="button" disabled={busy} onClick={() => setConfirmClear(true)}>
                      Remove keys from this browser
                    </button>
                  ) : (
                    <div className="app-status app-error" role="alert">
                      <p className="app-status-text" style={{ marginTop: 0 }}>
                        Remove the keys for this pot from this browser? This cannot be undone.
                      </p>
                      <div className="app-actions">
                        <button className="btn btn-primary" type="button" onClick={onClearKeys}>
                          Yes, remove keys
                        </button>
                        <button className="btn" type="button" onClick={() => setConfirmClear(false)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                  {clearMessage && <p className="muted">{clearMessage}</p>}
                </div>
              )}
            </details>
          )}
        </div>
        </MotionConfig>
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

export default function PotPage() {
  return (
    <Suspense fallback={<div className="demo-site app-site"><main className="app-main"><div className="container"><p className="muted">Loading pot…</p></div></main></div>}>
      <PotPageInner />
    </Suspense>
  );
}
