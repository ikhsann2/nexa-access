import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { Image, Platform, View } from "react-native";
import { api, message } from "../api";
import { useStore } from "../store";
import { Button, C, Card, Note, Row, Screen, Text, Title } from "../ui";

export function Camera() {
  const { scopes, allow, say } = useStore(), [ask, setAsk] = useState<string | null>(null), [uri, setUri] = useState<string | null>(null), [busy, setBusy] = useState(false), [res, setRes] = useState<{ text: string; sure: boolean } | null>(null), [error, setError] = useState<string | null>(null), [scene, setScene] = useState(false);
  useEffect(() => { api<{ scene_description: boolean }>("/assistant/status").then((s) => setScene(s.scene_description), () => {}); }, []);
  const pick = async (camera: boolean) => {
    if (!scopes.camera) return setAsk("camera");
    setError(null);
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return setError("Kamera belum diizinkan di pengaturan ponsel.");
    const r = camera ? await ImagePicker.launchCameraAsync({ quality: 0.8, exif: false }) : await ImagePicker.launchImageLibraryAsync({ quality: 0.8, exif: false });
    if (!r.canceled) { setUri(r.assets[0].uri); setRes(null); }
  };
  const run = async (mode: "read" | "describe") => {
    if (mode === "describe" && !scopes.ai_processing) return setAsk("ai_processing");
    setBusy(true); setError(null); setRes(null);
    try {
      const f = new FormData(); f.append("mode", mode);
      if (Platform.OS === "web") f.append("image", await (await fetch(uri!)).blob(), "foto.jpg"); else f.append("image", { uri, name: "foto.jpg", type: "image/jpeg" } as unknown as Blob);
      const r = await api<{ text: string; sure: boolean }>("/vision/analyze", { body: f, timeout: 90000 }); setRes(r); say(r.text);
    } catch (e) { setError(message(e)); say(message(e)); }
    setBusy(false);
  };
  return (
    <Screen>
      <Title>Asisten kamera</Title>
      {ask && <View style={{ backgroundColor: C.soft, borderRadius: 14, padding: 18, gap: 12 }}><Text size={20} bold>{ask === "camera" ? "Boleh memakai kamera?" : "Boleh memakai layanan AI luar?"}</Text><Text>{ask === "camera" ? "Foto dikirim ke server NEXA untuk dibaca, lalu langsung dihapus." : "Foto akan diproses penyedia AI di luar NEXA agar suasananya bisa dijelaskan."}</Text><Row><Button flex label="Izinkan" onPress={() => allow(ask, true).then(() => setAsk(null), (e) => setError(message(e)))} /><Button flex tone="plain" label="Jangan dulu" onPress={() => setAsk(null)} /></Row></View>}
      <Button big label={uri ? "Foto lagi" : "Buka kamera"} onPress={() => pick(true)} /><Button tone="plain" label="Pilih foto" onPress={() => pick(false)} />
      {uri && <><Image source={{ uri }} accessibilityLabel="Foto yang dipilih" style={{ width: "100%", height: 260, borderRadius: 14, backgroundColor: C.navy }} resizeMode="contain" /><Button big label="Baca tulisan" busy={busy} onPress={() => run("read")} /><Button tone="plain" label="Jelaskan suasana" disabled={!scene || busy} onPress={() => run("describe")} />{!scene && <Text tone="muted">Jelaskan suasana belum tersedia karena layanan AI belum diaktifkan.</Text>}</>}
      {error && <Note tone="bad">{error}</Note>}
      {res && <Card title={res.sure ? "Hasil" : "Hasil, kurang yakin"}><Text size={23} bold accessibilityLiveRegion="assertive">{res.text}</Text><Button tone="plain" label="Bacakan lagi" onPress={() => say(res.text, true)} /><Text tone="muted">Untuk label obat, minta apoteker atau pendamping memeriksa ulang.</Text></Card>}
      <Note tone="warn">Kamera bisa salah dan tidak mengukur jarak. Tetap gunakan tongkat, anjing pemandu, atau pendamping saat berjalan.</Note>
    </Screen>
  );
}
