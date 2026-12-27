"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import QR from "qrcode";
import { useEffect, useState } from "react";
import { useConsents } from "@/components/consent";
import { Badge, Button, Dialog, Failed, Input, message, Note, Panel, Select, Skeleton, Switch, Title, useToast } from "@/components/ui";
import { useSpeak } from "@/components/voice";
import { api } from "@/lib/api";
import { ago, stamp } from "@/lib/format";
import { useMe, useSession } from "@/lib/session";
import type { Device, Prefs } from "@/lib/types";

export default function Page() {
  const me = useMe();
  return <div className="grid gap-6"><Title>Pengaturan</Title><Look />{me.role === "user" && <><Sos /><Consent /><Devices /></>}<Profile /><Security /><Data /></div>;
}
const useSave = () => { const { savePrefs } = useSession(), toast = useToast(); return (p: Partial<Prefs>) => savePrefs(p).catch((e) => toast(message(e), "bad")); };

function Look() {
  const me = useMe(), p = me.preferences, save = useSave(), say = useSpeak();
  return (
    <Panel title="Tampilan dan suara">
      <div className="grid gap-1.5 pb-3"><label htmlFor="font" className="font-semibold">Ukuran huruf: {Math.round(p.font_scale * 100)}%</label>
        <div className="flex items-center gap-4"><span aria-hidden className="text-base">A</span><input id="font" type="range" min={1} max={2} step={0.1} value={p.font_scale} onChange={(e) => save({ font_scale: +e.target.value })} className="h-12 flex-1 accent-blue" /><span aria-hidden className="text-3xl font-bold">A</span></div></div>
      <div className="divide-y divide-line border-t border-line">
        <Switch label="Kontras tinggi" checked={p.high_contrast} onChange={(v) => save({ high_contrast: v })} />
        <Switch label="Kurangi gerakan" hint="Pengaturan perangkat Anda juga selalu diikuti." checked={p.reduced_motion} onChange={(v) => save({ reduced_motion: v })} />
        {me.role === "user" && <><Switch label="Tampilan sederhana" hint="Menampilkan lebih sedikit pilihan di Beranda." checked={p.simple_mode} onChange={(v) => save({ simple_mode: v })} />
          <Switch label="Bacakan jawaban NEXA" checked={p.speak_answers} onChange={(v) => save({ speak_answers: v })} /></>}
      </div>
      {me.role === "user" && <div className="mt-4 grid items-end gap-5 mid:grid-cols-3">
        <Select label="Kecepatan suara" value={p.speech_rate} onChange={(e) => save({ speech_rate: +e.target.value })}>{[[0.6, "Sangat lambat"], [0.75, "Lambat"], [0.9, "Sedang"], [1.1, "Agak cepat"], [1.4, "Cepat"]].concat([0.6, 0.75, 0.9, 1.1, 1.4].includes(p.speech_rate) ? [] : [[p.speech_rate, `${p.speech_rate}×`]]).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        <Select label="Keras suara" value={p.speech_volume} onChange={(e) => save({ speech_volume: +e.target.value })}>{[[0.4, "Pelan"], [0.7, "Sedang"], [1, "Keras"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        <Button tone="secondary" onClick={() => say("Halo, begini suara saya.", true)}>Dengarkan contoh</Button></div>}
    </Panel>
  );
}

function Sos() {
  const p = useMe().preferences, save = useSave(), [num, setNum] = useState(p.emergency_number), toast = useToast();
  return (
    <Panel title="SOS dan keselamatan">
      <div className="grid gap-5 mid:grid-cols-2">
        <Select label="Cara menekan SOS" value={p.sos_method} onChange={(e) => save({ sos_method: e.target.value as Prefs["sos_method"] })} hint="Pilih yang paling mudah untuk tangan Anda."><option value="hold">Tekan dan tahan</option><option value="double">Tekan dua kali</option><option value="single">Tekan sekali</option></Select>
        <Select label="Waktu untuk membatalkan" value={p.sos_countdown} onChange={(e) => save({ sos_countdown: +e.target.value })}>{[3, 5, 10, 15, 30].map((s) => <option key={s} value={s}>{s} detik</option>)}</Select>
        <form className="grid gap-3 mid:col-span-2 mid:grid-cols-[1fr_auto] mid:items-end" onSubmit={(e) => { e.preventDefault(); void save({ emergency_number: num }).then(() => toast("Nomor disimpan")); }}><Input label="Nomor layanan darurat di daerah Anda" type="tel" value={num} pattern="\+?\d{3,15}" onChange={(e) => setNum(e.target.value)} hint="112 belum berlaku di semua kabupaten dan kota. Tanyakan nomor yang benar ke puskesmas atau kelurahan." /><Button type="submit" tone="secondary" disabled={num === p.emergency_number}>Simpan nomor</Button></form>
      </div>
      <div className="mt-4 border-t border-line"><Switch label="Tanyakan kabar bila lama tidak aktif" hint="NEXA bertanya kepada Anda dulu. Keluarga baru dikabari bila Anda tidak menjawab dan sudah mengizinkannya. Ini bukan alat medis." checked={p.inactivity_enabled} onChange={(v) => save({ inactivity_enabled: v })} /></div>
      {p.inactivity_enabled && <div className="grid gap-5 mid:grid-cols-3"><Select label="Setelah" value={p.inactivity_hours} onChange={(e) => save({ inactivity_hours: +e.target.value })}>{[3, 4, 6, 8, 12].map((h) => <option key={h} value={h}>{h} jam</option>)}</Select><Input label="Mulai pukul" type="time" value={p.active_from.slice(0, 5)} onChange={(e) => e.target.value && save({ active_from: e.target.value })} /><Input label="Sampai pukul" type="time" value={p.active_until.slice(0, 5)} onChange={(e) => e.target.value && save({ active_until: e.target.value })} /></div>}
    </Panel>
  );
}

function Consent() {
  const q = useConsents(), qc = useQueryClient(), toast = useToast(), p = useMe().preferences, save = useSave();
  const set = async (scope: string, granted: boolean) => { try { qc.setQueryData(["consents"], await api("/consents", { method: "PUT", body: { scope, granted } })); void qc.invalidateQueries({ queryKey: ["ai"] }); } catch (e) { toast(message(e), "bad"); } };
  return <Panel title="Izin aplikasi">{q.isPending ? <Skeleton /> : q.error ? <Failed error={q.error} retry={() => q.refetch()} /> : <div className="divide-y divide-line">{q.data.system.map((s) => <Switch key={s.scope} label={s.label.replace(/\bsaya\b/g, "Anda")} checked={s.granted} onChange={(v) => set(s.scope, v)} />)}<Switch label="Simpan riwayat percakapan" hint="Dihapus otomatis setelah 30 hari." checked={p.save_conversations} onChange={(v) => save({ save_conversations: v })} /></div>}</Panel>;
}

function Devices() {
  const qc = useQueryClient(), toast = useToast(), [code, setCode] = useState<string | null>(null), [key, setKey] = useState<Device | null>(null), [name, setName] = useState("");
  const q = useQuery({ queryKey: ["devices"], queryFn: () => api<Device[]>("/devices") });
  const again = () => void qc.invalidateQueries({ queryKey: ["devices"] });
  const run = async (f: () => Promise<unknown>) => { try { await f(); again(); } catch (e) { toast(message(e), "bad"); } };
  return (
    <Panel title="Perangkat" action={<Button tone="secondary" onClick={() => run(async () => setCode((await api<{ code: string }>("/auth/link-code", { method: "POST" })).code))}>Masuk di perangkat lain</Button>}>
      {q.isPending ? <Skeleton rows={1} /> : q.error ? <Failed error={q.error} /> : q.data.length ? <ul className="divide-y divide-line">{q.data.map((d) => <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-semibold">{d.name}</p><p className="text-muted">{d.last_seen_at ? `Terakhir terhubung ${ago(d.last_seen_at)}` : "Belum pernah terhubung"}{d.battery != null && `, baterai ${d.battery}%`}</p></div><div className="flex items-center gap-2"><Badge tone={d.status === "terpantau" ? "ok" : "warn"}>{d.status === "terpantau" ? "Terpantau" : "Tidak terpantau"}</Badge><Button tone="dangerQuiet" onClick={() => confirm(`Lepas ${d.name}?`) && run(() => api(`/devices/${d.id}`, { method: "DELETE" }))}>Lepas</Button></div></li>)}</ul> : <p className="text-muted">Belum ada ponsel atau sensor yang terdaftar.</p>}
      <form className="mt-5 grid gap-3 border-t border-line pt-5 mid:grid-cols-[1fr_auto] mid:items-end" onSubmit={(e) => { e.preventDefault(); void run(async () => { setKey(await api<Device>("/devices", { body: { name, kind: "sensor" } })); setName(""); }); }}><Input label="Tambah sensor" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: sensor gerak kamar" hint="Untuk perangkat yang dapat mengirim data ke NEXA." /><Button type="submit" tone="secondary">Daftarkan</Button></form>
      <Dialog open={!!code} onClose={() => setCode(null)} title="Kode masuk"><p>Buka NEXA ACCESS di perangkat baru, pilih <b>Masuk dengan kode</b>, lalu ketik kode ini. Berlaku 15 menit. Jangan berikan ke orang yang tidak Anda kenal.</p><p className="my-6 text-center text-5xl font-extrabold tabular-nums tracking-widest">{code?.slice(0, 3)} {code?.slice(3)}</p></Dialog>
      <Dialog open={!!key} onClose={() => setKey(null)} title="Kunci sensor"><p>Salin sekarang. Kunci ini hanya ditampilkan sekali.</p><dl className="my-4 grid gap-3 rounded-lg bg-ground p-4 [overflow-wrap:anywhere]"><div><dt className="text-muted">ID perangkat</dt><dd>{key?.id}</dd></div><div><dt className="text-muted">Kunci</dt><dd>{key?.device_key}</dd></div></dl></Dialog>
    </Panel>
  );
}

function Profile() {
  const me = useMe(), qc = useQueryClient(), toast = useToast(), [v, set] = useState({ full_name: me.full_name, phone: me.phone ?? "", timezone: me.timezone });
  const save = useMutation({ mutationFn: () => api("/users/me", { method: "PATCH", body: { ...v, phone: v.phone.replace(/[^\d+]/g, "") } }), onSuccess: (d) => { qc.setQueryData(["me"], d); toast("Profil disimpan"); }, onError: (e) => toast(message(e), "bad") });
  const resend = useMutation({ mutationFn: () => api<{ dev_link: string | null }>("/auth/resend-verification", { method: "POST" }) });
  return (
    <Panel title="Profil">
      {me.email && !me.email_verified && <div className="mb-5"><Note tone="warn"><div className="flex flex-wrap items-center justify-between gap-3"><span>{resend.data ? resend.data.dev_link ? <>Mode pengembangan: <a className="underline" href={resend.data.dev_link}>buka tautan verifikasi</a></> : "Permintaan dikirim. Periksa email Anda." : "Email belum diverifikasi."}</span>{!resend.data && <Button tone="secondary" busy={resend.isPending} onClick={() => resend.mutate()}>Kirim tautan</Button>}</div></Note></div>}
      <form className="grid gap-5 mid:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Input label="Nama" required minLength={2} value={v.full_name} onChange={(e) => set({ ...v, full_name: e.target.value })} autoComplete="name" /><Input label="Nomor telepon" type="tel" value={v.phone} onChange={(e) => set({ ...v, phone: e.target.value })} autoComplete="tel" hint="Ditampilkan ke kontak saat Anda menekan SOS." />
        <Select label="Zona waktu" value={v.timezone} onChange={(e) => set({ ...v, timezone: e.target.value })}><option value="Asia/Jakarta">WIB</option><option value="Asia/Makassar">WITA</option><option value="Asia/Jayapura">WIT</option></Select><div className="self-end"><Button type="submit" busy={save.isPending}>Simpan profil</Button></div>
      </form>
    </Panel>
  );
}

type Sess = { id: string; user_agent: string; created_at: string; last_used_at: string; current: boolean };
const agent = (u: string) => { const b = /Edg/.test(u) ? "Edge" : /Chrome/.test(u) ? "Chrome" : /Firefox/.test(u) ? "Firefox" : /Safari/.test(u) ? "Safari" : "Aplikasi"; const o = /Android/.test(u) ? "Android" : /iPhone|iPad/.test(u) ? "iPhone" : /Windows/.test(u) ? "Windows" : /Mac/.test(u) ? "Mac" : /Linux/.test(u) ? "Linux" : ""; return o ? `${b} di ${o}` : b; };
function Security() {
  const me = useMe(), qc = useQueryClient(), toast = useToast(), [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null), [qr, setQr] = useState(""), [code, setCode] = useState("");
  const q = useQuery({ queryKey: ["auth-sessions"], queryFn: () => api<Sess[]>("/auth/sessions") });
  useEffect(() => { if (setup) void QR.toDataURL(setup.uri, { margin: 1, width: 220 }).then(setQr); }, [setup]);
  const enable = useMutation({ mutationFn: () => api("/auth/mfa/enable", { body: { code } }), onSuccess: () => { setSetup(null); void qc.invalidateQueries({ queryKey: ["me"] }); toast("Verifikasi dua langkah aktif"); } });
  return (
    <Panel title="Keamanan">
      {me.has_password && <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4"><div><p className="font-medium">Verifikasi dua langkah</p><p className="text-sm text-muted">Meminta kode dari aplikasi autentikator saat masuk.</p></div>{me.mfa_enabled ? <Badge tone="ok">Aktif</Badge> : <Button tone="secondary" onClick={async () => { try { setSetup(await api("/auth/mfa/setup", { method: "POST" })); } catch (e) { toast(message(e), "bad"); } }}>Aktifkan</Button>}</div>}
      <h3 className="mb-1 mt-5 font-semibold">Sedang masuk di</h3>
      <ul className="divide-y divide-line">{q.data?.map((s) => <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><span>{agent(s.user_agent)} <span className="text-muted">terakhir {stamp(s.last_used_at)}</span></span>{s.current ? <Badge tone="info">Perangkat ini</Badge> : <Button tone="dangerQuiet" onClick={async () => { await api(`/auth/sessions/${s.id}`, { method: "DELETE" }); void q.refetch(); }}>Keluarkan</Button>}</li>)}</ul>
      <Dialog open={!!setup} onClose={() => setSetup(null)} title="Verifikasi dua langkah"><form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); enable.mutate(); }}><p>Pindai dengan aplikasi autentikator, lalu ketik 6 angka yang muncul.</p>{qr && /* eslint-disable-next-line @next/next/no-img-element */ <img src={qr} alt="Kode QR untuk aplikasi autentikator" className="mx-auto" />}<p className="text-center text-sm [overflow-wrap:anywhere]">Atau ketik kunci: <b>{setup?.secret}</b></p><Input label="Kode 6 angka" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" required value={code} onChange={(e) => setCode(e.target.value)} error={enable.error ? message(enable.error) : undefined} /><Button type="submit" busy={enable.isPending}>Aktifkan</Button></form></Dialog>
    </Panel>
  );
}

function Data() {
  const me = useMe(), { signOut } = useSession(), router = useRouter(), toast = useToast(), [open, setOpen] = useState(false), [v, set] = useState({ confirm: "", password: "" });
  const get = async () => { try { const d = await api("/users/me/export"), u = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" })), a = document.createElement("a"); a.href = u; a.download = "data-nexa-access.json"; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); } catch (e) { toast(message(e), "bad"); } };
  const del = useMutation({ mutationFn: () => api("/users/me/delete", { body: { confirm: v.confirm, password: v.password || null } }), onSuccess: async () => { await signOut(); router.replace("/"); } });
  return (
    <Panel title="Data saya"><div className="flex flex-wrap gap-3"><Button tone="secondary" onClick={get}>Unduh data saya</Button><Button tone="dangerQuiet" onClick={() => setOpen(true)}>Hapus akun</Button></div>
      <Dialog open={open} onClose={() => setOpen(false)} title="Hapus akun?"><form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); del.mutate(); }}><p>Pengingat, kontak, percakapan, dan riwayat akan dihapus dan tidak dapat dikembalikan. SOS dari akun ini berhenti bekerja.</p>{me.has_password && <Input label="Kata sandi" type="password" autoComplete="current-password" required value={v.password} onChange={(e) => set({ ...v, password: e.target.value })} />}<Input label="Ketik HAPUS" required pattern="HAPUS" value={v.confirm} onChange={(e) => set({ ...v, confirm: e.target.value })} error={del.error ? message(del.error) : undefined} /><Button type="submit" tone="danger" busy={del.isPending}>Hapus akun</Button></form></Dialog>
    </Panel>
  );
}
