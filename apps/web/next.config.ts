import type { NextConfig } from "next";

const api = process.env.API_URL ?? "http://localhost:8000";
// Di Vercel tidak ada koneksi WebSocket tetap. Data ditarik berkala dari alamat yang sama.
const ws = process.env.NEXT_PUBLIC_WS_URL ?? (process.env.VERCEL ? "off" : "ws://localhost:8000");
const dev = process.env.NODE_ENV !== "production";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  `connect-src 'self' ${ws === "off" ? "" : ws}${dev ? " ws:" : ""}`,
  "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'",
].join("; ");

const config: NextConfig = {
  output: process.env.VERCEL ? undefined : "standalone",
  env: { NEXT_PUBLIC_WS_URL: ws },
  poweredByHeader: false,
  devIndicators: false,
  rewrites: async () => [{ source: "/api/v1/:path*", destination: `${api}/api/v1/:path*` }],
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "Content-Security-Policy", value: csp },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self)" },
    ],
  }],
};
export default config;
