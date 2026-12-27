import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Speech from "expo-speech";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo } from "react-native";
import { flush, prepare, registerPush, sync, wipe } from "./alarms";
import { api, ApiError, refresh, setTokens } from "./api";

export type Prefs = { font_scale: number; high_contrast: boolean; reduced_motion: boolean; speech_rate: number; speech_volume: number; speak_answers: boolean; sos_method: "hold" | "double" | "single"; sos_countdown: number; emergency_number: string };
export type Me = { id: string; full_name: string; role: "user" | "family" | "caregiver" | "admin"; timezone: string; preferences: Prefs };
export type Notice = { id: string; kind: string; title: string; body: string; data: Record<string, string>; created_at: string; read_at: string | null; received_at: string | null };
type Tokens = { access_token: string; refresh_token: string };
type Store = { me: Me | null; ready: boolean; online: boolean; notices: Notice[]; scopes: Record<string, boolean>; signIn: (t: Tokens) => Promise<void>; signOut: () => Promise<void>; savePrefs: (p: Partial<Prefs>) => Promise<void>; allow: (scope: string, granted: boolean) => Promise<void>; say: (t: string, force?: boolean) => void; reload: () => Promise<void> };
const Ctx = createContext<Store>(null!);
export const useStore = () => useContext(Ctx);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null), [ready, setReady] = useState(false), [online, setOnline] = useState(true), [notices, setNotices] = useState<Notice[]>([]), [scopes, setScopes] = useState<Record<string, boolean>>({}), [reader, setReader] = useState(false);
  const seen = useRef(new Set<string>());

  const reload = useCallback(async () => {
    const m = await api<Me>("/users/me");
    setMe(m); await AsyncStorage.setItem("nexa-saya", JSON.stringify(m));
    if (m.role === "user") { const c = await api<{ system: { scope: string; granted: boolean }[] }>("/consents"); setScopes(Object.fromEntries(c.system.map((x) => [x.scope, x.granted]))); }
  }, []);
  const begin = useCallback(async () => {
    await reload();
    const m: Me = JSON.parse((await AsyncStorage.getItem("nexa-saya"))!);
    await prepare();
    if (m.role === "user") await sync().catch(() => {});
    const id = await registerPush("Ponsel", await AsyncStorage.getItem("nexa-perangkat"));
    if (id) await AsyncStorage.setItem("nexa-perangkat", id);
  }, [reload]);

  useEffect(() => { (async () => {
    try { if (await refresh()) await begin(); else await wipe(); }
    catch { const old = await AsyncStorage.getItem("nexa-saya"); if (old) setMe(JSON.parse(old)); setOnline(false); } // tanpa internet: pakai data tersimpan
    setReady(true);
  })(); }, [begin]);
  useEffect(() => { AccessibilityInfo.isScreenReaderEnabled().then(setReader); const s = AccessibilityInfo.addEventListener("screenReaderChanged", setReader); return () => s.remove(); }, []);

  const id = me?.id;
  useEffect(() => {
    if (!id) return;
    let stop = false;
    const tick = async () => {
      try {
        const n = await api<{ items: Notice[] }>("/notifications?limit=30", { timeout: 8000 });
        if (stop) return;
        setOnline(true); setNotices(n.items);
        void flush();
        for (const x of n.items) if (!x.received_at && !seen.current.has(x.id)) { seen.current.add(x.id); api(`/notifications/${x.id}/received`, { method: "POST" }).catch(() => seen.current.delete(x.id)); }
      } catch (e) { if (stop) return; if (e instanceof ApiError && e.status === 401) { await wipe(); setMe(null); } else if (e instanceof ApiError && !e.status) setOnline(false); }
    };
    void tick(); const t = setInterval(tick, 8000);
    return () => { stop = true; clearInterval(t); };
  }, [id]);

  const signIn = useCallback(async (t: Tokens) => { await setTokens(t); await begin(); }, [begin]);
  const signOut = useCallback(async () => { await api("/auth/logout", { method: "POST" }).catch(() => {}); await setTokens(null); await wipe(); setNotices([]); setScopes({}); setMe(null); }, []);
  const savePrefs = useCallback(async (p: Partial<Prefs>) => { setMe((m) => m && { ...m, preferences: { ...m.preferences, ...p } }); await api("/users/preferences", { method: "PATCH", body: p }); }, []);
  const allow = useCallback(async (scope: string, granted: boolean) => { await api("/consents", { method: "PUT", body: { scope, granted } }); setScopes((s) => ({ ...s, [scope]: granted })); }, []);
  const say = useCallback((t: string, force = false) => {
    const p = me?.preferences;
    if (!force && (!p?.speak_answers || reader)) return; // pembaca layar sudah membacakan lewat pengumuman langsung
    void Speech.stop(); Speech.speak(t.replace(/(\d{1,2})\.(\d{2})/g, "$1 $2"), { language: "id-ID", rate: p?.speech_rate ?? 0.9, volume: p?.speech_volume ?? 1 });
  }, [me?.preferences, reader]);
  const v = useMemo(() => ({ me, ready, online, notices, scopes, signIn, signOut, savePrefs, allow, say, reload }), [me, ready, online, notices, scopes, signIn, signOut, savePrefs, allow, say, reload]);
  return <Ctx value={v}>{children}</Ctx>;
}
