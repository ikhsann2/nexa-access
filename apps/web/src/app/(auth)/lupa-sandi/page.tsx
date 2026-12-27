"use client";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Input, message, Note } from "@/components/ui";
import { api } from "@/lib/api";
export default function Page() {
  const [email, setEmail] = useState(""), m = useMutation({ mutationFn: () => api<{ message: string; dev_link: string | null }>("/auth/forgot-password", { body: { email } }) });
  return <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}><h1 className="text-4xl">Lupa kata sandi</h1>{m.data ? <Note tone="ok" role="status">{m.data.message}{m.data.dev_link && <><br />Mode pengembangan, email belum dikonfigurasi: <a className="underline" href={m.data.dev_link}>buka tautan</a></>}</Note> : <><p className="text-lg">Tulis email Anda. Kami kirim tautan untuk membuat kata sandi baru.</p><Input label="Email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={m.error ? message(m.error) : undefined} /><Button type="submit" big busy={m.isPending}>Kirim tautan</Button></>}</form>;
}
