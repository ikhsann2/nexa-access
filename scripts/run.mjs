/**
 * Menjalankan seluruh NEXA ACCESS di komputer sendiri tanpa Docker.
 *   node scripts/run.mjs          pasang bila perlu, lalu jalankan
 *   node scripts/run.mjs setup    pasang saja
 * PostgreSQL sungguhan dijalankan dari paket embedded-postgres. Datanya ada di folder .data.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { appendFileSync, chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), win = process.platform === "win32";
const back = join(root, "backend"), web = join(root, "apps", "web"), data = join(root, ".data");
const py = join(back, ".venv", win ? "Scripts/python.exe" : "bin/python");
const PORT = { web: +(process.env.WEB_PORT ?? 3100), api: +(process.env.API_PORT ?? 8100), db: +(process.env.DB_PORT ?? 54329) };
mkdirSync(data, { recursive: true });
const log = (t) => appendFileSync(join(data, "log.txt"), `${new Date().toISOString()} ${t}\n`);
const say = (t) => { log(t); console.log(`\n>> ${t}`); };
const stop = (t) => { log(`GAGAL: ${t}`); console.error(`\nGAGAL: ${t}`); process.exit(1); };
process.on("unhandledRejection", (e) => stop(e?.stack ?? String(e)));
process.on("uncaughtException", (e) => stop(e?.stack ?? String(e)));
const run = (cmd, args, cwd, env = {}) => { const r = spawnSync(cmd, args, { cwd, stdio: "inherit", shell: win && cmd === "npm", env: { ...process.env, ...env } }); if (r.status !== 0) stop(`${cmd} ${args.join(" ")} (kode ${r.status}${r.error ? `, ${r.error.message}` : ""})`); };
const hash = (...files) => { const h = createHash("sha1"); files.forEach((f) => existsSync(f) && h.update(readFileSync(f))); return h.digest("hex"); };
/** Langkah pemasangan hanya diulang bila berkas penentunya berubah. */
const once = async (name, key, fn) => { const f = join(data, `${name}.stamp`); if (existsSync(f) && readFileSync(f, "utf8") === key) return; await fn(); writeFileSync(f, key); };

if (+process.versions.node.split(".")[0] < 20) stop("Node.js 20 atau lebih baru dibutuhkan. Unduh di https://nodejs.org");
/** Mengunduh uv, pemasang Python dari Astral, lewat PyPI. Isinya dicocokkan dengan sidik SHA-256 dari PyPI. */
async function fetchUv() {
  const cpu = process.arch === "arm64", want = win ? (cpu ? "win_arm64" : "win_amd64") : process.platform === "darwin" ? (cpu ? "macosx_11_0_arm64" : "macosx_10_12_x86_64") : cpu ? "manylinux_2_17_aarch64" : "manylinux_2_17_x86_64";
  const info = await (await fetch("https://pypi.org/pypi/uv/json")).json(), f = info.urls.find((u) => u.filename.includes(want));
  if (!f) stop(`Tidak ada pemasang Python untuk ${want}. Pasang Python 3.12 dari https://python.org.`);
  const bytes = Buffer.from(await (await fetch(f.url)).arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== f.digests.sha256) stop("Unduhan rusak. Coba lagi.");
  const dir = join(data, "uv"), zip = join(dir, "uv.zip");
  mkdirSync(dir, { recursive: true });
  writeFileSync(zip, bytes);
  run(win || process.platform === "darwin" ? "tar" : "unzip", win || process.platform === "darwin" ? ["-xf", "uv.zip"] : ["-qo", "uv.zip"], dir);
  const exe = join(dir, `uv-${info.info.version}.data`, "scripts", win ? "uv.exe" : "uv");
  if (!win) chmodSync(exe, 0o755);
  return exe;
}
/** Python 3.11 sampai 3.13 dipilih karena semua paketnya tersedia dalam bentuk siap pasang. */
async function makeVenv(venv) {
  const list = win ? [["py", ["-3.12"]], ["py", ["-3.13"]], ["py", ["-3.11"]], ["python", []], ["python3", []], ["py", ["-3"]]] : [["python3.12", []], ["python3.13", []], ["python3.11", []], ["python3", []], ["python", []]];
  for (const [c, a] of list) {
    const r = spawnSync(c, [...a, "-c", "import sys;print('%d.%d'%sys.version_info[:2])"], { encoding: "utf8" }), v = r.status === 0 ? r.stdout.trim() : null;
    log(`cek ${c} ${a.join(" ")}: ${v ?? "tidak ada"}`);
    if (!v) continue;
    if (!process.env.FORCE_UV && ["3.11", "3.12", "3.13"].includes(v)) return run(c, [...a, "-m", "venv", venv], back);
  }
  say("Mengambil Python 3.12 khusus untuk aplikasi ini. Python lain di komputer tidak diubah");
  const uv = await fetchUv();
  run(uv, ["venv", "--seed", "--clear", "--python", "3.12", venv], back, { UV_PYTHON_INSTALL_DIR: join(data, "python"), UV_CACHE_DIR: join(data, "uv-cache"), UV_PYTHON_PREFERENCE: "only-managed" });
}
function sources(dir, out = []) { for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) sources(p, out); else out.push(p); } return out; }

async function setup() {
  await once("npm-root", hash(join(root, "package.json")), () => { say("Memasang PostgreSQL lokal"); run("npm", ["install", "--no-audit", "--no-fund"], root); });
  await once("python", hash(join(back, "requirements.txt")), async () => {
    say("Memasang backend. Pertama kali bisa beberapa menit");
    if (!existsSync(py)) await makeVenv(join(back, ".venv"));
    run(py, ["-m", "pip", "install", "-q", "--disable-pip-version-check", "-r", "requirements.txt"], back);
  });
  run(py, ["-m", "app.cli", "init-env"], back);
  await once("npm-web", hash(join(web, "package-lock.json")), () => { say("Memasang website"); run("npm", ["ci", "--no-audit", "--no-fund"], web); });
  const env = { API_URL: `http://127.0.0.1:${PORT.api}`, NEXT_PUBLIC_WS_URL: `ws://localhost:${PORT.api}`, NEXT_TELEMETRY_DISABLED: "1" };
  await once("build", hash(...sources(join(web, "src")), join(web, "next.config.ts"), join(web, "package-lock.json")) + PORT.api, () => { say("Menyiapkan website"); run("npm", ["run", "build"], web, env); });
  return env;
}
const free = (port) => new Promise((ok) => { const s = createServer().once("error", () => ok(false)).once("listening", () => s.close(() => ok(true))).listen(port, "127.0.0.1"); });

const webEnv = await setup();
if (process.argv[2] === "setup") { say("Pemasangan selesai"); process.exit(0); }
for (const [n, p] of Object.entries(PORT)) if (!(await free(p))) stop(`Port ${p} (${n}) sedang dipakai. Tutup jendela NEXA ACCESS yang lain, lalu coba lagi.`);

const { default: EmbeddedPostgres } = await import("embedded-postgres");
const passFile = join(data, "db-password"), dbDir = join(data, "postgres");
if (!existsSync(passFile)) writeFileSync(passFile, randomBytes(18).toString("hex"), { mode: 0o600 });
const password = readFileSync(passFile, "utf8");
const pg = new EmbeddedPostgres({ databaseDir: dbDir, user: "nexa", password, port: PORT.db, persistent: true, initdbFlags: ["--encoding=UTF8", "--locale=C"], createPostgresUser: process.getuid?.() === 0, onLog: () => {}, onError: (e) => e && !/LOG:|WARNING|HINT/.test(String(e)) && console.error(String(e)) });
say("Menyalakan database");
const fresh = !existsSync(join(dbDir, "PG_VERSION"));
if (fresh) await pg.initialise();
await pg.start();
if (fresh) await pg.createDatabase("nexa");
const apiEnv = { DATABASE_URL: `postgresql+psycopg://nexa:${password}@127.0.0.1:${PORT.db}/nexa`, WEB_URL: `http://localhost:${PORT.web}`, PUBLIC_API_URL: `http://localhost:${PORT.api}`, PYTHONUTF8: "1" };
writeFileSync(join(data, "database-url"), apiEnv.DATABASE_URL, { mode: 0o600 });
run(py, ["-m", "alembic", "upgrade", "head"], back, apiEnv);

const kids = [
  spawn(py, ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", String(PORT.api), "--log-level", "warning"], { cwd: back, stdio: "inherit", env: { ...process.env, ...apiEnv } }),
  spawn(process.execPath, [join(web, "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(PORT.web)], { cwd: web, stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, ...webEnv } }),
];
let ending = false;
const end = async (code = 0) => { if (ending) return; ending = true; kids.forEach((k) => k.kill()); await pg.stop().catch(() => {}); process.exit(code); };
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, () => end());
kids.forEach((k, i) => k.on("exit", (c) => { if (!ending) { console.error(`${i ? "Website" : "API"} berhenti (${c}).`); void end(1); } }));

const url = `http://localhost:${PORT.web}`;
for (let i = 0; i < 90; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT.api}/api/v1/health`)).ok && (await fetch(url)).ok) break; } catch { /* belum siap */ } if (i === 89) { console.error("Aplikasi tidak merespons."); await end(1); } await new Promise((r) => setTimeout(r, 1000)); }
say(`NEXA ACCESS siap di ${url}`);
console.log(`   Dokumentasi API: http://localhost:${PORT.api}/docs\n   Untuk berhenti: tekan Ctrl+C di jendela ini.`);
if (!process.env.NO_OPEN) spawn(win ? "cmd" : process.platform === "darwin" ? "open" : "xdg-open", win ? ["/c", "start", "", url] : [url], { stdio: "ignore", detached: true }).on("error", () => {}).unref();
