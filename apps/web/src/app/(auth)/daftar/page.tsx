"use client";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button, cx, Input, message } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { home, useSession } from "@/lib/session";

const ROLES = [["user", "Saya sendiri", "Saya ingin dibantu dengan pengingat, suara, dan SOS"], ["family", "Keluarga", "Saya ingin membantu orang tua atau kerabat"], ["caregiver", "Pendamping", "Saya bertugas mendampingi seseorang"]] as const;
export default function Page() { return <Suspense><Register /></Suspense>; }
function Register() {
  const { signIn } = useSession(), router = useRouter(), next = useSearchParams().get("lanjut");
  const [v, set] = useState({ full_name: "", email: "", password: "", role: next?.startsWith("/undangan") ? "family" : "user", accept_terms: false });
  const up = (p: Partial<typeof v>) => set((o) => ({ ...o, ...p }));
  const m = useMutation({ mutationFn: () => api<{ access_token: string }>("/auth/register", { body: v }), onSuccess: async (r) => { const me = await signIn(r.access_token); router.replace(next && /^\/(?![/\\])/.test(next) ? next : home(me)); } });
  const err = m.error instanceof ApiError ? m.error.fields : {};
  return (
    <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <h1 className="text-4xl">Buat akun</h1>
      <fieldset className="grid gap-3"><legend className="mb-2 font-semibold">Siapa yang akan memakai akun ini?</legend>{ROLES.map(([k, l, d]) => <label key={k} className={cx("flex cursor-pointer items-start gap-4 rounded-xl p-4 ring-inset has-focus-visible:outline-3 has-focus-visible:outline-blue", v.role === k ? "bg-soft ring-2 ring-blue" : "bg-surface ring-1 ring-edge")}><input type="radio" name="role" value={k} checked={v.role === k} onChange={() => up({ role: k })} className="mt-1 size-5 accent-blue" /><span><span className="block text-lg font-semibold">{l}</span><span className="text-muted">{d}</span></span></label>)}</fieldset>
      <Input label="Nama" required minLength={2} autoComplete="name" value={v.full_name} onChange={(e) => up({ full_name: e.target.value })} />
      <Input label="Email" type="email" required autoComplete="email" value={v.email} onChange={(e) => up({ email: e.target.value })} error={err.email && "Email belum benar"} />
      <Input label="Kata sandi" type="password" required minLength={10} autoComplete="new-password" hint="Minimal 10 karakter. Boleh berupa kalimat yang mudah Anda ingat." value={v.password} onChange={(e) => up({ password: e.target.value })} />
      <label className="flex min-h-12 items-start gap-3"><input type="checkbox" required checked={v.accept_terms} onChange={(e) => up({ accept_terms: e.target.checked })} className="mt-1 size-6 shrink-0 accent-blue" /><span>Saya setuju dengan <Link href="/ketentuan" className="underline">Ketentuan</Link> dan sudah membaca <Link href="/privasi" className="underline">Privasi</Link>.</span></label>
      {m.error && <p role="alert" className="font-medium text-danger-dark">{message(m.error)}</p>}
      <Button type="submit" big busy={m.isPending}>Buat akun</Button>
      <p className="text-lg">Sudah punya akun? <Link className="font-semibold text-blue-dark underline" href={next ? `/masuk?lanjut=${encodeURIComponent(next)}` : "/masuk"}>Masuk</Link></p>
    </form>
  );
}
