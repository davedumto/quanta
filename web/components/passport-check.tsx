"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import { Icon } from "@/components/icon";
import { comparePassportBytes, MAX_PASSPORT_BYTES, REFERENCE_DIGEST } from "@/lib/passport";
import { getBundledPassportBytes } from "@/lib/reference-bytes";

type State =
  | { kind: "idle" }
  | { kind: "checking"; file: string }
  | { kind: "checked"; file: string; actual: string; matched: boolean }
  | { kind: "error"; message: string };

export function PassportCheck() {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [over, setOver] = useState(false);
  const latest = useRef(0);

  async function compare(file: string, read: () => ArrayBuffer | Promise<ArrayBuffer>) {
    const request = ++latest.current;
    setState({ kind: "checking", file });
    try {
      const compared = await comparePassportBytes(await read(), globalThis.crypto?.subtle);
      if (request === latest.current) setState({ kind: "checked", file, ...compared });
    } catch (err) {
      if (request === latest.current) {
        setState({ kind: "error", message: err instanceof TypeError || err instanceof RangeError ? err.message : "Couldn't read that file. Choose it again." });
      }
    }
  }

  function take(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_PASSPORT_BYTES) {
      ++latest.current;
      setState({ kind: "error", message: "Choose a passport no larger than 128 KiB." });
      return;
    }
    void compare(file.name, () => file.arrayBuffer());
  }

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    take(input.files?.[0]);
    input.value = "";
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setOver(false);
    take(e.dataTransfer.files?.[0]);
  }

  const tone = state.kind === "checked" ? (state.matched ? "pass" : "trap") : state.kind === "error" ? "trap" : null;
  // Render the digest so each matching character lights up.
  const digest = state.kind === "checked" ? state.actual : null;

  return (
    <section aria-labelledby="passport-check-title" className="flex h-full flex-col">
      <h3 id="passport-check-title" className="text-xl font-semibold tracking-tight">Check the exact passport file</h3>
      <p id="passport-privacy" className="mt-2 text-sm leading-relaxed text-muted">Your browser hashes the bytes locally with SHA-256. Nothing is uploaded, and Stellar isn’t queried.</p>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <button type="button" className="btn btn-primary w-full" onClick={() => void compare("the bundled sample", getBundledPassportBytes)}>
          <Icon name="shield" /> Check bundled sample
        </button>
        <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}
          className={`btn btn-ghost w-full cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-pq ${over ? "!border-pq !bg-pq/10" : ""}`}>
          <Icon name="file" /> {over ? "Drop to hash" : "Choose or drop JSON"}
          <input type="file" accept="application/json,.json" className="sr-only" aria-describedby="passport-privacy" onChange={onFile} />
        </label>
      </div>

      <div className="mt-6 rounded-xl border border-line bg-ink/70 p-4">
        <p className="label !text-[10px]">Reference SHA-256 · anchored at step 12</p>
        <code className="mono mt-2 block break-all text-[12.5px] leading-6">
          {digest
            ? REFERENCE_DIGEST.split("").map((ch, i) => (
              <span key={i} className={digest[i] === ch ? "text-pass" : "text-trap"}>{ch}</span>
            ))
            : <span className="text-fg/80">{REFERENCE_DIGEST}</span>}
        </code>
      </div>

      <div className="mt-4 min-h-[96px]" role="status" aria-live="polite" aria-atomic="true">
        <AnimatePresence mode="wait">
          {state.kind !== "idle" && (
            <motion.div key={state.kind + (state.kind === "checked" ? state.actual : "")}
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
              className={`rounded-xl border p-4 text-sm ${tone === "pass" ? "border-pass/40 bg-pass/[.06]" : tone === "trap" ? "border-trap/40 bg-trap/[.06]" : "border-line"}`}>
              {state.kind === "checking" && <p className="text-muted">Hashing {state.file}…</p>}
              {state.kind === "error" && <p className="text-trap">{state.message}</p>}
              {state.kind === "checked" && (
                <>
                  <p className={`flex items-center gap-2 font-medium ${state.matched ? "text-pass" : "text-trap"}`}>
                    <Icon name={state.matched ? "check" : "block"} className="size-4" />
                    {state.matched ? "Exact match with the anchored digest" : "Different bytes from the anchored digest"}
                  </p>
                  <p className="mt-1.5 leading-relaxed text-muted">
                    {state.matched
                      ? `The bytes of ${state.file} match. A match proves which file was anchored, not that the policy is enforced right now.`
                      : "This may be a different file, or the same JSON with changed formatting or line endings."}
                  </p>
                  {!state.matched && <code className="mono mt-2 block break-all text-xs text-faint">{state.actual}</code>}
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <a className="mt-auto inline-flex w-fit items-center gap-1.5 pt-4 text-sm text-muted underline decoration-line-2 underline-offset-4 transition hover:text-fg"
        href="/passport-reference.json" download="quanta-passport-reference.json">
        <Icon name="down" className="size-3.5" /> Download reference JSON
      </a>
    </section>
  );
}
