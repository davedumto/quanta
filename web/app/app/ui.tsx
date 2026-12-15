"use client";

import { useState } from "react";

/** Short form of a long contract or account ID, e.g. "CB5JPY…EN6XL". */
export function shortId(id: string): string {
  if (id.length <= 12) return id;
  return `${id.slice(0, 6)}…${id.slice(-5)}`;
}

/** Friendly date for activity and cards, e.g. "15 Dec 2026, 20:28". */
export function formatFriendlyDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Small text button that copies a value, for IDs and invite links. */
export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn app-copy-btn"
      aria-label={`${label} ${text}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? "Copied" : label}
    </button>
  );
}

/** Short ID with a copy button for the full value. */
export function ShortIdWithCopy({ id, label = "pot ID" }: { id: string; label?: string }) {
  return (
    <span className="app-short-id">
      <span className="mono" title={id}>{shortId(id)}</span>
      <CopyButton text={id} label={`Copy ${label}`} />
    </span>
  );
}
