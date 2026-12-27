import { useCallback, useEffect, useState } from "react";
import { Alert, Linking, Platform, View } from "react-native";
import { sync } from "../alarms";
import { api, message } from "../api";
import type { Reminder } from "../schedule";
import { type Notice, type Prefs, useStore } from "../store";
import { Button, C, Card, clock, Input, Note, Row, Screen, Text, Title, Toggle } from "../ui";
import { call, type Contact, ItemRow, useToday } from "./Home";
import type { Event } from "./Sos";

const sure = (text: string, yes: () => void) => (Platform.OS === "web" ? yes() : Alert.alert(text, undefined, [{ text: "Tidak", style: "cancel" }, { text: "Ya", style: "destructive", onPress: yes }]));
const KINDS = [["activity", "Kegiatan"], ["medication", "Obat"], ["water", "Minum air"], ["appointment", "Kontrol"]] as const;

export function Activity() {
  const { items, load, act } = useToday(), [list, setList] = useState<(Reminder & { proposed_by?: string | null })[] | null>(null), [form, setForm] = useState(false), [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => { try { setList(await sync()); await load(); } catch (e) { setError(message(e)); } }, [load]);
  useEffect(() => { void refresh(); }, [refresh]);
  const run = async (f: () => Promise<unknown>) => { setError(null); try { await f(); await refresh(); } catch (e) { setError(message(e)); } };
  const drafts = list?.filter((r) => r.status === "draft") ?? [];
  return (
    <Screen>
      <Title>Aktivitas</Title>{error && <Note tone="bad">{error}</Note>}
      {form ? <NewReminder done={(ok) => { setForm(false); if (ok) void refresh(); }} /> : <Button label="Pengingat baru" onPress={() => setForm(true)} />}
      {drafts.map((r) => <Card key={r.id} title={`Usulan dari ${r.proposed_by}`}><Text size={19} bold>{r.title}, {r.at_time.slice(0, 5).replace(":", ".")}</Text>{r.instructions && <Text>{r.instructions}</Text>}<Row><Button flex label="Setuju" onPress={() => run(() => api(`/reminders/${r.id}`, { method: "PATCH", body: { status: "active" } }))} /><Button flex tone="plain" label="Tolak" onPress={() => run(() => api(`/reminders/${r.id}`, { method: "DELETE" }))} /></Row></Card>)}
      <Card title="Hari ini">{items?.length ? items.map((i) => <ItemRow key={i.reminder_id + i.due_at} i={i} act={act} />) : <Text tone="muted">{items ? "Tidak ada pengingat hari ini." : "Memuat…"}</Text>}</Card>
      <Card title="Semua pengingat">{list?.filter((r) => r.status !== "draft").map((r) => <View key={r.id} style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10 }}><Text bold size={19}>{r.title}</Text><Text tone="muted">{r.at_time.slice(0, 5).replace(":", ".")}, {r.recurrence === "daily" ? "setiap hari" : r.recurrence === "weekly" ? "mingguan" : r.start_date.split("-").reverse().join("-")}</Text><Button tone="stop" label="Hapus" hint={r.title} onPress={() => sure(`Hapus “${r.title}”?`, () => run(() => api(`/reminders/${r.id}`, { method: "DELETE" })))} /></View>)}{list && !list.length && <Text tone="muted">Belum ada pengingat.</Text>}</Card>
    </Screen>
  );
}
function NewReminder({ done }: { done: (ok: boolean) => void }) {
  const [title, setTitle] = useState(""), [note, setNote] = useState(""), [kind, setKind] = useState<string>("activity"), [h, setH] = useState(8), [m, setM] = useState(0), [daily, setDaily] = useState(true), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const two = (x: number) => String(x).padStart(2, "0");
  const save = async () => { setBusy(true); const now = new Date(), start = new Date(now.getTime() + (!daily && h * 60 + m <= now.getHours() * 60 + now.getMinutes() ? 86400000 : 0)); try { await api("/reminders", { body: { title, kind, instructions: note || null, at_time: `${two(h)}:${two(m)}`, recurrence: daily ? "daily" : "once", start_date: `${start.getFullYear()}-${two(start.getMonth() + 1)}-${two(start.getDate())}` } }); done(true); } catch (e) { setError(message(e)); } setBusy(false); };
  const step = (label: string, v: string, a: () => void, b: () => void) => <View style={{ flex: 1, alignItems: "center", gap: 6 }}><Text>{label}</Text><Button tone="plain" label="+" hint={`Tambah ${label}`} onPress={a} /><Text size={34} bold accessibilityLiveRegion="polite" accessibilityLabel={`${label} ${v}`}>{v}</Text><Button tone="plain" label="−" hint={`Kurangi ${label}`} onPress={b} /></View>;
  return <Card title="Pengingat baru"><Input label="Apa yang perlu diingat?" value={title} onChangeText={setTitle} maxLength={120} /><Row>{KINDS.map(([k, l]) => <Button key={k} tone={kind === k ? "navy" : "plain"} label={l} onPress={() => setKind(k)} />)}</Row><Input label="Catatan (boleh kosong)" value={note} onChangeText={setNote} maxLength={500} multiline />{kind === "medication" && <Text tone="muted">Salin dari resep. NEXA tidak memeriksa atau mengubah dosis.</Text>}<View style={{ flexDirection: "row", gap: 14 }}>{step("Jam", two(h), () => setH((h + 1) % 24), () => setH((h + 23) % 24))}{step("Menit", two(m), () => setM((m + 5) % 60), () => setM((m + 55) % 60))}</View><Toggle label="Setiap hari" on={daily} set={setDaily} />{error && <Note tone="bad">{error}</Note>}<Button big label="Simpan" busy={busy} disabled={!title.trim()} onPress={save} /><Button tone="quiet" label="Batal" onPress={() => done(false)} /></Card>;
}

type Member = { id: string; name: string; phone: string | null; scopes: Record<string, boolean>; is_contact: boolean };
export function Family() {
  const [members, setMembers] = useState<Member[] | null>(null), [contacts, setContacts] = useState<Contact[]>([]), [labels, setLabels] = useState<Record<string, string>>({}), [form, setForm] = useState<{ name: string; phone: string; linked_user_id: string | null } | null>(null), [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => { try { const [m, c, l] = await Promise.all([api<Member[]>("/family/members"), api<Contact[]>("/emergency/contacts"), api<Record<string, string>>("/family/scopes")]); setMembers(m); setContacts(c); setLabels(l); } catch (e) { setError(message(e)); } }, []);
  useEffect(() => { void load(); }, [load]);
  const run = async (f: () => Promise<unknown>) => { setError(null); try { await f(); await load(); return true; } catch (e) { setError(message(e)); return false; } };
  return (
    <Screen>
      <Title>Keluarga</Title><Text tone="muted">Semua izin mati sampai Anda menyalakannya.</Text>{error && <Note tone="bad">{error}</Note>}
      <Card title="Kontak darurat">{contacts.map((c) => <View key={c.id} style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10, gap: 8 }}><Text size={19} bold>{c.name}</Text><Text tone="muted">{c.phone}. {c.verified ? "Sudah pernah menanggapi." : "Belum diuji."}</Text><Row><Button flex tone="plain" label="Telepon" hint={c.name} onPress={() => call(c.phone)} /><Button tone="stop" label="Hapus" hint={c.name} onPress={() => sure(`Hapus kontak ${c.name}?`, () => void run(() => api(`/emergency/contacts/${c.id}`, { method: "DELETE" })))} /></Row></View>)}
        {form ? <View style={{ gap: 12 }}><Input label="Nama" value={form.name} onChangeText={(name) => setForm({ ...form, name })} /><Input label="Nomor telepon" keyboardType="phone-pad" value={form.phone} onChangeText={(phone) => setForm({ ...form, phone })} /><Button label="Simpan kontak" disabled={!form.name || form.phone.length < 8} onPress={async () => { if (await run(() => api("/emergency/contacts", { body: { ...form, phone: form.phone.replace(/[^\d+]/g, "") } }))) setForm(null); }} /><Button tone="quiet" label="Batal" onPress={() => setForm(null)} /></View> : <Button tone="plain" label="Tambah kontak" onPress={() => setForm({ name: "", phone: "", linked_user_id: null })} />}</Card>
      {members?.map((m) => <Card key={m.id} title={m.name}>{!m.is_contact && <Button tone="plain" label="Jadikan kontak SOS" onPress={() => setForm({ name: m.name, phone: m.phone ?? "", linked_user_id: m.id })} />}{Object.entries(labels).map(([k, l]) => <Toggle key={k} label={l.replace(/\bsaya\b/g, "Anda")} on={m.scopes[k]} set={(v) => run(() => api(`/family/members/${m.id}/permissions`, { method: "PATCH", body: { scopes: { [k]: v } } }))} />)}</Card>)}
      {members && !members.length && <Note>Belum ada keluarga yang terhubung.</Note>}
    </Screen>
  );
}

export function Settings() {
  const { me, savePrefs, signOut, scopes, allow, say } = useStore(), p = me!.preferences, [error, setError] = useState<string | null>(null), [num, setNum] = useState(p.emergency_number);
  const save = (x: Partial<Prefs>) => savePrefs(x).catch((e) => setError(message(e)));
  const pick = <K extends keyof Prefs>(k: K, list: [Prefs[K], string][]) => <Row>{list.map(([v, l]) => <Button key={l} tone={p[k] === v ? "navy" : "plain"} label={p[k] === v ? `${l} ✓` : l} onPress={() => save({ [k]: v } as Partial<Prefs>)} />)}</Row>;
  return (
    <Screen>
      <Title>Pengaturan</Title>{error && <Note tone="bad">{error}</Note>}
      <Card title="Ukuran huruf"><Row><Button flex tone="plain" label="Kecilkan" disabled={p.font_scale <= 1} onPress={() => save({ font_scale: Math.max(1, +(p.font_scale - 0.1).toFixed(1)) })} /><Button flex tone="plain" label="Besarkan" disabled={p.font_scale >= 2} onPress={() => save({ font_scale: Math.min(2, +(p.font_scale + 0.1).toFixed(1)) })} /></Row><Text>Sekarang {Math.round(p.font_scale * 100)}%</Text><Toggle label="Kontras tinggi" on={p.high_contrast} set={(v) => save({ high_contrast: v })} /></Card>
      {me!.role === "user" && <><Card title="Suara"><Toggle label="Bacakan jawaban NEXA" on={p.speak_answers} set={(v) => save({ speak_answers: v })} />{pick("speech_rate", [[0.6, "Lambat"], [0.9, "Sedang"], [1.2, "Cepat"]])}<Button tone="plain" label="Dengarkan contoh" onPress={() => say("Halo, begini suara saya.", true)} /></Card>
        <Card title="Cara menekan SOS">{pick("sos_method", [["hold", "Tahan"], ["double", "Dua kali"], ["single", "Sekali"]])}<Text bold>Waktu untuk membatalkan</Text>{pick("sos_countdown", [[5, "5 detik"], [10, "10 detik"], [15, "15 detik"]])}<Input label="Nomor layanan darurat" keyboardType="phone-pad" value={num} onChangeText={setNum} /><Button tone="plain" label="Simpan nomor" disabled={num === p.emergency_number || !/^\+?\d{3,15}$/.test(num)} onPress={() => save({ emergency_number: num })} /></Card>
        <Card title="Izin">{[["microphone", "Mikrofon saat menekan tombol bicara"], ["camera", "Kamera untuk membaca tulisan"], ["location", "Lokasi saat SOS"], ["ai_processing", "Mengirim ucapan atau foto ke layanan AI luar"]].map(([k, l]) => <Toggle key={k} label={l} on={!!scopes[k]} set={(v) => void allow(k, v).catch((e) => setError(message(e)))} />)}</Card></>}
      <Text size={14} tone="muted">Alarm bisa terlambat bila penghemat baterai ponsel membatasi NEXA ACCESS. Izinkan aplikasi berjalan di latar belakang.</Text>{Platform.OS !== "web" && <Button tone="plain" label="Buka pengaturan ponsel" onPress={() => Linking.openSettings()} />}
      <Button tone="stop" label="Keluar" onPress={() => sure("Keluar? Alarm di ponsel ini akan dihapus.", () => void signOut())} />
    </Screen>
  );
}

type Person = { id: string; name: string; phone: string | null; timezone: string; activity_shared: boolean; last_active_at: string | null; agenda: { reminder_id: string; title: string; due_at: string; status: string | null }[] | null };
const STATUS: Record<string, string> = { done: "sudah", pending: "menunggu", snoozed: "ditunda", skipped: "dilewati", unconfirmed: "belum dikonfirmasi" };
export function Watch() {
  const [people, setPeople] = useState<Person[] | null>(null), [name, setName] = useState(""), [code, setCode] = useState<string | null>(null), [note, setNote] = useState<["ok" | "bad", string] | null>(null);
  const load = useCallback(() => api<{ people: Person[] }>("/family/overview").then((r) => setPeople(r.people), (e) => setNote(["bad", message(e)])), []);
  useEffect(() => { void load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);
  return (
    <Screen>
      <Title>Keluarga saya</Title>{note && <Note tone={note[0]}>{note[1]}</Note>}
      {people?.map((p) => <Card key={p.id} title={p.name}><Text tone="muted">{!p.activity_shared ? "Waktu aktif tidak dibagikan" : p.last_active_at ? `Terakhir aktif pukul ${clock(p.last_active_at)}` : "Belum pernah aktif"}</Text>{p.agenda === null ? <Text tone="muted">Pengingat tidak dibagikan kepada Anda.</Text> : p.agenda.length ? p.agenda.map((i) => <Text key={i.reminder_id + i.due_at}><Text bold>{clock(i.due_at, p.timezone)}</Text> {i.title}{i.status && `, ${STATUS[i.status]}`}</Text>) : <Text tone="muted">Tidak ada pengingat hari ini.</Text>}<Row><Button flex tone="plain" label="Tanya kabar" onPress={() => api("/family/check-in", { body: { user_id: p.id } }).then(() => setNote(["ok", `Pertanyaan dikirim ke ${p.name}.`]), (e) => setNote(["bad", message(e)]))} />{p.phone && <Button flex label="Telepon" onPress={() => call(p.phone!)} />}</Row></Card>)}
      <Card title="Siapkan ponsel orang tua">{code ? <><Text>Di ponsel orang tua, ketik kode ini dalam 15 menit.</Text><Text size={40} bold style={{ textAlign: "center", letterSpacing: 4 }}>{code}</Text></> : <><Input label="Nama panggilan" value={name} onChangeText={setName} /><Button label="Buat kode" disabled={name.trim().length < 2} onPress={() => api<{ code: string }>("/family/pairing", { body: { name } }).then((r) => setCode(r.code), (e) => setNote(["bad", message(e)]))} /></>}</Card>
    </Screen>
  );
}

export function Notices() {
  const { notices } = useStore(), [sent, setSent] = useState<string[]>([]);
  return <Screen><Title>Notifikasi</Title>{notices.map((n) => <Card key={n.id}><Text bold size={18}>{n.title}</Text><Text>{n.body}</Text><Text size={14} tone="muted">{clock(n.created_at)}</Text>{n.kind === "checkin" && !sent.includes(n.id) && <Button label="Saya baik" onPress={() => api("/family/check-in/reply", { body: { user_id: n.data.from } }).then(() => setSent([...sent, n.id]), () => {})} />}</Card>)}{!notices.length && <Text tone="muted">Belum ada notifikasi.</Text>}</Screen>;
}

/** Layar SOS di ponsel keluarga. */
export function Incoming({ n, close }: { n: Notice; close: () => void }) {
  const [e, setE] = useState<Event | null>(null), [error, setError] = useState<string | null>(null), id = n.data.event_id;
  useEffect(() => { const f = () => api<Event>(`/emergency/events/${id}`).then(setE, (x) => setError(message(x))); void f(); const t = setInterval(f, 4000); return () => clearInterval(t); }, [id]);
  const over = e && ["closed", "cancelled"].includes(e.status), act = (v: string) => api<Event>(`/emergency/events/${id}/${v}`, { method: "POST" }).then(setE, (x) => setError(message(x)));
  return (
    <Screen><View style={{ height: 8, backgroundColor: C.danger, borderRadius: 4 }} /><Title>{n.title}</Title>{e?.is_drill && <Note>Ini latihan, bukan keadaan nyata.</Note>}{error && <Note tone="bad">{error}</Note>}
      <Text size={21}>{!e ? "Memuat rincian…" : over ? "SOS sudah selesai atau dibatalkan." : e.status === "acknowledged" ? `${e.responder} sedang menangani.` : `${e.user_name} meminta bantuan. Telepon dulu, lalu beri tahu yang lain bahwa Anda menanganinya.`}</Text>
      {e?.location ? <Button tone="plain" label="Lihat lokasi terakhir" onPress={() => Linking.openURL(`https://www.google.com/maps?q=${e.location!.lat},${e.location!.lng}`)} /> : e && <Text tone="muted">Lokasi tidak tersedia atau tidak dibagikan.</Text>}
      {!over && e?.user_phone && <Button big tone="danger" label={`Telepon ${e.user_name}`} onPress={() => call(e.user_phone!)} />}{e && !over && e.status !== "acknowledged" && <Button big label="Saya tangani" onPress={() => act("acknowledge")} />}{e?.status === "acknowledged" && <Button big label="Sudah aman, tutup SOS" onPress={() => act("close")} />}{(over || e?.status === "acknowledged" || error) && <Button tone="plain" label="Sembunyikan layar ini" onPress={close} />}</Screen>
  );
}
export function SafetyAsk({ n, close, help }: { n: Notice; close: () => void; help: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const answer = (a: "ok" | "help") => api(`/safety/events/${n.data.safety_id}/respond`, { body: { answer: a } }).then(() => { close(); if (a === "help") help(); }, (e) => { setError(message(e)); if (a === "help") { close(); help(); } });
  return <Screen><Title>{n.title}</Title><Text size={20}>{n.body}</Text>{error && <><Note tone="bad">{error}</Note><Button tone="quiet" label="Tutup" onPress={close} /></>}<Button big label="Saya baik" onPress={() => answer("ok")} /><Button big tone="danger" label="Saya butuh bantuan" onPress={() => answer("help")} /></Screen>;
}
