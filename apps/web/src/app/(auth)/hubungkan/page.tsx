"use client";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Input, message } from "@/components/ui";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
export default function Page() {
  const { signIn } = useSession(), router = useRouter(), [code, setCode] = useState("");
  const m = useMutation({ mutationFn: () => api<{ access_token: string }>("/auth/pair", { body: { code: code.replace(/\D/g, "") } }), onSuccess: async (r) => { await signIn(r.access_token); router.replace("/beranda"); } });
  return <form className="grid gap-7" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}><h1 className="text-4xl">Masuk dengan kode</h1><p className="text-xl">Minta kode 6 angka dari keluarga Anda. Anda tidak perlu kata sandi.</p><Input label="Kode 6 angka" inputMode="numeric" autoComplete="one-time-code" required autoFocus maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} error={m.error ? message(m.error) : undefined} className="text-center text-4xl font-bold tracking-widest" /><Button type="submit" big busy={m.isPending} disabled={code.replace(/\D/g, "").length !== 6}>Masuk</Button></form>;
}
