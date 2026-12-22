"use client";

import Link from "next/link";
import type { ReactNode } from "react";

const HONESTY = "Testnet only. Not audited. No real funds held.";

export type ShellSection = { id: string; label: string; badge?: number };

export type ShellProps = {
  /** Which global destination is current. "pot" means a pot is open (its sections are shown). */
  active: "pots" | "new" | "pot";
  /** Shown in the top bar, left of the actions. */
  crumb: string;
  /** Per-page views, rendered as sidebar buttons. Omit for pages with a single view. */
  sections?: { label: string; items: ShellSection[]; current: string; onSelect: (id: string) => void };
  /** Right side of the top bar (e.g. the wallet button). */
  actions?: ReactNode;
  children: ReactNode;
};

/**
 * The dashboard frame for every /app page: a sidebar (global links, the
 * current page's views, the testnet note) beside a slim top bar and one
 * scrolling content area. Styled by app/app/qv.css under `.qv-app`. Class
 * names are `qv-` prefixed on purpose: the legacy stylesheets still loaded for
 * /invite define unscoped rules for names like `.footer` and `.testnet-banner`.
 */
export function AppShell({ active, crumb, sections, actions, children }: ShellProps) {
  return (
    <div className="qv-app">
      <aside className="qv-side">
        <Link className="qv-brand-name" href="/">
          Quanta<span>Vault</span>
        </Link>

        <nav className="qv-nav" aria-label="Pots">
          <p className="qv-nav-label">Pots</p>
          <Link className="qv-nav-item" href="/app" aria-current={active === "pots" ? "page" : undefined}>
            My pots
          </Link>
          <Link className="qv-nav-item" href="/app/new" aria-current={active === "new" ? "page" : undefined}>
            New pot
          </Link>
        </nav>

        {sections && (
          <nav className="qv-nav" aria-label="Pot sections">
            <p className="qv-nav-label">{sections.label}</p>
            {sections.items.map((item) => (
              <button
                key={item.id}
                type="button"
                className="qv-nav-item"
                aria-current={sections.current === item.id ? "page" : undefined}
                onClick={() => sections.onSelect(item.id)}
              >
                <span>{item.label}</span>
                {item.badge ? <span className="qv-badge" aria-label={`${item.badge} waiting`}>{item.badge}</span> : null}
              </button>
            ))}
          </nav>
        )}

        <div className="qv-side-foot">
          <span className="qv-testnet">Testnet only</span>
          <p>{HONESTY}</p>
          <p>Powered by QuantaVault. Running on the Quanta protocol.</p>
        </div>
      </aside>

      <div className="qv-dash-main">
        <header className="qv-topbar">
          <p className="qv-crumb">{crumb}</p>
          <div className="qv-topbar-actions">
            <span className="qv-net">
              <span aria-hidden="true" />
              Stellar testnet
            </span>
            {actions}
          </div>
        </header>
        <main className="qv-dash-content">
          <div className="qv-stack">{children}</div>
        </main>
      </div>
    </div>
  );
}
