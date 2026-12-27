"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, FileText, Image as Pic, ScanSearch, Sparkles, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useConsent } from "@/components/consent";
import { Badge, Button, message, Note, Panel, Title } from "@/components/ui";
import { useSpeak } from "@/components/voice";
import { api } from "@/lib/api";
import { detect, type Found, sentence, SURE } from "@/lib/detect";
import { stamp } from "@/lib/format";
import { useGuard } from "@/lib/session";

type Mode = "read" | "objects" | "describe";
type Result = { text: string; sure: boolean; mode: Mode; found?: Found[] };
export default function Page() { return useGuard(["user"]) ? <Vision /> : null; }

function Vision() {
  const consent = useConsent(), say = useSpeak(), qc = useQueryClient();
  const ai = useQuery({ queryKey: ["ai"], queryFn: () => api<{ scene_description: boolean }>("/assistant/status") });
  const past = useQuery({ queryKey: ["vision"], queryFn: () => api<{ id: string; result: string; created_at: string }[]>("/vision/sessions?limit=5") });
  const video = useRef<HTMLVideoElement>(null), canvas = useRef<HTMLCanvasElement>(null), stream = useRef<MediaStream | null>(null);
  const [on, setOn] = useState(false), [shot, setShot] = useState(false), [busy, setBusy] = useState<Mode | null>(null), [res, setRes] = useState<Result | null>(null), [error, setError] = useState<string | null>(null);
  const off = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setOn(false); };
  useEffect(() => off, []);
  const open = async () => {
    if (!(await consent.need("camera"))) return;
    setError(null); setRes(null); setShot(false);
    try { stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1600 } }, audio: false }); setOn(true); video.current!.srcObject = stream.current; await video.current!.play(); say("Kamera aktif."); }
    catch { setError("Kamera tidak bisa dibuka. Periksa izin kamera di browser, atau pilih foto."); }
  };
  const draw = (src: CanvasImageSource, w: number, h: number) => { const k = Math.min(1, 1600 / Math.max(w, h)), c = canvas.current!; c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height); setShot(true); };
  const pick = async (f?: File) => { if (!f || !(await consent.need("camera"))) return; off(); setRes(null); setError(null); try { const b = await createImageBitmap(f); draw(b, b.width, b.height); } catch { setError("File ini bukan foto yang bisa dibaca."); } };

  const run = async (mode: Mode) => {
    if (mode === "describe" && !(await consent.need("ai_processing"))) return;
    if (on) { const v = video.current!; draw(v, v.videoWidth, v.videoHeight); off(); }
    setBusy(mode); setError(null); setRes(null);
    try {
      const c = canvas.current!;
      let r: Result;
      if (mode === "objects") {
        const t = performance.now(), found = await detect(c);
        r = { mode, found, text: sentence(found), sure: found.some((f) => f.score >= SURE) };
        void api("/vision/objects", { body: { summary: r.text, confidence: found[0]?.score ?? null, duration_ms: Math.round(performance.now() - t) } }).then(() => qc.invalidateQueries({ queryKey: ["vision"] }), () => {});
      } else {
        const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error())), "image/jpeg", 0.9)), form = new FormData();
        form.append("image", blob, "foto.jpg"); form.append("mode", mode);
        r = { ...(await api<Omit<Result, "mode">>("/vision/analyze", { body: form, timeout: 90000 })), mode };
        void qc.invalidateQueries({ queryKey: ["vision"] });
      }
      setRes(r); say(r.text);
    } catch (e) { const m = mode === "objects" && !(e as { status?: number }).status ? "Pengenal benda gagal dimuat di browser ini. Coba lagi, atau pakai Baca tulisan." : message(e); setError(m); say(m); }
    setBusy(null);
  };
  const c = canvas.current, ready = on || shot;
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <Title sub="Arahkan kamera ke tulisan atau benda, lalu pilih bantuan yang Anda perlukan.">Asisten kamera</Title>
      <div className="relative grid min-h-64 place-items-center overflow-hidden rounded-2xl bg-[#101828] text-white">
        <video ref={video} playsInline muted className={on ? "w-full" : "hidden"} aria-label="Tampilan kamera" />
        <div className={shot && !on ? "relative w-full" : "hidden"}><canvas ref={canvas} role="img" aria-label="Foto yang diambil" className="block w-full" />
          {c && res?.found?.map((f, i) => <div key={i} aria-hidden className={`absolute rounded border-4 ${f.obstacle ? "border-[#f5a623]" : "border-[#2dc7b8]"} ${f.score < SURE ? "border-dashed" : ""}`} style={{ left: `${(f.box[0] / c.width) * 100}%`, top: `${(f.box[1] / c.height) * 100}%`, width: `${(f.box[2] / c.width) * 100}%`, height: `${(f.box[3] / c.height) * 100}%` }}><span className="absolute left-0 top-0 whitespace-nowrap bg-[#101828] px-2 py-0.5 text-sm font-semibold">{f.score < SURE && "mungkin "}{f.label}</span></div>)}
        </div>
        {!ready && <div className="on-dark grid gap-3 p-8"><Button big tone="white" onClick={open}><Camera aria-hidden />Nyalakan kamera</Button></div>}
        {on && <p role="status" className="absolute left-3 top-3 flex items-center gap-2 rounded-lg bg-[#101828] px-3 py-1.5 font-semibold"><span aria-hidden className="size-3 rounded-full bg-[#ff6b5e]" />Kamera aktif</p>}
      </div>
      {ready ? <>
        <div className="grid gap-3 mid:grid-cols-3">
          <Button big busy={busy === "read"} disabled={!!busy} onClick={() => run("read")}><FileText aria-hidden />Baca tulisan</Button>
          <Button big busy={busy === "objects"} disabled={!!busy} onClick={() => run("objects")}><ScanSearch aria-hidden />Kenali benda</Button>
          <Button big tone="secondary" busy={busy === "describe"} disabled={!!busy || !ai.data?.scene_description} onClick={() => run("describe")}><Sparkles aria-hidden />Jelaskan suasana</Button>
        </div>
        {ai.data && !ai.data.scene_description && <p className="text-muted">Jelaskan suasana belum tersedia karena layanan AI belum diaktifkan.</p>}
        <div className="flex flex-wrap gap-3">{on ? <Button tone="quiet" onClick={off}>Matikan kamera</Button> : <Button tone="secondary" onClick={open}><Camera aria-hidden />Foto lagi</Button>}</div>
      </> : null}
      <label className="flex min-h-12 w-fit cursor-pointer items-center gap-2 rounded-lg px-4 font-semibold text-blue-dark focus-within:outline-3 focus-within:outline-blue hover:bg-soft"><Pic aria-hidden />Pilih foto dari perangkat<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} /></label>
      {busy && <p role="status" className="text-lg font-semibold">{busy === "objects" ? "Mengenali benda di perangkat Anda. Pertama kali bisa agak lama…" : "Sedang membaca foto…"}</p>}
      {error && <Note tone="bad" role="alert">{error}</Note>}
      {res && <Panel title="Hasil" action={res.sure ? undefined : <Badge tone="warn">Kurang yakin</Badge>}><p aria-live="assertive" className="whitespace-pre-line text-2xl font-semibold leading-snug [overflow-wrap:anywhere]">{res.text}</p>
        <Button tone="secondary" className="mt-5" onClick={() => say(res.text, true)}><Volume2 aria-hidden />Bacakan lagi</Button>{res.mode === "read" && <p className="mt-4 text-muted">Untuk label obat, minta apoteker atau pendamping memeriksa ulang.</p>}</Panel>}
      <Note tone="warn">Kamera bisa salah dan tidak mengukur jarak. Tetap gunakan tongkat, anjing pemandu, atau pendamping saat berjalan.</Note>
      {!!past.data?.length && <Panel title="Hasil terakhir"><ul className="divide-y divide-line">{past.data.map((v) => <li key={v.id} className="py-3"><p className="line-clamp-2">{v.result}</p><p className="text-sm text-muted">{stamp(v.created_at)}. Fotonya tidak disimpan.</p></li>)}</ul></Panel>}
      {consent.dialog}
    </div>
  );
}
