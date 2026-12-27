"use client";
import { useMutation } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Button, LinkButton, message, Note } from "@/components/ui";
import { api } from "@/lib/api";
export default function Page() { return <Suspense><Verify /></Suspense>; }
function Verify() {
  const token = useSearchParams().get("token") ?? "", m = useMutation({ mutationFn: () => api("/auth/verify-email", { body: { token } }) });
  return <div className="grid gap-6"><h1 className="text-4xl">Verifikasi email</h1>{m.isSuccess ? <><Note tone="ok" role="status">Email Anda sudah diverifikasi.</Note><LinkButton href="/masuk" big>Lanjut</LinkButton></> : <>{m.error && <Note tone="bad" role="alert">{message(m.error)}</Note>}<Button big busy={m.isPending} onClick={() => m.mutate()}>Verifikasi email saya</Button></>}</div>;
}
