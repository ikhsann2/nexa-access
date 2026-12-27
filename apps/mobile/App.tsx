import * as Notifications from "expo-notifications";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { BackHandler, Platform, Pressable, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { confirm } from "./src/alarms";
import type { Go, Route } from "./src/nav";
import { Assistant } from "./src/screens/Assistant";
import { Camera } from "./src/screens/Camera";
import { Home } from "./src/screens/Home";
import { Login } from "./src/screens/Login";
import { Activity, Family, Incoming, Notices, SafetyAsk, Settings, Watch } from "./src/screens/More";
import { Sos } from "./src/screens/Sos";
import { StoreProvider, useStore } from "./src/store";
import { Button, C, Text } from "./src/ui";

const USER: [Route, string][] = [["beranda", "Beranda"], ["asisten", "Asisten"], ["aktivitas", "Aktivitas"], ["keluarga", "Keluarga"], ["pengaturan", "Pengaturan"]];
const FAMILY: [Route, string][] = [["pantau", "Keluarga"], ["notifikasi", "Notifikasi"], ["pengaturan", "Pengaturan"]];
const fresh = (iso: string) => Date.now() - Date.parse(iso) < 3600_000;

function Main() {
  const { me, ready, notices } = useStore(), [route, setRoute] = useState<Route>("beranda"), [listen, setListen] = useState(false), [hidden, setHidden] = useState<string[]>([]);
  const user = me?.role === "user", tabs = user ? USER : FAMILY, start = user ? "beranda" : "pantau";
  const go: Go = useCallback((r, p) => { setListen(!!p?.listen); setRoute(r); }, []);
  useEffect(() => { setRoute(start); setHidden([]); }, [start, me?.id]);
  useEffect(() => { const b = BackHandler.addEventListener("hardwareBackPress", () => { if (route === start) return false; setRoute(start); return true; }); return () => b.remove(); }, [route, start]);
  useEffect(() => {
    if (Platform.OS === "web") return;
    const s = Notifications.addNotificationResponseReceivedListener((r) => {
      const d = r.notification.request.content.data as { reminder_id?: string; due_at?: string };
      if (d.reminder_id && d.due_at && (r.actionIdentifier === "done" || r.actionIdentifier === "snoozed")) void confirm({ reminder_id: d.reminder_id, due_at: d.due_at, status: r.actionIdentifier });
      else if (d.reminder_id) setRoute("beranda");
    });
    return () => s.remove();
  }, []);
  if (!ready) return <View style={{ flex: 1, justifyContent: "center" }}><Text size={22} bold style={{ textAlign: "center" }}>NEXA ACCESS</Text></View>;
  if (!me) return <Login />;
  const hide = (id: string) => setHidden((h) => [...h, id]);
  const sos = notices.find((n) => n.kind === "sos" && fresh(n.created_at) && !hidden.includes(n.data.event_id)), ask = user ? notices.find((n) => n.kind === "safety_ask" && fresh(n.created_at) && !hidden.includes(n.data.safety_id)) : undefined;
  if (sos) return <Incoming n={sos} close={() => hide(sos.data.event_id)} />;
  if (ask) return <SafetyAsk n={ask} close={() => hide(ask.data.safety_id)} help={() => go("darurat")} />;
  return (
    <View style={{ flex: 1 }}>
      {user && route !== "beranda" && route !== "darurat" && <View style={{ paddingHorizontal: 18, paddingTop: 8, flexDirection: "row", justifyContent: "flex-end" }}><Button tone="danger" label="SOS" hint="Membuka halaman bantuan darurat" onPress={() => go("darurat")} /></View>}
      <View style={{ flex: 1 }}>{{ beranda: <Home go={go} />, asisten: <Assistant go={go} listen={listen} />, aktivitas: <Activity />, keluarga: <Family />, pengaturan: <Settings />, kamera: <Camera />, darurat: <Sos />, pantau: <Watch />, notifikasi: <Notices /> }[route]}</View>
      <View accessibilityRole="tablist" style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: C.line, backgroundColor: "#fff" }}>{tabs.map(([r, l]) => { const on = r === route; return <Pressable key={r} accessibilityRole="tab" accessibilityLabel={l} accessibilityState={{ selected: on }} onPress={() => go(r)} style={{ flex: 1, minHeight: 66, alignItems: "center", justifyContent: "center", borderTopWidth: 4, borderTopColor: on ? C.blue : "transparent" }}><Text size={12} bold numberOfLines={1} adjustsFontSizeToFit tone={on ? "#1d4fc4" : C.muted}>{l}</Text></Pressable>; })}</View>
    </View>
  );
}
export default function App() { return <SafeAreaProvider><SafeAreaView style={{ flex: 1, backgroundColor: C.ground }}><StatusBar style="dark" /><StoreProvider><Main /></StoreProvider></SafeAreaView></SafeAreaProvider>; }
