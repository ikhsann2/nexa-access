export class ApiError extends Error {
  constructor(public status: number, message: string, public code = "error", public fields: Record<string, string> = {}) { super(message); }
}

const BASE = "/api/v1";
let access: string | null = null;
let refreshing: Promise<boolean> | null = null;

export const getToken = () => access;
export const setToken = (t: string | null) => { access = t; };

async function raw(path: string, init: RequestInit, timeout: number) {
  try {
    return await fetch(BASE + path, { ...init, credentials: "same-origin", signal: AbortSignal.timeout(timeout) });
  } catch {
    throw new ApiError(0, "Tidak dapat terhubung ke server. Periksa internet Anda.", "offline");
  }
}

/** Token akses hanya ada di memori. Token penyegar ada di cookie HttpOnly yang tidak dapat dibaca skrip. */
export function refresh(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      for (let i = 0; i < 3; i++) {
        const r = await raw("/auth/refresh", { method: "POST", headers: { "X-Client": "web" } }, 10000);
        if (r.ok) { access = (await r.json()).access_token; return true; }
        if (r.status !== 409) { access = null; return false; }
        await new Promise((ok) => setTimeout(ok, 400)); // tab lain baru saja memperbarui sesi
      }
      return false;
    } finally { refreshing = null; }
  })();
  return refreshing;
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; timeout?: number } = {}): Promise<T> {
  const form = opts.body instanceof FormData;
  const init = (): RequestInit => ({
    method: opts.method ?? (opts.body === undefined ? "GET" : "POST"),
    headers: { "X-Client": "web", ...(access ? { Authorization: `Bearer ${access}` } : {}), ...(opts.body !== undefined && !form ? { "Content-Type": "application/json" } : {}) },
    body: opts.body === undefined ? undefined : form ? (opts.body as FormData) : JSON.stringify(opts.body),
  });
  const wait = opts.timeout ?? 40000;
  let r = await raw(path, init(), wait);
  if (r.status === 401 && access && (await refresh())) r = await raw(path, init(), wait);
  if (r.status === 204) return undefined as T;
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(r.status, data?.error?.message ?? "Server sedang bermasalah. Coba lagi sebentar.", data?.error?.code, data?.error?.fields);
  return data as T;
}
