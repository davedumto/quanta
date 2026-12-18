import { fileURLToPath } from "node:url";

const offlineHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Content-Security-Policy", value: "connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'" },
];

/** @type {import("next").NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  outputFileTracingRoot: fileURLToPath(new URL(".", import.meta.url)),
  ...(process.env.QUANTA_VERIFY_BUILD === "1" ? { distDir: ".next-verify" } : {}),
  async headers() {
    return process.env.NODE_ENV === "production"
      ? [{ source: "/:path*", headers: offlineHeaders }]
      : [];
  },
};

export default nextConfig;
