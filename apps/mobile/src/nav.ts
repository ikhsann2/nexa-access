export type Route = "beranda" | "asisten" | "aktivitas" | "keluarga" | "pengaturan" | "kamera" | "darurat" | "pantau" | "notifikasi";
export type Go = (r: Route, params?: { listen?: boolean }) => void;
