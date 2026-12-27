import type { MetadataRoute } from "next";
/** Membuat NEXA bisa dipasang di layar utama ponsel. */
export default function manifest(): MetadataRoute.Manifest {
  return { name: "NEXA ACCESS", short_name: "NEXA", description: "Asisten harian untuk lansia dan penyandang disabilitas", lang: "id", start_url: "/beranda", display: "standalone", background_color: "#ffffff", theme_color: "#101828", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }] };
}
