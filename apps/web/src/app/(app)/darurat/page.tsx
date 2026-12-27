"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Phone } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useConsent } from "@/components/consent";
import { Badge, type BadgeTone, Button, buttonClass, cx, LinkButton, message, Note, Panel, Title, useToast } from "@/components/ui";
import { useSpeak } from "@/components/voice";
import { api, ApiError } from "@/lib/api";
import { clock, SOS, stamp, tel } from "@/lib/format";
import { useGuard, useMe } from "@/lib/session";
import type { Contact, Page as P, Sos, SosStatus } from "@/lib/types";

const OPEN: SosStatus[] = ["countdown", "sending", "delivered", "unconfirmed", "failed", "acknowledged"];
const TONE: Record<SosStatus, BadgeTone> = { countdown: "info", sending: "info", delivered: "ok", unconfirmed: "warn", failed: "bad", acknowledged: "ok", closed: "plain", cancelled: "plain" };
const PERSON = { queued: ["info", "Sedang mengirim"], accepted: ["warn", "Belum pasti sampai"], delivered: ["ok", "Sampai"], failed: ["bad", "Gagal"] } as const;
export default function Page() { return useGuard(["user"]) ? <Emergency /> : null; }

const position = () => new Promise<object | null>((ok) => {
  if (!navigator.geolocation) return ok(null);
  setTimeout(() => ok(null), 2500);
  navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, at: new Date(p.timestamp).toISOString() }), () => ok(null), { timeout: 2400, maximumAge: 300000 });
});

function Emergency() {
  const me = useMe(), qc = useQueryClient(), toast = useToast(), say = useSpeak(), consent = useConsent();
  const list = useQuery({ queryKey: ["sos", "list"], queryFn: () => api<P<Sos>>("/emergency/events?limit=10"), refetchInterval: 5000 });
  const contacts = useQuery({ queryKey: ["contacts"], queryFn: () => api<Contact[]>("/emergency/contacts") });
  const [saved, setSaved] = useState<Pick<Contact, "name" | "phone">[]>([]);
  // Nomor disimpan di perangkat agar tombol telepon tetap ada tanpa internet. Dihapus saat keluar.
  useEffect(() => { if (contacts.data) localStorage.setItem("nexa-kontak", JSON.stringify(contacts.data.map(({ name, phone }) => ({ name, phone })))); try { setSaved(JSON.parse(localStorage.getItem("nexa-kontak") ?? "[]")); } catch { /* data lama rusak */ } }, [contacts.data]);
  const [current, setCurrent] = useState<Sos | null>(null), [pending, setPending] = useState<{ key: string; drill: boolean; location?: object | null } | null>(null), [problem, setProblem] = useState<string | null>(null);
  const event = current ?? list.data?.items.find((e) => OPEN.includes(e.status)) ?? null;

  const attempt = useCallback(async (p: NonNullable<typeof pending>) => {
    try {
      const e = await api<Sos>("/emergency/trigger", { body: { idempotency_key: p.key, drill: p.drill, ...(p.location ? { location: p.location } : {}) }, timeout: 7000 });
      setPending(null); setProblem(null); setCurrent(e);
    } catch (e) {
      const text = e instanceof ApiError && e.status && e.status < 500 ? e.message : "SOS belum terkirim. Kami terus mencoba. Telepon sekarang dengan tombol di bawah.";
      setProblem(text);
      if (e instanceof ApiError && e.status && e.status < 500) setPending(null);
    }
  }, []);
  const start = async (drill: boolean) => {
    const location = consent.granted("location") ? await position() : null;
    const p = { key: crypto.randomUUID(), drill, location };
    setPending(p); setProblem(null); await attempt(p);
  };
  useEffect(() => { if (!pending || !problem) return; const t = setInterval(() => attempt(pending), 5000); return () => clearInterval(t); }, [pending, problem, attempt]);

  const id = event?.id, live = !!event && OPEN.includes(event.status);
  useEffect(() => {
    if (!id || !live) return;
    let stop = false;
    const t = setInterval(async () => { try { const e = await api<Sos>(`/emergency/events/${id}`, { timeout: 7000 }); if (!stop) { setCurrent(e); setProblem(null); } } catch { if (!stop) setProblem("Koneksi terputus. Status di bawah mungkin tidak terbaru. Telepon bila perlu."); } }, 1500);
    return () => { stop = true; clearInterval(t); };
  }, [id, live]);
  const status = event?.status, responder = event?.responder;
  useEffect(() => { const t = status && { delivered: "Pesan sudah sampai ke kontak Anda.", unconfirmed: "Pesan dikirim, tetapi belum pasti sampai.", failed: "Pesan gagal terkirim. Silakan telepon.", acknowledged: `${responder} menanggapi.`, countdown: "", sending: "", closed: "", cancelled: "SOS dibatalkan." }[status]; if (t) say(t); /* eslint-disable-next-line */ }, [status]);
  const act = async (verb: "cancel" | "send-now" | "close") => { try { setCurrent(await api<Sos>(`/emergency/events/${id}/${verb}`, { method: "POST", timeout: 8000 })); void qc.invalidateQueries({ queryKey: ["sos"] }); } catch (e) { setProblem(verb === "cancel" ? "Pembatalan belum sampai ke server. Coba tekan Batalkan lagi." : message(e)); } };

  const phones = (
    <Panel title="Telepon langsung">
      <div className="grid gap-3">
        <a href={tel(me.preferences.emergency_number)} className={cx(buttonClass("danger", true), "min-h-18")}><Phone aria-hidden />Layanan darurat {me.preferences.emergency_number}</a>
        {saved.map((c) => <a key={c.phone} href={tel(c.phone)} className={cx(buttonClass("secondary", true))}><Phone aria-hidden />{c.name}</a>)}
      </div>
      <p className="mt-4 text-sm text-muted">Layanan 112 belum tersedia di semua daerah. Pastikan nomor yang berlaku di tempat Anda lewat Pengaturan. Telepon membutuhkan ponsel dengan pulsa atau jaringan seluler.</p>
    </Panel>
  );

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <Title>{event && event.status !== "closed" && event.status !== "cancelled" ? (event.is_drill ? "Latihan SOS" : "SOS aktif") : "Bantuan darurat"}</Title>
      {event?.is_drill && live && <Note tone="info">Ini latihan. Pesan ke keluarga juga diberi tanda latihan.</Note>}
      {problem && <Note tone="bad" role="alert">{problem}</Note>}
      {pending && !event && <div role="status" className="rounded-2xl bg-soft-danger p-8 text-center text-2xl font-bold text-danger-dark">Menghubungi server…<br /><span className="text-lg font-medium">Pesan belum terkirim</span><br /><Button tone="secondary" className="mt-5" onClick={() => { setPending(null); setProblem(null); }}>Hentikan</Button></div>}
      {live && event ? <Active key={event.id} e={event} act={act} total={me.preferences.sos_countdown} /> : !pending && <>
        {event && <Note tone="ok" role="status">{event.status === "cancelled" ? "SOS dibatalkan." : "SOS sudah selesai."}</Note>}
        {contacts.data && !contacts.data.length ? <Note tone="warn">SOS butuh minimal satu kontak. <LinkButton tone="secondary" className="mt-3" href="/keluarga?kontak=1">Tambah kontak</LinkButton></Note> : <SosButton method={me.preferences.sos_method} onFire={() => start(false)} />}
        {!consent.granted("location") && <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-muted">Lokasi belum ikut dikirim saat SOS.</p><Button tone="secondary" onClick={() => consent.need("location").then((ok) => ok && navigator.geolocation?.getCurrentPosition(() => toast("Lokasi siap dipakai saat SOS"), () => toast("Browser belum mengizinkan lokasi", "bad")))}>Izinkan lokasi</Button></div>}
      </>}
      {phones}
      {!live && !!contacts.data?.length && <Panel title="Coba dulu dengan latihan"><p className="mb-4 text-muted">Pastikan keluarga benar-benar menerima pesan Anda. Mereka akan melihat tanda “LATIHAN”.</p><Button tone="secondary" onClick={() => start(true)}>Mulai latihan</Button></Panel>}
      <Panel title="Riwayat">{list.data?.items.length ? <ul className="divide-y divide-line">{list.data.items.map((e) => <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><span>{stamp(e.created_at)}{e.is_drill && ", latihan"}{e.responder && `, ditanggapi ${e.responder}`}</span><Badge tone={TONE[e.status]}>{SOS[e.status]}</Badge></li>)}</ul> : <p className="text-muted">Belum ada kejadian.</p>}</Panel>
      {consent.dialog}
    </div>
  );
}

const HINT = { hold: "Tekan dan tahan 1,5 detik", double: "Tekan dua kali", single: "Tekan sekali" };
export function SosButton({ method, onFire }: { method: "hold" | "double" | "single"; onFire: () => void }) {
  const [on, setOn] = useState(false), timer = useRef<ReturnType<typeof setTimeout>>(undefined), last = useRef(0), fired = useRef(false);
  const fire = () => { if (fired.current) return; fired.current = true; setTimeout(() => { fired.current = false; }, 1500); onFire(); };
  const down = () => { if (method !== "hold") return; setOn(true); clearTimeout(timer.current); timer.current = setTimeout(() => { setOn(false); fire(); }, 1500); };
  const up = () => { clearTimeout(timer.current); setOn(false); };
  useEffect(() => () => clearTimeout(timer.current), []);
  const click = (e: React.MouseEvent) => {
    if (method === "single") return fire();
    // Pembaca layar mengirim klik tanpa gerakan penunjuk (detail 0), sehingga tidak perlu menahan.
    if (method === "hold") { if (e.detail === 0 && !on) fire(); return; }
    if (Date.now() - last.current < 1200) { last.current = 0; setOn(false); fire(); } else { last.current = Date.now(); setOn(true); setTimeout(() => setOn(false), 1200); }
  };
  return (
    <button type="button" onPointerDown={down} onPointerUp={up} onPointerLeave={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()} onClick={click}
      onKeyDown={(e) => { if (method === "hold" && (e.key === " " || e.key === "Enter")) { e.preventDefault(); if (!e.repeat) down(); } }} onKeyUp={(e) => { if (method === "hold" && (e.key === " " || e.key === "Enter")) up(); }}
      className="relative mx-auto grid aspect-square w-full max-w-80 select-none touch-none place-content-center overflow-hidden rounded-full bg-danger text-center text-white ring-8 ring-soft-danger">
      <motion.span aria-hidden className="absolute inset-0 origin-bottom bg-danger-dark" initial={false} animate={{ scaleY: on ? 1 : 0 }} transition={{ duration: on && method === "hold" ? 1.5 : 0.15, ease: "linear" }} />
      <span className="relative text-6xl font-extrabold">SOS</span><span className="relative mt-2 text-lg font-semibold">{on && method === "double" ? "Tekan sekali lagi" : HINT[method]}</span>
    </button>
  );
}

function Active({ e, act, total }: { e: Sos; act: (v: "cancel" | "send-now" | "close") => void; total: number }) {
  // Selisih jam perangkat dan server dihitung sekali agar hitung mundur tidak meleset.
  const offset = useRef(Date.parse(e.server_time) - Date.now());
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 200); return () => clearInterval(t); }, []);
  const left = Math.max(0, Math.ceil((Date.parse(e.send_at) - now - offset.current) / 1000));
  if (e.status === "countdown") return (
    <div className="grid gap-4 rounded-2xl bg-soft-danger p-6 text-center">
      <p className="text-xl font-semibold text-danger-dark">Pesan dikirim dalam</p><p role="timer" aria-label={`${left} detik`} className="text-8xl font-extrabold tabular-nums text-danger-dark">{left}</p>
      <div aria-hidden className="h-2 overflow-hidden rounded bg-white"><div className="h-full bg-danger transition-[width] duration-200" style={{ width: `${(left / total) * 100}%` }} /></div>
      <Button big tone="white" className="min-h-20 ring-2 ring-inset ring-[#101828]" data-autofocus onClick={() => act("cancel")}>Batalkan</Button><Button big tone="danger" onClick={() => act("send-now")}>Kirim sekarang</Button>
    </div>
  );
  const head: Partial<Record<SosStatus, string>> = { sending: "Sedang mengirim…", delivered: "Pesan sudah sampai", unconfirmed: "Pesan dikirim, belum pasti sampai", failed: "Pesan gagal terkirim", acknowledged: `${e.responder} menangani` };
  return (
    <div className={cx("grid gap-5 rounded-2xl p-6", e.status === "failed" ? "bg-soft-danger" : e.status === "unconfirmed" ? "bg-soft-amber" : e.status === "sending" ? "bg-soft" : "bg-soft-ok")}>
      <motion.p key={e.status} initial={{ x: -10 }} animate={{ x: 0 }} role="status" className="text-3xl font-bold text-[#101828]">{head[e.status]}</motion.p>
      {e.status === "failed" && <p className="text-lg text-[#101828]">Jangan menunggu. Telepon dengan tombol di bawah.</p>}
      {e.escalation_done && <p className="text-lg font-semibold text-danger-dark">Belum ada yang menanggapi. Telepon sekarang.</p>}
      <ul className="divide-y divide-line rounded-xl bg-surface px-4">{e.contacts.map((c) => <li key={c.contact_id ?? c.name} className="flex flex-wrap items-center justify-between gap-2 py-3"><span className="text-lg font-semibold">{c.name}{c.error && <span className="block text-sm font-normal text-muted">{c.error}</span>}</span><Badge tone={PERSON[c.status][0]}>{PERSON[c.status][1]}</Badge></li>)}</ul>
      {e.location_at && <p className="text-[#101828]">Lokasi pukul {clock(e.location_at)} ikut disimpan untuk orang yang Anda izinkan.</p>}
      <div className="grid gap-3 mid:grid-cols-2"><Button big onClick={() => act("close")}>Saya sudah aman</Button><Button big tone="secondary" onClick={() => act("cancel")}>Batalkan SOS</Button></div>
    </div>
  );
}
