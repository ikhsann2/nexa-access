"use client";
import { MotionConfig } from "framer-motion";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, ApiError, getToken, refresh, setToken } from "./api";
import type { Me, Prefs } from "./types";

type Session = { me: Me | null; ready: boolean; signIn: (token: string) => Promise<Me>; signOut: () => Promise<void>; savePrefs: (p: Partial<Prefs>) => Promise<void> };
const Ctx = createContext<Session>(null!);
export const useSession = () => useContext(Ctx);
export const useMe = () => useSession().me!;
export const home = (m: Me) => ({ user: "/beranda", family: "/pantau", caregiver: "/pantau", admin: "/admin" })[m.role];

export function applyPrefs(p: Prefs | null) {
  const d = document.documentElement;
  d.style.fontSize = p && p.font_scale !== 1 ? `${p.font_scale * 100}%` : "";
  d.toggleAttribute("data-large", !!p && p.font_scale >= 1.4);
  if (p?.high_contrast) d.dataset.contrast = "high"; else delete d.dataset.contrast;
  if (p?.reduced_motion) d.dataset.motion = "reduced"; else delete d.dataset.motion;
}

function SessionProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const [started, setStarted] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => { refresh().then(setSignedIn, () => setSignedIn(false)).finally(() => setStarted(true)); }, []);
  const { data: me = null, isError, error } = useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/users/me"), enabled: signedIn, staleTime: 60000 });
  useEffect(() => { if (error instanceof ApiError && error.status === 401) { setToken(null); setSignedIn(false); qc.clear(); } }, [error, qc]);
  const active = signedIn ? me : null;
  useEffect(() => applyPrefs(active?.preferences ?? null), [active?.preferences]);

  const signIn = useCallback(async (token: string) => {
    setToken(token); qc.clear();
    const m = await qc.fetchQuery({ queryKey: ["me"], queryFn: () => api<Me>("/users/me") });
    setSignedIn(true);
    return m;
  }, [qc]);
  const signOut = useCallback(async () => {
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    localStorage.removeItem("nexa-kontak");
    setToken(null); setSignedIn(false); qc.clear();
  }, [qc]);
  const savePrefs = useCallback(async (p: Partial<Prefs>) => {
    const before = qc.getQueryData<Me>(["me"]);
    if (before) qc.setQueryData(["me"], { ...before, preferences: { ...before.preferences, ...p } });
    try { await api("/users/preferences", { method: "PATCH", body: p }); }
    catch (e) { if (before) qc.setQueryData(["me"], before); throw e; }
  }, [qc]);
  const value = useMemo(() => ({ me: active, ready: started && (!signedIn || !!me || isError), signIn, signOut, savePrefs }), [active, started, signedIn, me, isError, signIn, signOut, savePrefs]);
  return <Ctx value={value}><MotionConfig reducedMotion={active?.preferences.reduced_motion ? "always" : "user"}>{children}</MotionConfig></Ctx>;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: (n, e) => !(e instanceof ApiError && e.status >= 400 && e.status < 500) && n < 2, staleTime: 5000 } } }));
  return <QueryClientProvider client={qc}><SessionProvider>{children}</SessionProvider></QueryClientProvider>;
}

/** Menjaga halaman berdasarkan peran. Pemeriksaan sesungguhnya tetap ada di server. */
export function useGuard(roles?: Me["role"][]) {
  const { me, ready } = useSession();
  const router = useRouter(), path = usePathname();
  const allowed = !!me && (!roles || roles.includes(me.role));
  useEffect(() => {
    if (!ready) return;
    if (!me) { if (!getToken()) router.replace(`/masuk?lanjut=${encodeURIComponent(path + window.location.search)}`); }
    else if (!allowed) router.replace(home(me));
  }, [ready, me, allowed, router, path]);
  return allowed;
}
