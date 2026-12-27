"use client";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { Button, Field, Input, inputClass, message, Note } from "./ui";
export function ContactForm() {
  const [v, set] = useState({ name: "", email: "", message: "" }), m = useMutation({ mutationFn: () => api<{ message: string }>("/support", { body: v }) }), err = m.error instanceof ApiError ? m.error.fields : {};
  if (m.data) return <div className="mt-10"><Note tone="ok" role="status">{m.data.message}</Note></div>;
  return <form className="mt-10 grid gap-6" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}><Input label="Nama" required minLength={2} autoComplete="name" value={v.name} onChange={(e) => set({ ...v, name: e.target.value })} /><Input label="Email" type="email" required autoComplete="email" value={v.email} onChange={(e) => set({ ...v, email: e.target.value })} error={err.email && "Email belum benar"} /><Field label="Pesan" hint="Jangan menulis kata sandi atau data kesehatan yang rinci.">{(a) => <textarea {...a} required minLength={10} maxLength={2000} rows={5} className={inputClass} value={v.message} onChange={(e) => set({ ...v, message: e.target.value })} />}</Field>{m.error && <p role="alert" className="font-medium text-danger-dark">{message(m.error)}</p>}<Button type="submit" big busy={m.isPending}>Kirim pesan</Button></form>;
}
