import type { ReactNode } from "react";
import { Icon } from "@/components/icon";

export function ExtLink({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer"
      className={`group inline-flex items-center gap-1.5 text-fg underline decoration-line-2 underline-offset-4 transition hover:decoration-pq ${className}`}>
      {children}
      <Icon name="external" className="size-3.5 text-muted transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-pq" />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** Small mono line with an accent dot. */
export function Kicker({ children, className = "" }: { children: string; className?: string }) {
  return <p className={`eyebrow ${className}`}>{children}</p>;
}
