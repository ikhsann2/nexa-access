import type { Kind, LogStatus, SosStatus } from "./types";

export const clock = (iso: string, tz?: string) => new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(iso)).replace(":", ".");
export const day = (iso: string) => new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
export const stamp = (iso: string) => `${new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" }).format(new Date(iso))}, ${clock(iso)}`;
export function ago(iso: string, now = Date.now()) {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  return m < 1 ? "baru saja" : m < 60 ? `${m} menit lalu` : m < 1440 ? `${Math.floor(m / 60)} jam lalu` : `${Math.floor(m / 1440)} hari lalu`;
}
export const greeting = (d = new Date()) => { const h = d.getHours(); return h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 19 ? "Selamat sore" : "Selamat malam"; };
export const isoDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const KIND: Record<Kind, string> = { activity: "Kegiatan", medication: "Obat", water: "Minum air", appointment: "Jadwal kontrol" };
export const DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
export const LOG: Record<LogStatus, string> = { pending: "Menunggu", done: "Sudah", snoozed: "Ditunda", skipped: "Dilewati", unconfirmed: "Belum dikonfirmasi" };
export const SOS: Record<SosStatus, string> = { countdown: "Belum dikirim", sending: "Sedang mengirim", delivered: "Terkirim", unconfirmed: "Belum pasti terkirim", failed: "Gagal terkirim", acknowledged: "Ditanggapi", closed: "Selesai", cancelled: "Dibatalkan" };
export const tel = (n: string) => `tel:${n.replace(/[^\d+]/g, "")}`;
