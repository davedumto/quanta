import { SiteBackground } from "@/components/site/site-background";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import localFont from "next/font/local";
import "./globals.css";

// Self-hosted, OFL-licensed (see app/fonts/LICENSE-*.txt). No requests to a font CDN.
const display = localFont({
  src: "./fonts/hubot-sans-latin-wdth-normal.woff2",
  variable: "--font-display",
  weight: "200 900",
  style: "normal",
  declarations: [{ prop: "font-stretch", value: "75% 125%" }],
  display: "swap",
});
const serif = localFont({
  src: "./fonts/instrument-serif-latin-400-italic.woff2",
  variable: "--font-serif",
  weight: "400",
  style: "italic",
  display: "swap",
});
const dots = localFont({
  src: "./fonts/doto-latin-full-normal.woff2",
  variable: "--font-dots",
  weight: "100 900",
  display: "swap",
});
const label = localFont({
  src: "./fonts/martian-mono-latin-wdth-normal.woff2",
  variable: "--font-label",
  weight: "100 800",
  declarations: [{ prop: "font-stretch", value: "75% 112.5%" }],
  display: "swap",
  preload: false,
});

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
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} ${display.variable} ${serif.variable} ${dots.variable} ${label.variable}`}>
      <body>
        <SiteBackground />
        {children}
      </body>
    </html>
  );
}
