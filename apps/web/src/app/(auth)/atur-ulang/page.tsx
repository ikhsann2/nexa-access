"use client";
import { useMutation } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button, Input, LinkButton, message, Note } from "@/components/ui";
import { api } from "@/lib/api";
export default function Page() { return <Suspense><Reset /></Suspense>; }
function Reset() {
  const token = useSearchParams().get("token") ?? "", [password, setPassword] = useState(""), m = useMutation({ mutationFn: () => api<{ message: string }>("/auth/reset-password", { body: { token, password } }) });
  if (m.data) return <div className="grid gap-6"><h1 className="text-4xl">Kata sandi baru tersimpan</h1><Note tone="ok">{m.data.message}</Note><LinkButton href="/masuk" big>Masuk</LinkButton></div>;
  return <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}><h1 className="text-4xl">Buat kata sandi baru</h1><Input label="Kata sandi baru" type="password" required minLength={10} autoComplete="new-password" hint="Minimal 10 karakter." value={password} onChange={(e) => setPassword(e.target.value)} error={m.error ? message(m.error) : undefined} /><Button type="submit" big busy={m.isPending}>Simpan kata sandi</Button></form>;
}
