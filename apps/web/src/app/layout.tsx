import type { Metadata, Viewport } from "next";
import { Toasts } from "@/components/ui";
import { Providers } from "@/lib/session";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: "NEXA ACCESS, asisten harian untuk hidup lebih mandiri", template: "%s | NEXA ACCESS" },
  description: "Pengingat bersuara, bantuan darurat, dan asisten kamera untuk lansia, penyandang disabilitas, dan keluarganya.",
};
export const viewport: Viewport = { themeColor: "#101828", width: "device-width", initialScale: 1 };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="id"><body><Providers><Toasts>{children}</Toasts></Providers></body></html>;
}
