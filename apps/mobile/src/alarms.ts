import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { api, ApiError } from "./api";
import { type Reminder, upcoming } from "./schedule";

const native = Platform.OS !== "web", QUEUE = "nexa-antrean", CACHE = "nexa-pengingat";
export type Confirm = { reminder_id: string; due_at: string; status: "done" | "snoozed" | "skipped"; acted_at: string };

if (native) Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });

export async function prepare(): Promise<boolean> {
  if (!native) return false;
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("pengingat", { name: "Pengingat", importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 400, 200, 400], lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE });
    await Notifications.setNotificationChannelAsync("sos", { name: "SOS keluarga", importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 800, 300, 800, 300, 800], bypassDnd: true });
  }
  await Notifications.setNotificationCategoryAsync("pengingat", [{ identifier: "done", buttonTitle: "Sudah", options: { opensAppToForeground: true } }, { identifier: "snoozed", buttonTitle: "Nanti", options: { opensAppToForeground: true } }]);
  const p = await Notifications.getPermissionsAsync();
  return p.granted || (await Notifications.requestPermissionsAsync()).granted;
}

/** Menjadwalkan alarm di ponsel, sehingga tetap berbunyi tanpa internet dan tanpa server. */
export async function schedule(list: Reminder[]) {
  await AsyncStorage.setItem(CACHE, JSON.stringify(list));
  if (!native) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const { reminder: r, at } of upcoming(list)) {
    await Notifications.scheduleNotificationAsync({
      identifier: `${r.id}-${+at}`,
      content: { title: r.title, body: r.instructions ?? "Waktunya sekarang.", sound: true, categoryIdentifier: "pengingat", data: { reminder_id: r.id, due_at: at.toISOString() } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: "pengingat" },
    });
  }
}
export const cached = async (): Promise<Reminder[]> => JSON.parse((await AsyncStorage.getItem(CACHE)) ?? "[]");
export async function sync(): Promise<Reminder[]> {
  await flush();
  const { items } = await api<{ items: Reminder[] }>("/reminders?limit=200");
  await schedule(items);
  return items;
}

let chain: Promise<unknown> = Promise.resolve();
const lock = <T,>(f: () => Promise<T>): Promise<T> => { const p = chain.then(f, f); chain = p.catch(() => {}); return p; };
const read = async (): Promise<Confirm[]> => JSON.parse((await AsyncStorage.getItem(QUEUE)) ?? "[]");
export const waiting = async () => (await read()).length;
/** Konfirmasi disimpan dulu di ponsel, lalu dikirim. Mengirim ulang aman karena server mengenali jadwalnya. */
export async function confirm(c: Omit<Confirm, "acted_at">): Promise<"terkirim" | "menunggu"> {
  await lock(async () => AsyncStorage.setItem(QUEUE, JSON.stringify([...(await read()), { ...c, acted_at: new Date().toISOString() }])));
  if (c.status === "snoozed" && native) await Notifications.scheduleNotificationAsync({ content: { title: "Pengingat yang ditunda", body: "Buka NEXA ACCESS untuk melihatnya.", sound: true, data: c }, trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 600, channelId: "pengingat" } });
  return (await flush()) ? "terkirim" : "menunggu";
}
export const flush = () => lock(async () => {
  let q = await read();
  while (q.length) {
    const { reminder_id, ...body } = q[0];
    try { await api(`/reminders/${reminder_id}/confirm`, { body, timeout: 8000 }); }
    catch (e) { if (!(e instanceof ApiError) || !e.status || e.status >= 500 || e.status === 401 || e.status === 429) return false; } // penolakan tetap (404, 422) dibuang agar antrean tidak macet
    q = q.slice(1);
    await AsyncStorage.setItem(QUEUE, JSON.stringify(q));
  }
  return true;
});

export async function registerPush(name: string, deviceId: string | null): Promise<string | null> {
  let push_token: string | null = null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  if (native && projectId) try { push_token = (await Notifications.getExpoPushTokenAsync({ projectId })).data; } catch { /* ponsel tanpa layanan push tetap bisa dipakai */ }
  const d = await api<{ id: string }>("/devices", { body: { name, kind: "phone", platform: Platform.OS, push_token } }).catch(() => null);
  return d?.id ?? deviceId;
}
export async function wipe() { await AsyncStorage.multiRemove([CACHE, QUEUE, "nexa-saya", "nexa-kontak", "nexa-perangkat", "nexa-hari"]); if (native) await Notifications.cancelAllScheduledNotificationsAsync(); }
