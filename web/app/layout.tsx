import type { Metadata } from "next";
import { Chakra_Petch, DM_Sans } from "next/font/google";
import "./globals.css";

const dmSans = DM_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const chakraPetch = Chakra_Petch({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal"],
});

export const metadata: Metadata = {
  title: "QuantaVault | Post-quantum custody for Stellar treasuries",
  description:
    "QuantaVault adds policy to Stellar's post-quantum primitives: hybrid ML-DSA signatures, spending caps, guardian vetoes, timelocks, and an enforceable migration deadline. Testnet only.",
  openGraph: {
    title: "QuantaVault",
    description:
      "Post-quantum custody policies for long-lived Stellar treasuries.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${dmSans.variable} ${chakraPetch.variable}`}>
      <body>{children}</body>
    </html>
  );
}
