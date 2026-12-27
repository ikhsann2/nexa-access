"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, FileText, Image as Pic, ScanSearch, Send, Sparkles, SwitchCamera, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useConsent } from "@/components/consent";
import { Badge, Button, cx, inputClass, message, Note, Panel, Title } from "@/components/ui";
import { HandsFree, type Talk, TalkButton, useClientActions, useSpeak } from "@/components/voice";
import { api } from "@/lib/api";
import { Announcer, detect, detectLive, type Found, loadModel, sentence, SURE } from "@/lib/detect";
import { stamp } from "@/lib/format";
import { useGuard } from "@/lib/session";
import { hush } from "@/lib/speech";
import type { ClientAction } from "@/lib/types";

type Mode = "read" | "objects" | "describe" | "ask";
type Result = { text: string; sure: boolean; mode: Mode; found?: Found[]; q?: string };
type View = { found: Found[]; w: number; h: number };
export default function Page() { return useGuard(["user"]) ? <Vision /> : null; }

function Boxes({ found, w, h }: View) {
  return <>{found.map((f, i) => (
    <div key={i} aria-hidden className={cx("absolute rounded border-4", f.obstacle ? "border-[#f5a623]" : "border-[#2dc7b8]", f.score < SURE && "border-dashed")} style={{ left: `${(f.box[0] / w) * 100}%`, top: `${(f.box[1] / h) * 100}%`, width: `${(f.box[2] / w) * 100}%`, height: `${(f.box[3] / h) * 100}%` }}>
      <span className="absolute left-0 top-0 whitespace-nowrap bg-[#101828] px-2 py-0.5 text-sm font-semibold">{f.score < SURE && "mungkin "}{f.label}</span>
    </div>
  ))}</>;
}

function Vision() {
  const consent = useConsent(), say = useSpeak(), act = useClientActions(), qc = useQueryClient();
  const ai = useQuery({ queryKey: ["ai"], queryFn: () => api<{ scene_description: boolean }>("/assistant/status") });
  const past = useQuery({ queryKey: ["vision"], queryFn: () => api<{ id: string; result: string; created_at: string }[]>("/vision/sessions?limit=5") });
  const video = useRef<HTMLVideoElement>(null), canvas = useRef<HTMLCanvasElement>(null), stream = useRef<MediaStream | null>(null), talk = useRef<Talk>(null);
  const [on, setOn] = useState(false), [shot, setShot] = useState(false), [front, setFront] = useState(false), [voice, setVoice] = useState(true), [chain, setChain] = useState(false);
  const [busy, setBusy] = useState<Mode | null>(null), [res, setRes] = useState<Result | null>(null), [error, setError] = useState<string | null>(null), [text, setText] = useState("");
  const [model, setModel] = useState<"load" | "ready" | "bad">("load"), [view, setView] = useState<View | null>(null), [heard, setHeard] = useState("");
  // Pengumuman otomatis diam selama pengguna bicara, NEXA menjawab, atau suara dimatikan.
  const quiet = useRef(false), mic = useRef(false), chained = useRef(false), seen = useRef<View | null>(null), turns = useRef<{ q: string; a: string }[]>([]);
  chained.current = chain;
  const speakLive = useRef<(t: string) => void>(() => {});
  speakLive.current = (t) => { setHeard(t); if (voice && !quiet.current && !mic.current) void say(t, true); };

  const off = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setOn(false); setView(null); seen.current = null; };
  useEffect(() => () => { stream.current?.getTracks().forEach((t) => t.stop()); }, []);

  const open = async (face = front) => {
    if (!(await consent.need("camera"))) return;
    off(); setError(null); setRes(null); setShot(false); setHeard("");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: face ? "user" : "environment", width: { ideal: 1280 } }, audio: false });
      stream.current = s; setFront(face); setOn(true); video.current!.srcObject = s; await video.current!.play(); void say("Kamera aktif.");
    } catch { off(); setError("Kamera tidak bisa dibuka. Periksa izin kamera di browser, atau pilih foto."); }
  };

  // Deteksi langsung: gambar diproses di perangkat, satu per satu, supaya tidak menumpuk di ponsel yang lambat.
  useEffect(() => {
    if (!on) return;
    let stop = false, lock: WakeLockSentinel | null = null;
    const said = new Announcer();
    const awake = () => { if (document.visibilityState === "visible") void navigator.wakeLock?.request("screen").then((l) => { if (stop) void l.release(); else lock = l; }, () => {}); };
    awake(); document.addEventListener("visibilitychange", awake);
    void (async () => {
      try { await loadModel(); } catch { if (!stop) setModel("bad"); return; }
      if (stop) return;
      setModel("ready");
      while (!stop) {
        const v = video.current, t = performance.now();
        if (v && v.readyState >= 2 && v.videoWidth && document.visibilityState === "visible") {
          try {
            const next = { found: await detectLive(v), w: v.videoWidth, h: v.videoHeight };
            if (stop) return;
            seen.current = next; setView(next);
            const line = said.next(next.found, next.w, performance.now());
            if (line) speakLive.current(line);
          } catch { if (!stop) setModel("bad"); return; }
        }
        await new Promise((ok) => setTimeout(ok, Math.max(40, 160 - (performance.now() - t))));
      }
    })();
    return () => { stop = true; document.removeEventListener("visibilitychange", awake); void lock?.release(); };
  }, [on]);

  const draw = (c: HTMLCanvasElement, src: CanvasImageSource, w: number, h: number, max = 1600) => { const k = Math.min(1, max / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height); return c; };
  const pick = async (f?: File) => { if (!f || !(await consent.need("camera"))) return; off(); setRes(null); setError(null); turns.current = []; try { const b = await createImageBitmap(f); draw(canvas.current!, b, b.width, b.height); setShot(true); } catch { setError("File ini bukan foto yang bisa dibaca."); } };
  /** Gambar yang sedang dilihat pengguna. Kamera tetap menyala. */
  const grab = (max: number) => { const v = video.current!, c = document.createElement("canvas"); return on ? draw(c, v, v.videoWidth, v.videoHeight, max) : draw(c, canvas.current!, canvas.current!.width, canvas.current!.height, max); };
  const photo = (max: number) => new Promise<Blob>((ok, no) => grab(max).toBlob((b) => (b ? ok(b) : no(new Error())), "image/jpeg", 0.88));

  const run = async (mode: Mode, q?: string) => {
    if (busy) return;
    if (mode === "describe" && !(await consent.need("ai_processing"))) return;
    quiet.current = true; hush(); setBusy(mode); setError(null); setRes(null);
    let answer = "", leave = false;
    try {
      let r: Result;
      if (mode === "objects") {
        const t = performance.now(), found = await detect(canvas.current!);
        r = { mode, found, text: sentence(found), sure: found.some((f) => f.score >= SURE) };
        void api("/vision/objects", { body: { summary: r.text, confidence: found[0]?.score ?? null, duration_ms: Math.round(performance.now() - t) } }).then(() => qc.invalidateQueries({ queryKey: ["vision"] }), () => {});
      } else if (mode === "ask") {
        const form = new FormData();
        form.append("image", await photo(1024), "foto.jpg"); form.append("question", q!); form.append("history", JSON.stringify(turns.current.slice(-4)));
        const a = await api<{ answer: string; client_action: ClientAction | null }>("/vision/ask", { body: form, timeout: 60000 });
        turns.current.push({ q: q!, a: a.answer.slice(0, 1500) }); act([a.client_action]); leave = !!a.client_action;
        r = { mode, q, text: a.answer, sure: true };
        void qc.invalidateQueries({ queryKey: ["vision"] });
      } else {
        const form = new FormData();
        form.append("image", await photo(1600), "foto.jpg"); form.append("mode", mode);
        r = { ...(await api<Omit<Result, "mode">>("/vision/analyze", { body: form, timeout: 90000 })), mode, q };
        void qc.invalidateQueries({ queryKey: ["vision"] });
      }
      setRes(r); answer = r.text;
    } catch (e) { answer = mode === "objects" && !(e as { status?: number }).status ? "Pengenal benda gagal dimuat di browser ini. Coba lagi, atau pakai Baca tulisan." : message(e); setError(answer); }
    setBusy(null);
    await say(answer);
    quiet.current = false;
    if (q && spoken.current && chained.current && !leave) talk.current?.listen();
  };
  const spoken = useRef(false);

  /** Pertanyaan ringan dijawab di perangkat. Sisanya ke AI bila aktif dan diizinkan. */
  const question = async (raw: string, voiced: boolean) => {
    const q = raw.trim().slice(0, 300);
    if (!q || busy) return;
    spoken.current = voiced; setText("");
    if (/\b(baca|bacakan|bacain)\b|\bobat apa\b|\bapa nama obat/i.test(q)) return run("read", q);
    if (ai.data?.scene_description && (await consent.need("ai_processing"))) return run("ask", q);
    quiet.current = true;
    const found = seen.current?.found ?? res?.found;
    const t = found ? sentence(found, "Saat ini terlihat") : on ? "Pengenal benda masih disiapkan. Coba sebentar lagi." : "Tekan Kenali benda dulu.";
    setRes({ mode: "ask", q, text: t, sure: true });
    await say(t);
    quiet.current = false;
    if (voiced && chained.current) talk.current?.listen();
  };

  const c = canvas.current, ready = on || shot;
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <Title sub="Nyalakan kamera, lalu tanyakan apa yang terlihat. NEXA menyebutkan benda yang dikenalinya.">Asisten kamera</Title>
      <div className="relative grid min-h-64 place-items-center overflow-hidden rounded-2xl bg-[#101828] text-white">
        <div className={on ? "relative w-fit" : "hidden"}>
          <video ref={video} playsInline muted className="block max-h-[62svh] max-w-full" aria-label="Tampilan kamera" />
          {view && <Boxes {...view} />}
        </div>
        <div className={shot && !on ? "relative w-fit" : "hidden"}><canvas ref={canvas} role="img" aria-label="Foto yang dipilih" className="block max-h-[62svh] max-w-full" />
          {c && res?.found && <Boxes found={res.found} w={c.width} h={c.height} />}
        </div>
        {!ready && <div className="on-dark grid gap-3 p-8"><Button big tone="white" onClick={() => open()}><Camera aria-hidden />Nyalakan kamera</Button></div>}
        {on && <p role="status" className="absolute bottom-3 left-3 flex items-center gap-2 rounded-lg bg-[#101828] px-3 py-1.5 font-semibold"><span aria-hidden className="size-3 rounded-full bg-[#ff6b5e]" />{model === "ready" ? "Deteksi langsung aktif" : model === "bad" ? "Kamera aktif" : "Menyiapkan pengenal benda…"}</p>}
      </div>
      {on && <>
        <p className="min-h-8 text-center text-xl font-semibold">{heard || (model === "ready" ? "Arahkan kamera perlahan ke sekitar Anda." : "")}</p>
        {model === "bad" && <Note tone="bad" role="alert">Pengenal benda tidak bisa berjalan di browser ini. Baca tulisan tetap bisa dipakai.</Note>}
        <div className="flex flex-wrap justify-center gap-3">
          <Button tone="secondary" aria-pressed={voice} onClick={() => { if (voice) hush(); setVoice(!voice); }}>{voice ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}{voice ? "Suara menyala" : "Suara mati"}</Button>
          <Button tone="secondary" onClick={() => open(!front)}><SwitchCamera aria-hidden />{front ? "Kamera belakang" : "Kamera depan"}</Button>
          <Button tone="quiet" onClick={() => { hush(); off(); }}>Matikan kamera</Button>
        </div>
      </>}
      {ready && <>
        <div className="grid gap-4 rounded-2xl border border-line bg-surface p-4">
          <TalkButton ref={talk} label="Tanya yang terlihat" busy={!!busy} onListening={(v) => { mic.current = v; }} onText={(t) => void question(t, true)} />
          <HandsFree on={chain} set={setChain} />
          <form className="flex gap-3" onSubmit={(e) => { e.preventDefault(); void question(text, false); }}>
            <input aria-label="Ketik pertanyaan" className={inputClass} placeholder="Misalnya: warna baju ini apa?" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} />
            <Button type="submit" disabled={!text.trim() || !!busy} aria-label="Kirim"><Send aria-hidden /></Button>
          </form>
        </div>
        <div className="grid gap-3 mid:grid-cols-3">
          <Button big busy={busy === "read"} disabled={!!busy} onClick={() => run("read")}><FileText aria-hidden />Baca tulisan</Button>
          {!on && <Button big busy={busy === "objects"} disabled={!!busy} onClick={() => run("objects")}><ScanSearch aria-hidden />Kenali benda</Button>}
          <Button big tone="secondary" busy={busy === "describe"} disabled={!!busy || !ai.data?.scene_description} onClick={() => run("describe")}><Sparkles aria-hidden />Jelaskan suasana</Button>
          {!on && <Button big tone="secondary" onClick={() => open()}><Camera aria-hidden />Nyalakan kamera</Button>}
        </div>
        {ai.data && !ai.data.scene_description && <p className="text-muted">Layanan AI belum diaktifkan. NEXA hanya bisa menyebutkan benda yang dikenali dan membaca tulisan.</p>}
      </>}
      <label className="flex min-h-12 w-fit cursor-pointer items-center gap-2 rounded-lg px-4 font-semibold text-blue-dark focus-within:outline-3 focus-within:outline-blue hover:bg-soft"><Pic aria-hidden />Pilih foto dari perangkat<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} /></label>
      {busy && <p role="status" className="text-lg font-semibold">{busy === "objects" ? "Mengenali benda di perangkat Anda. Pertama kali bisa agak lama…" : busy === "ask" ? "NEXA sedang melihat…" : "Sedang membaca foto…"}</p>}
      {error && <Note tone="bad" role="alert">{error}</Note>}
      {res && <Panel title="Hasil" action={res.sure ? undefined : <Badge tone="warn">Kurang yakin</Badge>}>{res.q && <p className="mb-2 text-muted">{res.q}</p>}<p aria-live="assertive" className="whitespace-pre-line text-2xl font-semibold leading-snug [overflow-wrap:anywhere]">{res.text}</p>
        <Button tone="secondary" className="mt-5" onClick={() => say(res.text, true)}><Volume2 aria-hidden />Bacakan lagi</Button>{res.mode === "read" && <p className="mt-4 text-muted">Untuk label obat, minta apoteker atau pendamping memeriksa ulang.</p>}</Panel>}
      <Note tone="warn">Kamera bisa salah, bisa melewatkan benda, dan tidak mengukur jarak. Tetap gunakan tongkat, anjing pemandu, atau pendamping saat berjalan.</Note>
      {!!past.data?.length && <Panel title="Hasil terakhir"><ul className="divide-y divide-line">{past.data.map((v) => <li key={v.id} className="py-3"><p className="line-clamp-2">{v.result}</p><p className="text-sm text-muted">{stamp(v.created_at)}. Fotonya tidak disimpan.</p></li>)}</ul></Panel>}
      {consent.dialog}
    </div>
  );
}
