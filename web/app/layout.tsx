import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { GeistPixelSquare } from "geist/font/pixel/square";
import "./globals.css";

export const metadata: Metadata = {
  title: "QuantaVault | Post-quantum custody for Stellar treasuries",
  description:
    "A Soroban custody policy that moves a Stellar treasury from Ed25519 to ML-DSA on a deadline you arm, with spend caps, a guardian and a timelocked key rotation. Every claim backed by a Testnet receipt.",
  applicationName: "QuantaVault",
  icons: { icon: "/quanta.svg" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#05070a", colorScheme: "dark" };

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} ${GeistPixelSquare.variable}`}>
      <body>
        <div className="backdrop" aria-hidden="true" />
        {children}
      </body>
    </html>
  );
}
