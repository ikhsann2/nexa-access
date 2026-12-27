"use client";
import { useQuery } from "@tanstack/react-query";
import { Camera, Phone, Siren } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AgendaRow } from "@/components/reminders";
import { Empty, Failed, LinkButton, Panel, Skeleton } from "@/components/ui";
import { TalkButton } from "@/components/voice";
import { api } from "@/lib/api";
import { ago, greeting, tel } from "@/lib/format";
import { useGuard, useMe } from "@/lib/session";
import type { AgendaItem, Contact } from "@/lib/types";

type Ready = { contacts: { name: string; channels: string[] }[]; reachable: number };
export default function Page() { return useGuard(["user"]) ? <Home /> : null; }
function Home() {
  const me = useMe(), router = useRouter();
  const today = useQuery({ queryKey: ["today"], queryFn: () => api<AgendaItem[]>("/reminders/today"), refetchInterval: 30000 });
  const contacts = useQuery({ queryKey: ["contacts"], queryFn: () => api<Contact[]>("/emergency/contacts") });
  const ready = useQuery({ queryKey: ["ready"], queryFn: () => api<Ready>("/emergency/readiness") });
  const last = today.data?.filter((i) => i.acted_at).sort((a, b) => b.acted_at!.localeCompare(a.acted_at!))[0];
  const left = today.data?.filter((i) => i.status !== "done" && i.status !== "skipped") ?? [];
  return (
    <div className="grid gap-6">
      <h1 className="text-3xl mid:text-4xl">{greeting()}, {me.full_name}</h1>
      <TalkButton big onText={(t) => router.push(`/asisten?ucapan=${encodeURIComponent(t)}`)} />
      <div className="grid gap-4 mid:grid-cols-2">
        <Link href="/darurat" className="flex min-h-28 items-center gap-4 rounded-2xl bg-danger px-6 text-2xl font-bold text-white hover:bg-danger-dark"><Siren aria-hidden className="size-10 shrink-0" />Bantuan Darurat</Link>
        <Link href="/kamera" className="flex min-h-28 items-center gap-4 rounded-2xl bg-[#172b4d] px-6 text-2xl font-bold text-white hover:bg-[#101828]"><Camera aria-hidden className="size-10 shrink-0" />Baca dengan kamera</Link>
      </div>
      <Panel title="Pengingat hari ini" action={<LinkButton href="/aktivitas" tone="quiet">Lihat semua</LinkButton>}>
        {today.isPending ? <Skeleton /> : today.error ? <Failed error={today.error} retry={() => today.refetch()} /> :
          !today.data.length ? <Empty title="Belum ada pengingat hari ini"><LinkButton href="/aktivitas?baru=1" className="mt-2">Buat pengingat</LinkButton></Empty> :
          !left.length ? <p className="text-lg font-semibold text-ok">Semua pengingat hari ini sudah selesai.</p> : <ul className="divide-y divide-line">{left.slice(0, me.preferences.simple_mode ? 3 : 6).map((i) => <AgendaRow key={i.reminder_id + i.due_at} item={i} tz={me.timezone} actions />)}</ul>}
        {last && <p className="mt-4 border-t border-line pt-4 text-muted">Terakhir dicatat: {last.title}, {ago(last.acted_at!)}.</p>}
      </Panel>
      <Panel title="Hubungi keluarga" action={<LinkButton href="/keluarga" tone="quiet">Atur</LinkButton>}>
        {contacts.isPending ? <Skeleton rows={1} /> : contacts.error ? <Failed error={contacts.error} retry={() => contacts.refetch()} /> : !contacts.data.length ? <Empty title="Belum ada kontak darurat">SOS membutuhkan minimal satu kontak.<br /><LinkButton href="/keluarga?kontak=1" className="mt-3">Tambah kontak</LinkButton></Empty> :
          <ul className="grid gap-3 mid:grid-cols-2">{contacts.data.slice(0, 4).map((c) => <li key={c.id}><a href={tel(c.phone)} className="flex min-h-16 items-center gap-4 rounded-xl px-4 font-semibold ring-1 ring-inset ring-edge hover:bg-soft"><Phone aria-hidden className="shrink-0 text-blue" /><span className="min-w-0 truncate text-lg">Telepon {c.name}</span></a></li>)}</ul>}
        {ready.data && ready.data.contacts.length > ready.data.reachable && <p className="mt-4 text-amber-dark font-medium">{ready.data.contacts.filter((c) => !c.channels.length).map((c) => c.name).join(", ")} belum bisa menerima SOS dari aplikasi. Anda masih bisa menelepon.</p>}
      </Panel>
    </div>
  );
}
