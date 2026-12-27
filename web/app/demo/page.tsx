"use client";

import Script from "next/script";
import "../app/qv.css";
import { DemoWizard } from "@/components/demo/demo-wizard";

export default function DemoPage() {
  return (
    <>
      <Script src="/story-data.js" strategy="afterInteractive" />
      <Script src="/session.js" strategy="afterInteractive" />
      <DemoWizard />
    </>
  );
}
