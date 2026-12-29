import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

const HONESTY = "Testnet only. Not audited. No real funds held.";

/**
 * A dashboard frame without the sidebar, for pages a visitor reaches from a
 * link rather than from /app (the guardian's invite). Same dark tokens as
 * AppShell, styled by app/app/qv.css under `.qv-app`.
 */
export function SoloShell({ children, actions, wide = false }: { children: ReactNode; actions?: ReactNode; wide?: boolean }) {
  return (
    <div className="qv-app qv-solo">
      <div className="qv-dash-main">
        <header className="qv-topbar">
          <Link className="qv-solo-brand" href="/">
            <Image src="/logo-128.png" alt="QuantaVault logo" width={48} height={48} className="qv-brand-logo" priority />
            <span className="qv-brand-name">Quanta<span>Vault</span></span>
          </Link>
          <div className="qv-topbar-actions">
            {actions}
            <span className="qv-testnet">Testnet only</span>
          </div>
        </header>
        <main className="qv-dash-content">
          <div className={wide ? "qv-stack qv-solo-stack qv-solo-wide" : "qv-stack qv-solo-stack"}>{children}</div>
        </main>
        <footer className="qv-solo-foot">
          <p>{HONESTY}</p>
          <p>Powered by QuantaVault. Running on the Quanta protocol.</p>
        </footer>
      </div>
    </div>
  );
}
