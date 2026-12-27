import { ExpoSpeechRecognitionModule as SR, useSpeechRecognitionEvent } from "expo-speech-recognition";
import * as Speech from "expo-speech";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { sync } from "../alarms";
import { api, message } from "../api";
import type { Go, Route } from "../nav";
import { useStore } from "../store";
import { Button, C, Input, Note, Row, Screen, Text, Title } from "../ui";
import { call } from "./Home";

type Action = { id: string; summary: string; status: string; result: string | null };
type Client = { type: "navigate"; to: Route } | { type: "call"; name: string; phone: string } | { type: "refresh_preferences" };
type Turn = { id: number; me: boolean; text: string; actions?: Action[]; calls?: Client[] };
const PRIVACY = "Mikrofon hanya menyala saat Anda menekan tombol bicara. Ucapan diubah menjadi teks oleh layanan suara ponsel Anda, misalnya milik Google atau Apple. NEXA tidak menyimpan rekamannya.";

export function Assistant({ go, listen }: { go: Go; listen?: boolean }) {
  const { say, scopes, allow, reload } = useStore(), [turns, setTurns] = useState<Turn[]>([]), [text, setText] = useState(""), [busy, setBusy] = useState(false), [on, setOn] = useState(false), [level, setLevel] = useState(0), [heard, setHeard] = useState(""), [ask, setAsk] = useState(false), [error, setError] = useState<string | null>(null), [ai, setAi] = useState<{ llm: boolean; consent: boolean } | null>(null);
  const n = useRef(0), session = useRef<string | null>(null), final = useRef("");
  const loadAi = () => api<{ llm: boolean; consent: boolean }>("/assistant/status").then(setAi, () => {});
  useEffect(() => { void loadAi(); return () => { void Speech.stop(); SR.abort(); }; }, []);
  const client = (list: (Client | null)[]) => list.forEach((c) => { if (c?.type === "navigate") go(c.to); if (c?.type === "refresh_preferences") void reload(); });
  const send = async (t: string) => {
    setTurns((l) => [...l, { id: ++n.current, me: true, text: t }]); setText(""); setHeard(""); setBusy(true);
    try { const r = await api<{ session_id: string; answer: string; actions: Action[]; client_actions: Client[] }>("/assistant/message", { body: { text: t, session_id: session.current }, timeout: 90000 }); session.current = r.session_id; setTurns((l) => [...l, { id: ++n.current, me: false, text: r.answer, actions: r.actions, calls: r.client_actions.filter((c) => c.type === "call") }]); say(r.answer); client(r.client_actions); }
    catch (e) { setTurns((l) => [...l, { id: ++n.current, me: false, text: message(e) }]); }
    setBusy(false);
  };
  const decide = async (a: Action, ok: boolean) => {
    try { const r = await api<Action & { client_action: Client | null }>(`/agents/actions/${a.id}/${ok ? "approve" : "reject"}`, { method: "POST" }); setTurns((l) => l.map((t) => ({ ...t, actions: t.actions?.map((x) => (x.id === a.id ? r : x)), calls: t.actions?.some((x) => x.id === a.id) && r.client_action?.type === "call" ? [r.client_action] : t.calls }))); say(r.result ?? ""); client([r.client_action]); void sync().catch(() => {}); }
    catch (e) { setError(message(e)); }
  };
  useSpeechRecognitionEvent("start", () => setOn(true));
  useSpeechRecognitionEvent("result", (e) => { setHeard(e.results[0]?.transcript ?? ""); if (e.isFinal) final.current = e.results[0]?.transcript ?? ""; });
  useSpeechRecognitionEvent("volumechange", (e) => setLevel(Math.max(0, Math.min(1, (e.value + 2) / 12))));
  useSpeechRecognitionEvent("error", (e) => { if (e.error !== "aborted") setError(e.error === "no-speech" ? "Saya tidak mendengar suara. Coba lagi." : e.error === "not-allowed" ? "Mikrofon belum diizinkan di pengaturan ponsel." : "Suara belum bisa dikenali. Silakan ketik."); });
  useSpeechRecognitionEvent("end", () => { setOn(false); setLevel(0); const t = final.current.trim(); final.current = ""; if (t) void send(t); });
  const talk = useCallback(async (allowed = scopes.microphone) => {
    if (on) return SR.stop();
    if (!allowed) return setAsk(true);
    setError(null); void Speech.stop();
    if (!(await SR.requestPermissionsAsync()).granted) return setError("Mikrofon belum diizinkan di pengaturan ponsel.");
    SR.start({ lang: "id-ID", interimResults: true, volumeChangeEventOptions: { enabled: true, intervalMillis: 100 } });
  }, [on, scopes.microphone]);
  const first = useRef(listen);
  useEffect(() => { if (first.current) { first.current = false; void talk(); } }, [talk]);
  return (
    <Screen>
      <Title>Asisten</Title>
      {ai && !(ai.llm && ai.consent) && <Note tone="warn">{ai.llm ? "Mode perintah. Izinkan layanan AI luar di Pengaturan untuk percakapan bebas." : "Mode perintah: layanan AI percakapan belum diaktifkan. NEXA hanya mengenali perintah tertentu."}</Note>}
      {ask && <View style={{ backgroundColor: C.soft, borderRadius: 14, padding: 18, gap: 12 }}><Text size={20} bold>Boleh memakai mikrofon?</Text><Text>{PRIVACY}</Text><Row><Button flex label="Izinkan" onPress={async () => { try { await allow("microphone", true); setAsk(false); await talk(true); } catch (e) { setError(message(e)); } }} /><Button flex tone="plain" label="Jangan dulu" onPress={() => setAsk(false)} /></Row></View>}
      {!turns.length && <Text tone="muted">Contoh: “Apa jadwal saya hari ini?” atau “Ingatkan saya minum obat jam 8 pagi”.</Text>}
      {turns.map((t) => <View key={t.id} accessibilityLiveRegion={t.me ? "none" : "polite"} style={t.me ? { alignSelf: "flex-end", maxWidth: "88%", backgroundColor: C.soft, borderRadius: 16, padding: 14 } : { gap: 10 }}><Text size={19}>{t.text}</Text>
        {t.actions?.filter((a) => a.status === "proposed" || (a.result && a.result !== t.text)).map((a) => <View key={a.id} style={{ borderWidth: 2, borderColor: C.blue, borderRadius: 12, padding: 14, gap: 12, backgroundColor: "#fff" }}><Text bold>{a.status === "proposed" ? a.summary : a.result}</Text>{a.status === "proposed" && <Row><Button flex label="Setuju" onPress={() => decide(a, true)} /><Button flex tone="plain" label="Batal" onPress={() => decide(a, false)} /></Row>}</View>)}
        {t.calls?.map((c) => c.type === "call" && <Button key={c.phone} tone="plain" label={`Telepon ${c.name}`} onPress={() => call(c.phone)} />)}
        {!t.me && <Button tone="quiet" label="Bacakan" onPress={() => say(t.text, true)} />}</View>)}
      {busy && <Text tone="muted" accessibilityLiveRegion="polite">NEXA sedang memeriksa…</Text>}
      {error && <Note tone="bad">{error}</Note>}
      {on && <View accessible accessibilityLabel="Mikrofon aktif" style={{ flexDirection: "row", height: 56, gap: 7, alignItems: "center", justifyContent: "center" }}>{[0.5, 0.8, 1, 0.7, 0.9, 0.6].map((b, i) => <View key={i} style={{ width: 9, borderRadius: 5, backgroundColor: C.teal, height: 8 + 48 * b * level }} />)}</View>}
      {on && <Text style={{ textAlign: "center" }}>{heard || "Mendengarkan…"}</Text>}
      <Button big label={on ? "Selesai bicara" : "Bicara dengan NEXA"} busy={busy} onPress={() => talk()} />
      <Input label="Atau ketik" value={text} onChangeText={setText} maxLength={1000} returnKeyType="send" onSubmitEditing={() => text.trim() && !busy && send(text.trim())} /><Button tone="plain" label="Kirim" disabled={!text.trim() || busy} onPress={() => send(text.trim())} />
    </Screen>
  );
}
