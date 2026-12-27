import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { mkdirSync } from "node:fs";

const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const snap = (p: Page, name: string, fullPage = false) => (shots ? p.screenshot({ path: `${shots}/${name}.png`, fullPage }) : null);
const uniq = () => `${Date.now()}${Math.floor(Math.random() * 1e6)}@example.com`;
const axe = async (p: Page, where: string) => {
  await p.waitForTimeout(500); // tunggu pudar masuk selesai
  const r = await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect.soft(r.violations.map((v) => `${where}: ${v.id} ${v.nodes.slice(0, 3).map((n) => n.target).join(" | ")}`)).toEqual([]);
};
const noOverflow = async (p: Page, where: string) => expect.soft(await p.evaluate(() => (document.documentElement.scrollWidth <= window.innerWidth ? [] : [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 5).map((e) => `${e.tagName} ${e.textContent?.slice(0, 40)}`))), where).toEqual([]);

async function family(browser: Browser) {
  const rani = await (await browser.newContext({ viewport: { width: 1280, height: 860 } })).newPage();
  await rani.goto("/daftar");
  await rani.getByRole("radio", { name: /^Keluarga/ }).check();
  await rani.getByLabel("Nama").fill("Rani"); await rani.getByLabel("Email").fill(uniq()); await rani.getByLabel("Kata sandi").fill("rahasia-panjang");
  await rani.getByRole("checkbox").check(); await rani.getByRole("button", { name: "Buat akun" }).click();
  await rani.getByRole("button", { name: "Siapkan ponsel orang tua" }).click();
  await rani.getByLabel("Nama panggilan").fill("Ibu Sri"); await rani.getByRole("button", { name: "Buat kode" }).click();
  const code = (await rani.getByTestId("kode").innerText()).replace(/\D/g, "");
  await rani.keyboard.press("Escape");
  const sri = await (await browser.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, permissions: ["camera", "geolocation"], geolocation: { latitude: -7.79, longitude: 110.36 } })).newPage();
  await sri.goto("/hubungkan"); await sri.getByLabel("Kode 6 angka").fill(code); await sri.getByRole("button", { name: "Masuk" }).click();
  await expect(sri.getByRole("heading", { name: /Ibu Sri/ })).toBeVisible();
  return { rani, sri };
}

test("halaman publik: tampilan dan aksesibilitas", async ({ page }) => {
  for (const path of ["/", "/tentang", "/kontak", "/privasi", "/ketentuan", "/aksesibilitas", "/dokumentasi", "/masuk", "/daftar", "/hubungkan", "/lupa-sandi"]) {
    await page.goto(path); await expect(page.locator("h1")).toBeVisible(); if (path === "/") await expect(page.getByRole("heading", { name: "Free" })).toBeVisible(); await axe(page, path);
    for (const width of [320, 768, 1280]) { await page.setViewportSize({ width, height: 850 }); await noOverflow(page, `${path} ${width}`); }
  }
  await page.goto("/"); await snap(page, "landing", true); await page.setViewportSize({ width: 390, height: 844 }); await snap(page, "landing-ponsel", true);
  await page.goto("/kontak"); await page.getByLabel("Nama").fill("Budi"); await page.getByLabel("Email").fill("budi@example.com"); await page.getByLabel("Pesan").fill("Apakah ada versi untuk panti?"); await page.getByRole("button", { name: "Kirim pesan" }).click();
  await expect(page.getByRole("status")).toContainText("sudah tersimpan");
});

test("pengunjung tanpa akun diarahkan masuk", async ({ page }) => {
  for (const p of ["/beranda", "/pantau", "/admin"]) { await page.goto(p); await expect(page).toHaveURL(/\/masuk\?lanjut=/); }
});

test("alur lengkap keluarga: hubungkan, asisten, izin, pengingat, SOS", async ({ browser }) => {
  test.setTimeout(240000);
  const { rani, sri } = await family(browser);
  await axe(sri, "beranda"); await noOverflow(sri, "beranda");

  // Asisten: usulan baru tersimpan setelah disetujui
  await sri.getByRole("link", { name: "Asisten", exact: true }).click();
  await sri.getByLabel("Ketik pesan").fill("Ingatkan saya minum obat pagi setiap hari jam 8 pagi"); await sri.getByRole("button", { name: "Kirim" }).click();
  await sri.getByRole("button", { name: "Setuju" }).click(); await expect(sri.getByText(/sudah disimpan/)).toBeVisible();
  await axe(sri, "asisten"); await snap(sri, "asisten");
  await sri.getByLabel("Ketik pesan").fill("Apa jadwal saya hari ini?"); await sri.keyboard.press("Enter"); await expect(sri.getByText(/Belum ada pengingat untuk hari ini|Pengingat hari ini:/)).toBeVisible();

  // Pengingat lewat formulir, jatuh tempo sekarang
  await sri.getByRole("link", { name: "Aktivitas", exact: true }).click(); await sri.getByRole("button", { name: "Pengingat baru" }).click();
  await sri.getByLabel("Apa yang perlu diingat?").fill("Jalan sore");
  const soon = new Date(Date.now() + 5 * 60000 + 7 * 3600000).toISOString().slice(11, 16);
  await sri.getByLabel("Jam", { exact: true }).fill(soon); await sri.getByRole("button", { name: "Simpan pengingat" }).click();
  await sri.getByRole("button", { name: "Sudah: Jalan sore" }).click(); await expect(sri.getByLabel("Hari ini").getByText("Sudah", { exact: true })).toBeVisible();
  await axe(sri, "aktivitas"); await noOverflow(sri, "aktivitas"); await snap(sri, "aktivitas");

  // Rani belum melihat apa pun sampai diizinkan
  await rani.reload(); await expect(rani.getByRole("heading", { name: "Ibu Sri" })).toBeVisible(); await expect(rani.getByText("Tidak dibagikan kepada Anda.").first()).toBeVisible();
  await sri.getByRole("link", { name: "Keluarga", exact: true }).click();
  for (const s of ["Melihat pengingat Anda", "Melihat apakah pengingat sudah dikonfirmasi", "Melihat kapan Anda terakhir aktif", "Menerima lokasi Anda saat SOS"]) { await sri.getByRole("switch", { name: s }).click(); await expect(sri.getByRole("switch", { name: s })).toBeChecked(); }
  await axe(sri, "keluarga"); await noOverflow(sri, "keluarga");
  await sri.getByRole("button", { name: "Jadikan kontak SOS" }).click(); await sri.getByLabel("Nomor telepon").fill("+628123456789"); await sri.getByRole("button", { name: "Simpan kontak" }).click(); await expect(sri.getByText("Belum diuji")).toBeVisible();
  await snap(sri, "keluarga", true);
  await expect(rani.getByText("Jalan sore")).toBeVisible({ timeout: 25000 }); await axe(rani, "pantau"); await snap(rani, "pantau");

  await sri.getByRole("link", { name: "Beranda", exact: true }).click(); await expect(sri.getByRole("link", { name: "Telepon Rani" })).toBeVisible(); if (shots) await sri.waitForTimeout(5000); await snap(sri, "beranda", true);

  // SOS batal
  await sri.getByRole("link", { name: "SOS", exact: true }).click(); await sri.getByRole("button", { name: "Izinkan lokasi" }).click(); await sri.getByRole("button", { name: "Izinkan", exact: true }).click();
  await axe(sri, "darurat"); await snap(sri, "darurat");
  const hold = async () => { const b = sri.getByRole("button", { name: /^SOS/ }); await b.scrollIntoViewIfNeeded(); await b.hover(); await sri.mouse.down(); await sri.waitForTimeout(1700); await sri.mouse.up(); };
  await hold(); await expect(sri.getByRole("timer")).toBeVisible(); await sri.getByRole("button", { name: "Batalkan" }).click(); await expect(sri.getByText("SOS dibatalkan.")).toBeVisible();
  await expect(rani.getByRole("alertdialog")).toHaveCount(0);

  // SOS sungguhan: "sampai" hanya setelah perangkat Rani menerima
  await hold(); await expect(sri.getByRole("timer")).toBeVisible();
  await expect(rani.getByRole("alertdialog", { name: "SOS dari Ibu Sri" })).toBeVisible({ timeout: 20000 });
  await expect(sri.getByText("Pesan sudah sampai")).toBeVisible({ timeout: 15000 }); await snap(sri, "sos-sampai");
  await expect(rani.getByRole("link", { name: "Lihat lokasi terakhir" })).toHaveAttribute("href", /-7\.79,110\.36/); await axe(rani, "SOS masuk"); await snap(rani, "sos-keluarga");
  await rani.getByRole("button", { name: "Saya tangani" }).click(); await expect(sri.getByText("Rani menangani")).toBeVisible({ timeout: 10000 });
  await sri.getByRole("button", { name: "Saya sudah aman" }).click(); await expect(sri.getByText("SOS sudah selesai.")).toBeVisible();

  // SOS tanpa jaringan
  await sri.route("**/api/v1/**", (r) => r.abort()); await hold();
  await expect(sri.locator("main [role=alert]")).toContainText("belum terkirim"); await expect(sri.getByRole("link", { name: "Rani", exact: true })).toHaveAttribute("href", "tel:+628123456789"); await expect(sri.getByText("Pesan sudah sampai")).toHaveCount(0); await snap(sri, "sos-offline");
  await sri.unroute("**/api/v1/**"); await expect(sri.getByRole("timer")).toBeVisible({ timeout: 12000 }); await sri.getByRole("button", { name: "Batalkan" }).click();
});

test("kamera mengenali benda dan membaca tulisan sungguhan", async ({ browser }) => {
  test.setTimeout(240000);
  const { sri } = await family(browser), errors: string[] = [];
  sri.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await sri.goto("/kamera"); const file = sri.locator("input[type=file]");
  if (process.env.TEXT_PHOTO) {
    await file.setInputFiles(process.env.TEXT_PHOTO); await sri.getByRole("button", { name: "Izinkan", exact: true }).click(); await sri.getByRole("button", { name: "Baca tulisan" }).click();
    await expect(sri.getByLabel("Hasil", { exact: true })).toContainText("500", { timeout: 60000 }); await snap(sri, "kamera-tulisan", true); await axe(sri, "kamera");
  }
  if (process.env.OBJECT_PHOTO) {
    await file.setInputFiles(process.env.OBJECT_PHOTO); await sri.getByRole("button", { name: "Kenali benda" }).click();
    await expect(sri.getByLabel("Hasil", { exact: true })).toContainText(process.env.OBJECT_LABEL ?? "terdapat", { timeout: 120000 }); await snap(sri, "kamera-benda", true);
  }
  await expect(sri.getByRole("button", { name: "Jelaskan suasana" })).toBeDisabled();
  expect(errors.filter((e) => /Content Security|Refused/.test(e))).toEqual([]);
});

test("huruf 200%, kontras tinggi, dan papan ketik", async ({ browser }) => {
  test.setTimeout(240000);
  const { sri } = await family(browser);
  await sri.goto("/pengaturan"); await sri.getByLabel(/Ukuran huruf/).fill("2"); await sri.getByRole("switch", { name: "Kontras tinggi" }).click();
  await expect(sri.locator("html")).toHaveAttribute("data-contrast", "high");
  for (const width of [412, 1280]) { await sri.setViewportSize({ width, height: 900 }); for (const p of ["/beranda", "/aktivitas", "/keluarga", "/darurat", "/pengaturan", "/kamera", "/asisten"]) { await sri.goto(p); await expect(sri.locator("h1")).toBeVisible(); await expect(sri.locator("html")).toHaveAttribute("data-large", ""); await noOverflow(sri, `${p} ${width} huruf 200%`); await axe(sri, `${p} kontras tinggi`); } }
  await sri.goto("/beranda"); await expect(sri.locator("h1")).toBeVisible(); await snap(sri, "huruf-besar"); await sri.keyboard.press("Tab");
  expect(await sri.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).not.toBe("none");
});

test("kamera langsung: deteksi terus-menerus dan tanya jawab", async ({ browser }) => {
  test.skip(!process.env.CAMERA_FEED, "butuh rekaman kamera tiruan"); test.setTimeout(240000);
  const { sri } = await family(browser), label = process.env.OBJECT_LABEL ?? "cangkir";
  await sri.addInitScript(() => { const w = window as any; w.said = []; const s = window.speechSynthesis, real = s.speak.bind(s); s.speak = (u) => { w.said.push(u.text); real(u); }; });
  await sri.goto("/kamera"); await sri.getByRole("button", { name: "Nyalakan kamera" }).click(); await sri.getByRole("button", { name: "Izinkan", exact: true }).click();
  await expect(sri.getByText("Deteksi langsung aktif")).toBeVisible({ timeout: 90000 });
  await expect.poll(() => sri.evaluate(() => (window as any).said.join(" ")), { timeout: 60000 }).toContain(label);
  await snap(sri, "kamera-langsung", true); await axe(sri, "kamera langsung"); await noOverflow(sri, "kamera langsung");
  await sri.getByLabel("Ketik pertanyaan").fill("Apa yang ada di depan saya?"); await sri.getByRole("button", { name: "Kirim" }).click();
  await expect(sri.getByLabel("Hasil", { exact: true })).toContainText(label);
  // Dengan AI aktif, pertanyaan dan gambar dikirim setelah pengguna mengizinkan
  let body = "";
  await sri.route("**/api/v1/assistant/status", async (r) => { const x = await r.fetch(); await r.fulfill({ json: { ...(await x.json()), scene_description: true } }); });
  await sri.route("**/api/v1/vision/ask", async (r) => { body = r.request().postDataBuffer()?.toString("latin1") ?? ""; await r.fulfill({ json: { answer: "Cangkirnya putih.", engine: "llm:uji", client_action: null } }); });
  await sri.reload(); await sri.getByRole("button", { name: "Nyalakan kamera" }).click();
  await sri.getByLabel("Ketik pertanyaan").fill("Warnanya apa?"); await sri.getByRole("button", { name: "Kirim" }).click();
  await expect(sri.getByRole("dialog")).toContainText("Google"); expect(body).toBe(""); await sri.getByRole("button", { name: "Izinkan", exact: true }).click();
  await expect(sri.getByLabel("Hasil", { exact: true })).toContainText("Cangkirnya putih."); expect(body).toContain("Warnanya apa?"); expect(body).toContain("image/jpeg");
  await expect(sri.getByLabel("Tampilan kamera")).toBeVisible();
  await sri.getByRole("button", { name: "Matikan kamera" }).click(); await expect(sri.getByRole("button", { name: "Nyalakan kamera" })).toBeVisible();
});
