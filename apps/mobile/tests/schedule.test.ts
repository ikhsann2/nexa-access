import { describe, expect, it } from "vitest";
import { occurrences, type Reminder, upcoming } from "../src/schedule";
const r = (o: Partial<Reminder> = {}): Reminder => ({ id: "1", title: "Obat", kind: "medication", instructions: null, start_date: "2026-12-01", at_time: "08:00:00", recurrence: "daily", weekdays: [], timezone: "Asia/Jakarta", status: "active", ...o });
const from = new Date("2026-12-27T02:00:00Z"); // Minggu 09.00 WIB
describe("jadwal alarm", () => {
  it("harian dimulai besok bila jamnya sudah lewat", () => expect(occurrences(r(), from, 2).map((d) => d.at.toISOString())).toEqual(["2026-12-28T01:00:00.000Z", "2026-12-29T01:00:00.000Z"]));
  it("zona waktu WITA dan WIT", () => { expect(occurrences(r({ timezone: "Asia/Makassar" }), from, 1)[0].at.toISOString()).toBe("2026-12-28T00:00:00.000Z"); expect(occurrences(r({ timezone: "Asia/Jayapura" }), from, 1)[0].at.toISOString()).toBe("2026-12-27T23:00:00.000Z"); });
  it("mingguan memakai Senin = 0", () => expect(occurrences(r({ recurrence: "weekly", weekdays: [0] }), from, 7).map((d) => d.at.toISOString().slice(0, 10))).toEqual(["2026-12-28"]));
  it("sekali saja, draf, dan yang dihentikan", () => { expect(occurrences(r({ recurrence: "once", start_date: "2026-12-27", at_time: "10:30:00" }), from, 3)).toHaveLength(1); expect(occurrences(r({ status: "draft" }), from, 3)).toEqual([]); expect(occurrences(r({ status: "paused" }), from, 3)).toEqual([]); });
  it("melewati pergantian hari dini hari", () => expect(occurrences(r({ at_time: "00:30:00" }), new Date("2026-12-27T17:10:00Z"), 0)[0].at.toISOString()).toBe("2026-12-27T17:30:00.000Z"));
  it("paling banyak 60 dan yang terdekat dulu", () => { const l = upcoming(Array.from({ length: 10 }, (_, i) => r({ id: String(i), at_time: `1${i}:00:00` })), from); expect(l).toHaveLength(60); expect(+l[0].at).toBeLessThan(+l[59].at); });
});
