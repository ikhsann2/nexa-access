import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SosButton } from "@/app/(app)/darurat/page";
import { Dialog, Input, Switch } from "@/components/ui";
import { api, getToken, setToken } from "@/lib/api";
import { Announcer, interpret, sentence } from "@/lib/detect";
import { ago, clock, tel } from "@/lib/format";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));

describe("tombol SOS", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

  it("tekan-tahan tidak terkirim bila dilepas terlalu cepat", () => {
    const fire = vi.fn(); render(<SosButton method="hold" onFire={fire} />);
    const b = screen.getByRole("button");
    fireEvent.pointerDown(b); wait(800); fireEvent.pointerUp(b); fireEvent.click(b, { detail: 1 }); wait(2000);
    expect(fire).not.toHaveBeenCalled();
    fireEvent.pointerDown(b); wait(1600);
    expect(fire).toHaveBeenCalledTimes(1);
  });
  it("pembaca layar dapat mengaktifkan tanpa menahan", () => {
    const fire = vi.fn(); render(<SosButton method="hold" onFire={fire} />);
    fireEvent.click(screen.getByRole("button"), { detail: 0 });
    expect(fire).toHaveBeenCalledTimes(1);
  });
  it("papan ketik juga harus ditahan", () => {
    const fire = vi.fn(); render(<SosButton method="hold" onFire={fire} />);
    const b = screen.getByRole("button");
    fireEvent.keyDown(b, { key: "Enter" }); wait(300); fireEvent.keyUp(b, { key: "Enter" }); wait(2000);
    expect(fire).not.toHaveBeenCalled();
    fireEvent.keyDown(b, { key: " " }); wait(1600);
    expect(fire).toHaveBeenCalledTimes(1);
  });
  it("dua kali tekan", () => {
    const fire = vi.fn(); render(<SosButton method="double" onFire={fire} />);
    const b = screen.getByRole("button");
    fireEvent.click(b); wait(3000); expect(fire).not.toHaveBeenCalled();
    fireEvent.click(b); wait(300); fireEvent.click(b);
    expect(fire).toHaveBeenCalledTimes(1);
  });
});

describe("pengenal benda", () => {
  const d = (c: string, score: number, bbox: [number, number, number, number] = [0, 0, 10, 10]) => ({ class: c, score, bbox });
  it("membedakan yakin dan ragu", () => {
    const s = sentence(interpret([d("chair", 0.9), d("cup", 0.45), d("dog", 0.2)], 100, 100));
    expect(s).toContain("terdapat kursi"); expect(s).toContain("Mungkin juga ada cangkir"); expect(s).not.toContain("anjing");
  });
  it("menandai penghalang tanpa menyebut jarak", () => {
    const s = sentence(interpret([d("chair", 0.9, [30, 40, 40, 50])], 100, 100));
    expect(s).toContain("mungkin menghalangi"); expect(s).not.toMatch(/meter|langkah|\d/);
  });
  it("mode langsung: hanya menyebut yang stabil, tidak mengulang, dan mendahulukan penghalang", () => {
    const a = new Announcer(), cup = interpret([d("cup", 0.8, [5, 5, 10, 10])], 100, 100), chair = interpret([d("chair", 0.9, [30, 40, 40, 50])], 100, 100);
    expect([a.next(cup, 100, 0), a.next(cup, 100, 200)]).toEqual([null, null]);
    expect(a.next(cup, 100, 400)).toBe("Ada cangkir di kiri.");
    expect(a.next(cup, 100, 9000)).toBeNull(); expect(a.next(cup, 100, 20000)).toBeNull(); // masih terlihat, tidak diulang
    const both = [...cup, ...chair]; a.next(both, 100, 20200); a.next(both, 100, 20400);
    expect(a.next(both, 100, 20600)).toBe("Awas, ada kursi di tengah, mungkin menghalangi jalan.");
    for (let t = 21000; t < 22000; t += 200) a.next([], 100, t);
    a.next(cup, 100, 50000); a.next(cup, 100, 50200); expect(a.next(cup, 100, 50400)).toBe("Ada cangkir di kiri.");
  });
  it("tidak menyatakan jalan aman saat kosong", () => { expect(sentence([])).toContain("bukan berarti jalannya kosong"); });
});

describe("klien API", () => {
  afterEach(() => { setToken(null); vi.unstubAllGlobals(); });
  const res = (status: number, body: object) => new Response(JSON.stringify(body), { status });
  it("memperbarui token sekali untuk banyak permintaan", async () => {
    setToken("lama"); let refreshes = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith("/auth/refresh")) { refreshes++; return res(200, { access_token: "baru" }); }
      return (init.headers as Record<string, string>).Authorization === "Bearer baru" ? res(200, { ok: 1 }) : res(401, {});
    }));
    await Promise.all([api("/a"), api("/b"), api("/c")]);
    expect(refreshes).toBe(1); expect(getToken()).toBe("baru");
  });
  it("memberi pesan jelas saat offline", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("x"); }));
    await expect(api("/a")).rejects.toMatchObject({ code: "offline", status: 0 });
  });
});

describe("komponen", () => {
  it("isian menghubungkan label dan pesan kesalahan", () => { render(<Input label="Email" error="Belum benar" />); const i = screen.getByLabelText("Email"); expect(i).toBeInvalid(); expect(i).toHaveAccessibleDescription("Belum benar"); });
  it("sakelar menyebut keadaannya dengan teks", () => { const f = vi.fn(); render(<Switch label="Kontras" checked={false} onChange={f} />); expect(screen.getByText("Mati")).toBeVisible(); fireEvent.click(screen.getByRole("switch", { name: "Kontras" })); expect(f).toHaveBeenCalledWith(true); });
  it("dialog tertutup dengan Escape", () => { const f = vi.fn(); render(<Dialog open onClose={f} title="Uji"><button type="button">A</button></Dialog>); fireEvent.keyDown(document, { key: "Escape" }); expect(f).toHaveBeenCalled(); });
  it("format", () => { expect(clock("2026-01-01T01:05:00Z", "Asia/Jakarta")).toBe("08.05"); expect(ago("2026-01-01T00:00:00Z", Date.parse("2026-01-01T02:10:00Z"))).toBe("2 jam lalu"); expect(tel("+62 812-3")).toBe("tel:+628123"); });
});
