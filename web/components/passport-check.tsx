"use client";

import { useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { Icon } from "@/components/icon";
import {
  comparePassportBytes, MAX_PASSPORT_BYTES, REFERENCE_DIGEST,
} from "@/lib/passport";
import { getBundledPassportBytes } from "@/lib/reference-bytes";

type State =
  | { kind: "idle" }
  | { kind: "checking"; file: string }
  | { kind: "checked"; file: string; actual: string; matched: boolean }
  | { kind: "error"; message: string };

export function PassportCheck() {
  const [state, setState] = useState<State>({ kind: "idle" });
  const latest = useRef(0);

  async function compare(file: string, read: () => ArrayBuffer | Promise<ArrayBuffer>) {
    const request = ++latest.current;
    setState({ kind: "checking", file });
    try {
      const compared = await comparePassportBytes(await read(), globalThis.crypto?.subtle);
      if (request === latest.current) setState({ kind: "checked", file, ...compared });
    } catch (err) {
      if (request === latest.current) {
        setState({
          kind: "error",
          message: err instanceof TypeError || err instanceof RangeError ? err.message : "Couldn't read that file. Choose it again.",
        });
      }
    }
  }

  function checkFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    input.value = "";
    if (file.size > MAX_PASSPORT_BYTES) {
      ++latest.current;
      setState({ kind: "error", message: "Choose a passport no larger than 128 KiB." });
      return;
    }
    void compare(file.name, () => file.arrayBuffer());
  }

  return (
    <section className="passport-check" aria-labelledby="passport-check-title">
      <p id="passport-check-title" className="passport-check-title">Check the exact passport file</p>
      <p id="passport-privacy">Your browser checks the exact bytes locally. It doesn’t upload a file or query Stellar.</p>
      <div className="passport-controls">
        <button type="button" className="button button-primary"
          onClick={() => void compare("the bundled sample", getBundledPassportBytes)}>
          <Icon name="shield"/> Check bundled sample
        </button>
        <label className="button button-secondary passport-picker">
          Choose JSON to compare
          <input type="file" accept="application/json,.json" className="sr-only"
            aria-label="Choose a passport JSON file to compare" aria-describedby="passport-privacy" onChange={checkFile}/>
        </label>
        <a className="text-link" href="/passport-reference.json" download="quanta-passport-reference.json">
          Download reference JSON
        </a>
      </div>
      <div className="passport-state" role="status" aria-live="polite" aria-atomic="true"
        data-state={state.kind === "checked" ? (state.matched ? "match" : "mismatch") : state.kind}>
        {state.kind === "checking" && <p>Computing the digest of {state.file}…</p>}
        {state.kind === "error" && <p>{state.message}</p>}
        {state.kind === "checked" && (
          <>
            <strong>{state.matched ? "Exact match to the bundled reference" : "Different bytes from the bundled reference"}</strong>
            <p>{state.matched
              ? "The exact bytes of " + state.file + " match the demo reference. This does not check live on-chain state."
              : "This could be a different file or only a formatting change, including line endings."}</p>
            <code>{state.actual}</code>
          </>
        )}
      </div>
      <p className="passport-reference"><span>REFERENCE SHA-256</span> <code>{REFERENCE_DIGEST}</code></p>
    </section>
  );
}
