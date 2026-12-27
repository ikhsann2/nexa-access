import * as Crypto from "expo-crypto";
import * as Location from "expo-location";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, Vibration, View } from "react-native";
import { api, ApiError, message } from "../api";
import { useStore } from "../store";
import { Button, C, Card, Note, Screen, Text, Title } from "../ui";
import { call, useContacts } from "./Home";

export type Event = { id: string; status: "countdown" | "sending" | "delivered" | "unconfirmed" | "failed" | "acknowledged" | "closed" | "cancelled"; is_drill: boolean; send_at: string; server_time: string; responder: string | null; escalation_done: boolean; contacts: { name: string; status: "queued" | "accepted" | "delivered" | "failed" }[]; user_name?: string; user_phone?: string | null; location?: { lat: number; lng: number } | null };
const LIVE = ["countdown", "sending", "delivered", "unconfirmed", "failed", "acknowledged"];
const PERSON = { queued: "Sedang mengirim", accepted: "Belum pasti sampai", delivered: "Sampai", failed: "Gagal" };
type Pending = { idempotency_key: string; drill: boolean; location?: object };

export function Sos() {
  const { me, scopes, allow, say } = useStore(), contacts = useContacts(), p = me!.preferences;
  const [e, setE] = useState<Event | null>(null), [pending, setPending] = useState<Pending | null>(null), [problem, setProblem] = useState<string | null>(null), [now, setNow] = useState(Date.now()), offset = useRef(0);
  const live = !!e && LIVE.includes(e.status);
  const take = (x: Event) => { offset.current = Date.parse(x.server_time) - Date.now(); setE(x); setProblem(null); };
  useEffect(() => { api<{ items: Event[] }>("/emergency/events?limit=5", { timeout: 6000 }).then((r) => { const x = r.items.find((i) => LIVE.includes(i.status)); if (x) take(x); }, () => {}); }, []);
  const attempt = useCallback(async (b: Pending) => {
    try { take(await api<Event>("/emergency/trigger", { body: b, timeout: 7000 })); setPending(null); }
    catch (x) { const final = x instanceof ApiError && x.status >= 400 && x.status < 500 && x.status !== 401 && x.status !== 429; setProblem(final ? message(x) : "SOS belum terkirim. Kami terus mencoba. Telepon sekarang."); if (final) setPending(null); }
  }, []);
  const start = async (drill: boolean) => {
    Vibration.vibrate(200);
    let location: object | undefined;
    if (scopes.location) try { const l = await Promise.race([Location.getLastKnownPositionAsync({ maxAge: 600000 }).then((x) => x ?? Location.getCurrentPositionAsync({})), new Promise<null>((r) => setTimeout(() => r(null), 2500))]); if (l) location = { lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy, at: new Date(l.timestamp).toISOString() }; } catch { /* SOS tetap dikirim tanpa lokasi */ }
    const b = { idempotency_key: Crypto.randomUUID(), drill, ...(location ? { location } : {}) };
    setPending(b); await attempt(b);
  };
  useEffect(() => { if (!pending || !problem) return; const t = setInterval(() => attempt(pending), 5000); return () => clearInterval(t); }, [pending, problem, attempt]);
  const id = e?.id;
  useEffect(() => { if (!id || !live) return; const a = setInterval(() => setNow(Date.now()), 250), b = setInterval(() => api<Event>(`/emergency/events/${id}`, { timeout: 6000 }).then(take, () => setProblem("Koneksi terputus. Status mungkin tidak terbaru. Telepon bila perlu.")), 1500); return () => { clearInterval(a); clearInterval(b); }; }, [id, live]);
  const text = e && { countdown: "", sending: "Sedang mengirim…", delivered: "Pesan sudah sampai", unconfirmed: "Pesan dikirim, belum pasti sampai", failed: "Pesan gagal terkirim. Silakan telepon.", acknowledged: `${e.responder} menangani`, closed: "SOS sudah selesai.", cancelled: "SOS dibatalkan." }[e.status];
  useEffect(() => { if (text) { AccessibilityInfo.announceForAccessibility(text); say(text); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [text]);
  const act = (v: string) => api<Event>(`/emergency/events/${id}/${v}`, { method: "POST", timeout: 8000 }).then(take, (x) => setProblem(v === "cancel" ? "Pembatalan belum sampai ke server. Tekan Batalkan lagi." : message(x)));
  const left = e ? Math.max(0, Math.ceil((Date.parse(e.send_at) - now - offset.current) / 1000)) : 0;
  return (
    <Screen>
      <Title>{live ? (e!.is_drill ? "Latihan SOS" : "SOS aktif") : "Bantuan darurat"}</Title>
      {live && e!.is_drill && <Note>Ini latihan. Pesan ke keluarga juga diberi tanda latihan.</Note>}
      {problem && <Note tone="bad">{problem}</Note>}
      {pending && !live && <Button tone="plain" label="Hentikan percobaan" onPress={() => { setPending(null); setProblem(null); }} />}
      {live && e!.status === "countdown" ? <View style={{ backgroundColor: C.softDanger, borderRadius: 18, padding: 20, gap: 14 }}><Text size={20} bold tone={C.dangerDark} style={{ textAlign: "center" }}>Pesan dikirim dalam</Text><Text size={72} bold tone={C.dangerDark} accessibilityRole="timer" accessibilityLabel={`${left} detik`} style={{ textAlign: "center" }}>{left}</Text><Button big tone="plain" label="Batalkan" onPress={() => act("cancel")} /><Button big tone="danger" label="Kirim sekarang" onPress={() => act("send-now")} /></View>
        : live ? <Card><Text size={26} bold>{text}</Text>{e!.escalation_done && <Note tone="bad">Belum ada yang menanggapi. Telepon sekarang.</Note>}{e!.contacts.map((c) => <Text key={c.name} size={19}><Text bold size={19}>{c.name}</Text>: {PERSON[c.status]}</Text>)}<Button big label="Saya sudah aman" onPress={() => act("close")} /><Button tone="plain" label="Batalkan SOS" onPress={() => act("cancel")} /></Card>
        : !pending && <>{text && <Note tone="ok">{text}</Note>}<SosButton method={p.sos_method} fire={() => start(false)} /></>}
      <Card title="Telepon langsung"><Button big tone="danger" label={`Layanan darurat ${p.emergency_number}`} onPress={() => call(p.emergency_number)} />{contacts.map((c) => <Button key={c.id} tone="plain" label={`Telepon ${c.name}`} onPress={() => call(c.phone)} />)}<Text size={15} tone="muted">Nomor 112 belum berlaku di semua daerah. Atur nomor yang benar di Pengaturan.</Text></Card>
      {!live && !scopes.location && <Card><Text>Lokasi belum ikut dikirim saat SOS.</Text><Button tone="plain" label="Izinkan lokasi" onPress={async () => { if ((await Location.requestForegroundPermissionsAsync()).granted) await allow("location", true).catch(() => {}); }} /></Card>}
      {!live && !!contacts.length && <Card title="Coba dengan latihan"><Text tone="muted">Pastikan keluarga benar-benar menerima pesan Anda.</Text><Button tone="plain" label="Mulai latihan" onPress={() => start(true)} /></Card>}
    </Screen>
  );
}

function SosButton({ method, fire }: { method: "hold" | "double" | "single"; fire: () => void }) {
  const fill = useRef(new Animated.Value(0)).current, last = useRef(0), [again, setAgain] = useState(false), [reader, setReader] = useState(false);
  useEffect(() => { AccessibilityInfo.isScreenReaderEnabled().then(setReader); }, []);
  const hold = method === "hold" && !reader; // pembaca layar tidak bisa menekan-tahan, dan hitung mundur tetap melindungi
  const move = (to: number, ms: number) => Animated.timing(fill, { toValue: to, duration: ms, easing: Easing.linear, useNativeDriver: true }).start();
  const press = () => { if (hold) return; if (method !== "double" || reader || Date.now() - last.current < 1200) { last.current = 0; setAgain(false); fire(); } else { last.current = Date.now(); setAgain(true); setTimeout(() => setAgain(false), 1200); } };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="SOS, minta bantuan" accessibilityHint="Ada waktu untuk membatalkan" delayLongPress={1500} onLongPress={hold ? fire : undefined} onPressIn={() => hold && move(1, 1500)} onPressOut={() => move(0, 150)} onPress={press}
      style={{ width: 290, height: 290, borderRadius: 145, backgroundColor: C.danger, alignSelf: "center", alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 8, borderColor: "#f7c9c5" }}>
      <Animated.View style={{ position: "absolute", width: 290, height: 290, borderRadius: 145, backgroundColor: C.dangerDark, transform: [{ scale: fill }] }} />
      <Text size={56} bold tone="#fff">SOS</Text><Text bold tone="#fff">{again ? "Tekan sekali lagi" : hold ? "Tekan dan tahan" : method === "double" && !reader ? "Tekan dua kali" : "Tekan sekali"}</Text>
    </Pressable>
  );
}
