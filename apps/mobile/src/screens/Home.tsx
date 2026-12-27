import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";
import { Linking, View } from "react-native";
import { cached, confirm } from "../alarms";
import { api } from "../api";
import type { Go } from "../nav";
import { occurrences, type Reminder } from "../schedule";
import { useStore } from "../store";
import { Button, C, Card, clock, Note, Row, Screen, Text, Title } from "../ui";

export type Item = { reminder_id: string; title: string; instructions: string | null; due_at: string; status: "pending" | "done" | "snoozed" | "skipped" | "unconfirmed" };
export type Contact = { id: string; name: string; phone: string; linked_user_id: string | null; verified: boolean };
export const call = (n: string) => Linking.openURL(`tel:${n.replace(/[^\d+]/g, "")}`);

export function useContacts() {
  const [list, set] = useState<Contact[]>([]);
  useEffect(() => { AsyncStorage.getItem("nexa-kontak").then((x) => x && set(JSON.parse(x))); api<Contact[]>("/emergency/contacts").then((c) => { set(c); void AsyncStorage.setItem("nexa-kontak", JSON.stringify(c)); }, () => {}); }, []);
  return list;
}
export function useToday() {
  const { online } = useStore(), [items, set] = useState<Item[] | null>(null);
  const load = useCallback(async () => {
    const today = new Date().toDateString();
    try { const items = await api<Item[]>("/reminders/today"); set(items); await AsyncStorage.setItem("nexa-hari", JSON.stringify({ today, items })); }
    catch { // tanpa internet: jadwal dihitung dari ponsel, statusnya dari data terakhir hari ini
      const saved = JSON.parse((await AsyncStorage.getItem("nexa-hari")) ?? "null") as { today: string; items: Item[] } | null, known = saved?.today === today ? saved.items : [];
      const start = new Date(); start.setHours(0, 0, 0, 0);
      const local = (await cached()).flatMap((r) => occurrences(r, start, 1).filter((d) => +d.at < +start + 86400000 && (!r.created_at || +d.at >= Date.parse(r.created_at) - 60000))).sort((a, b) => +a.at - +b.at);
      set((old) => local.map(({ reminder: r, at }) => { const same = (x: Item) => x.reminder_id === r.id && Date.parse(x.due_at) === +at; return { reminder_id: r.id, title: r.title, instructions: r.instructions, due_at: at.toISOString(), status: (old?.find(same) ?? known.find(same))?.status ?? "pending" }; }));
    }
  }, []);
  useEffect(() => { void load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load, online]);
  const act = async (i: Item, status: "done" | "snoozed" | "skipped") => { set((l) => l && l.map((x) => (x.reminder_id === i.reminder_id && x.due_at === i.due_at ? { ...x, status } : x))); return confirm({ reminder_id: i.reminder_id, due_at: i.due_at, status }); };
  return { items, load, act };
}
export function ItemRow({ i, act }: { i: Item; act: (i: Item, s: "done" | "snoozed" | "skipped") => void }) {
  const tz = useStore().me?.timezone, due = Date.parse(i.due_at) <= Date.now() + 3600000, open = !["done", "skipped"].includes(i.status);
  return <View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 12, gap: 10 }}><View accessible><Text size={20} bold>{clock(i.due_at, tz)}  {i.title}</Text>{i.instructions && <Text tone="muted">{i.instructions}</Text>}{!open || !due ? <Text bold tone={i.status === "done" ? C.ok : "muted"}>{i.status === "done" ? "Sudah" : i.status === "skipped" ? "Dilewati" : "Nanti"}</Text> : null}</View>
    {open && due && <Row><Button flex label="Sudah" hint={i.title} onPress={() => act(i, "done")} /><Button flex tone="plain" label="Nanti" hint={`Ingatkan lagi 10 menit: ${i.title}`} onPress={() => act(i, "snoozed")} /></Row>}</View>;
}

export function Home({ go }: { go: Go }) {
  const { me, online } = useStore(), { items, act } = useToday(), contacts = useContacts(), [note, setNote] = useState<string | null>(null);
  const h = new Date().getHours(), left = items?.filter((i) => !["done", "skipped"].includes(i.status)) ?? [];
  return (
    <Screen>
      <Title>{h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 19 ? "Selamat sore" : "Selamat malam"}, {me!.full_name}</Title>
      {!online && <Note tone="warn">Tidak ada internet. Alarm dan telepon tetap bekerja. SOS lewat pesan belum bisa.</Note>}
      <Button big label="Bicara dengan NEXA" onPress={() => go("asisten", { listen: true })} />
      <Row><Button big flex tone="danger" label="Bantuan Darurat" onPress={() => go("darurat")} /><Button big flex tone="navy" label="Baca dengan kamera" onPress={() => go("kamera")} /></Row>
      <Card title="Pengingat hari ini">{note && <Note tone="ok">{note}</Note>}{!items ? <Text tone="muted">Memuat…</Text> : left.length ? left.slice(0, 4).map((i) => <ItemRow key={i.reminder_id + i.due_at} i={i} act={async (x, s) => setNote((await act(x, s)) === "terkirim" ? "Sudah dicatat." : "Dicatat di ponsel. Akan dikirim saat ada internet.")} />) : <Text tone="muted">{items.length ? "Semua pengingat hari ini sudah selesai." : "Belum ada pengingat hari ini."}</Text>}</Card>
      <Card title="Hubungi keluarga">{contacts.length ? contacts.slice(0, 4).map((c) => <Button key={c.id} tone="plain" label={`Telepon ${c.name}`} onPress={() => call(c.phone)} />) : <><Text tone="muted">Belum ada kontak darurat.</Text><Button label="Tambah kontak" onPress={() => go("keluarga")} /></>}</Card>
    </Screen>
  );
}
