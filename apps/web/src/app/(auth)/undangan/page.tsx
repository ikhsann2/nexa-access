"use client";
import { useMutation } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Button, LinkButton, message, Note, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
export default function Page() { return <Suspense><Accept /></Suspense>; }
function Accept() {
  const { me, ready } = useSession(), router = useRouter(), token = useSearchParams().get("token") ?? "", back = encodeURIComponent(`/undangan?token=${token}`);
  const m = useMutation({ mutationFn: () => api<{ name: string }>("/family/accept", { body: { token } }) });
  if (!ready) return <Skeleton />;
  return <div className="grid gap-6"><h1 className="text-4xl">Undangan keluarga</h1>{m.data ? <><Note tone="ok" role="status">Anda terhubung dengan {m.data.name}. Data baru terlihat setelah {m.data.name} mengizinkannya.</Note><Button big onClick={() => router.replace("/pantau")}>Lanjut</Button></> : me ? <><p className="text-lg">Anda diundang untuk membantu seseorang di NEXA ACCESS. Bergabung sebagai <b>{me.full_name}</b>?</p>{m.error && <Note tone="bad" role="alert">{message(m.error)}</Note>}<Button big busy={m.isPending} onClick={() => m.mutate()}>Terima undangan</Button></> : <><p className="text-lg">Masuk atau buat akun dulu untuk menerima undangan ini.</p><LinkButton big href={`/daftar?lanjut=${back}`}>Buat akun</LinkButton><LinkButton big tone="secondary" href={`/masuk?lanjut=${back}`}>Saya sudah punya akun</LinkButton></>}</div>;
}
