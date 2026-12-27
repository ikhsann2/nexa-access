import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

export const API = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000";
export class ApiError extends Error { constructor(public status: number, message: string, public code = "error") { super(message); } }
let access: string | null = null, refreshing: Promise<boolean> | null = null, memory: string | null = null;
const KEY = "nexa_refresh";
// Token penyegar disimpan di Keystore atau Keychain. Di pratinjau web hanya di memori.
const store = { get: () => (Platform.OS === "web" ? Promise.resolve(memory) : SecureStore.getItemAsync(KEY)), set: async (v: string | null) => { memory = v; if (Platform.OS !== "web") await (v ? SecureStore.setItemAsync(KEY, v) : SecureStore.deleteItemAsync(KEY)); } };

async function raw(path: string, init: RequestInit, timeout: number) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), timeout);
  try { return await fetch(`${API}/api/v1${path}`, { ...init, signal: c.signal }); }
  catch { throw new ApiError(0, "Tidak dapat terhubung. Periksa internet Anda.", "offline"); }
  finally { clearTimeout(t); }
}
export async function setTokens(r: { access_token: string; refresh_token: string } | null) { access = r?.access_token ?? null; await store.set(r?.refresh_token ?? null); }
/** Mengembalikan false hanya bila sesi benar-benar ditolak. Saat offline, sesi lokal tetap dipertahankan. */
export function refresh(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const refresh_token = await store.get();
      if (!refresh_token) return false;
      const r = await raw("/auth/refresh", { method: "POST", headers: { "Content-Type": "application/json", "X-Client": "mobile" }, body: JSON.stringify({ refresh_token }) }, 10000);
      if (r.ok) { await setTokens(await r.json()); return true; }
      if (r.status === 401) { await setTokens(null); return false; }
      throw new ApiError(r.status, "Server sedang bermasalah.");
    } finally { refreshing = null; }
  })();
  return refreshing;
}
export async function api<T = unknown>(path: string, o: { method?: string; body?: unknown; timeout?: number } = {}): Promise<T> {
  const form = o.body instanceof FormData;
  const go = () => raw(path, { method: o.method ?? (o.body === undefined ? "GET" : "POST"), headers: { "X-Client": "mobile", ...(access ? { Authorization: `Bearer ${access}` } : {}), ...(o.body !== undefined && !form ? { "Content-Type": "application/json" } : {}) }, body: o.body === undefined ? undefined : form ? (o.body as FormData) : JSON.stringify(o.body) }, o.timeout ?? 30000);
  let r = await go();
  if (r.status === 401 && !path.startsWith("/auth/") && (await refresh())) r = await go();
  if (r.status === 204) return undefined as T;
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(r.status, d?.error?.message ?? "Server sedang bermasalah. Coba lagi.", d?.error?.code);
  return d as T;
}
export const message = (e: unknown) => (e instanceof ApiError ? e.message : "Terjadi gangguan. Coba lagi.");
