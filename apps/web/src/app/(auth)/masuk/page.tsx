"use client";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Button, Input, LinkButton, message } from "@/components/ui";
import { api } from "@/lib/api";
import { home, useSession } from "@/lib/session";

type R = { access_token?: string; mfa_required?: boolean; mfa_token?: string };
export default function Page() { return <Suspense><Login /></Suspense>; }
function Login() {
  const { me, signIn } = useSession(), router = useRouter(), next = useSearchParams().get("lanjut");
  const [v, set] = useState({ email: "", password: "" }), [mfa, setMfa] = useState<string | null>(null), [code, setCode] = useState("");
  // Hanya alamat di dalam aplikasi, agar tautan tidak bisa mengarahkan ke situs lain.
  const go = (h: string) => router.replace(next && /^\/(?![/\\])/.test(next) ? next : h);
  const done = async (r: R) => { if (r.mfa_required) setMfa(r.mfa_token!); else go(home(await signIn(r.access_token!))); };
  const login = useMutation({ mutationFn: () => api<R>("/auth/login", { body: v }), onSuccess: done });
  const verify = useMutation({ mutationFn: () => api<R>("/auth/mfa", { body: { mfa_token: mfa, code } }), onSuccess: done });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (me && !login.isPending && !verify.isPending) go(home(me)); }, [me]);
  if (mfa) return <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); verify.mutate(); }}><h1 className="text-3xl">Masukkan kode</h1><p className="text-lg">Buka aplikasi autentikator, lalu ketik 6 angka untuk NEXA ACCESS.</p><Input key="kode" label="Kode 6 angka" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" required autoFocus value={code} onChange={(e) => setCode(e.target.value)} error={verify.error ? message(verify.error) : undefined} className="text-2xl" /><Button type="submit" big busy={verify.isPending}>Lanjut</Button></form>;
  return (
    <div className="grid gap-8">
      <h1 className="text-4xl">Masuk</h1>
      <LinkButton href="/hubungkan" big tone="secondary">Masuk dengan kode 6 angka</LinkButton>
      <form className="grid gap-6 border-t border-line pt-8" onSubmit={(e) => { e.preventDefault(); login.mutate(); }}>
        <Input label="Email" type="email" required autoComplete="email" value={v.email} onChange={(e) => set({ ...v, email: e.target.value })} />
        <Input label="Kata sandi" type="password" required autoComplete="current-password" value={v.password} onChange={(e) => set({ ...v, password: e.target.value })} />
        {login.error && <p role="alert" className="font-medium text-danger-dark">{message(login.error)}</p>}
        <Button type="submit" big busy={login.isPending}>Masuk</Button>
      </form>
      <p className="grid gap-2 text-lg"><Link className="font-semibold text-blue-dark underline" href="/lupa-sandi">Lupa kata sandi</Link><span>Belum punya akun? <Link className="font-semibold text-blue-dark underline" href="/daftar">Daftar</Link></span></p>
    </div>
  );
}
