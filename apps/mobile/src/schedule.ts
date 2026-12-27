/** Perhitungan jadwal murni, tanpa ketergantungan ke perangkat, agar mudah diuji. */
export type Reminder = { id: string; title: string; kind: "activity" | "medication" | "water" | "appointment"; instructions: string | null; start_date: string; at_time: string; recurrence: "once" | "daily" | "weekly"; weekdays: number[]; timezone: string; status: string; created_at?: string };
export type Due = { reminder: Reminder; at: Date };

const OFFSET: Record<string, number> = { "Asia/Jakarta": 7, "Asia/Pontianak": 7, "Asia/Makassar": 8, "Asia/Jayapura": 9 };
/** Indonesia tidak memakai waktu musim panas, sehingga selisihnya tetap. */
export function occurrences(r: Reminder, from: Date, days: number): Due[] {
  const h = OFFSET[r.timezone];
  if (h === undefined || r.status !== "active") return [];
  const [hh, mm] = r.at_time.split(":").map(Number), local = new Date(from.getTime() + h * 3600_000), out: Due[] = [];
  for (let i = 0; i <= days; i++) {
    const d = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + i)), iso = d.toISOString().slice(0, 10);
    const fits = r.recurrence === "once" ? iso === r.start_date : iso >= r.start_date && (r.recurrence === "daily" || r.weekdays.includes((d.getUTCDay() + 6) % 7));
    const at = new Date(d.getTime() + (hh * 60 + mm) * 60_000 - h * 3600_000);
    if (fits && at > from) out.push({ reminder: r, at });
  }
  return out;
}
/** iOS membatasi 64 notifikasi terjadwal per aplikasi, jadi yang terdekat didahulukan. */
export const upcoming = (list: Reminder[], from = new Date(), days = 14, max = 60) => list.flatMap((r) => occurrences(r, from, days)).sort((a, b) => +a.at - +b.at).slice(0, max);
