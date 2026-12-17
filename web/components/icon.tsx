import type { ReactNode } from "react";

type Name = "logo" | "arrow" | "external" | "shield" | "key" | "reset" | "check" | "block" | "chevron" | "clock" | "terminal" | "plus";

const paths: Record<Name, ReactNode> = {
  logo: <><path d="m12 2 8.75 5v10L12 22l-8.75-5V7L12 2Z"/><path d="m12 6.25 5.05 2.9v5.7L12 17.75l-5.05-2.9v-5.7L12 6.25Z"/><path d="m12 10 2 2-2 2-2-2 2-2Z"/></>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
  external: <path d="M7 17 17 7M7 7h10v10"/>,
  shield: <><path d="M12 22s7-3 7-9V5l-7-3-7 3v8c0 6 7 9 7 9Z"/><path d="m9.5 12 2 2 3.5-4"/></>,
  key: <><path d="M14 8a5 5 0 1 1-3.6 8.5L8 19H4v-4l5.2-5.2A5 5 0 0 1 14 8Z"/><path d="M15 12h.01"/></>,
  reset: <path d="M5 12a7 7 0 1 1 1.9 4.8M5 7v5h5"/>,
  check: <path d="m5 12 4 4 10-9"/>,
  block: <><circle cx="12" cy="12" r="8"/><path d="m6.5 17.5 11-11"/></>,
  chevron: <path d="m9 6 6 6-6 6"/>,
  clock: <><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></>,
  terminal: <><path d="m4 6 6 6-6 6"/><path d="M13 18h6"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
};

export function Icon({ name, className }: { name: Name; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" focusable="false">
      {paths[name]}
    </svg>
  );
}
