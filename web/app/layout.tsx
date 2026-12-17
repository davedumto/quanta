import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "QuantaVault | Treasury wallet preview",
  description: "Rehearse how a Stellar treasury changes its signature policy. An offline interactive demo with historical Testnet receipts.",
  applicationName: "QuantaVault",
  icons: { icon: "/quanta.svg" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#f7f7fb", colorScheme: "light" };

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
