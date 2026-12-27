"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AgendaRow, LogBadge, ReminderForm } from "@/components/reminders";
import { Badge, Button, Empty, Failed, message, Panel, Skeleton, Title, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { DAYS, day, clock, KIND } from "@/lib/format";
import { useGuard, useMe } from "@/lib/session";
import type { AgendaItem, Page as P, Reminder } from "@/lib/types";

export default function Page() { return useGuard(["user"]) ? <Suspense><Activity /></Suspense> : null; }
const repeat = (r: Reminder) => (r.recurrence === "daily" ? "Setiap hari" : r.recurrence === "weekly" ? r.weekdays.map((d) => DAYS[d]).join(", ") : day(r.start_date));

function Activity() {
  const me = useMe(), qc = useQueryClient(), toast = useToast();
  const [form, setForm] = useState(useSearchParams().get("baru") === "1"), [edit, setEdit] = useState<Reminder | null>(null);
  const today = useQuery({ queryKey: ["today"], queryFn: () => api<AgendaItem[]>("/reminders/today"), refetchInterval: 30000 });
  const all = useQuery({ queryKey: ["reminders"], queryFn: () => api<P<Reminder>>("/reminders?limit=200") });
  const past = useQuery({ queryKey: ["today", "history"], queryFn: () => api<AgendaItem[]>("/reminders/history?days=7") });
  const change = useMutation({
    mutationFn: ({ r, status }: { r: Reminder; status: "active" | "paused" | "delete" }) => api(`/reminders/${r.id}`, status === "delete" ? { method: "DELETE" } : { method: "PATCH", body: { status } }),
    onSuccess: (_, v) => { void qc.invalidateQueries({ queryKey: ["reminders"] }); void qc.invalidateQueries({ queryKey: ["today"] }); toast(v.status === "delete" ? "Pengingat dihapus" : v.status === "active" ? "Pengingat aktif" : "Pengingat dihentikan sementara"); },
    onError: (e) => toast(message(e), "bad"),
  });
  const drafts = all.data?.items.filter((r) => r.status === "draft") ?? [], rest = all.data?.items.filter((r) => r.status !== "draft") ?? [];
  return (
    <div className="grid gap-6">
      <Title action={<Button onClick={() => { setEdit(null); setForm(true); }}><Plus aria-hidden />Pengingat baru</Button>}>Aktivitas</Title>
      {!!drafts.length && <Panel title="Usulan yang menunggu Anda" className="border-2 border-blue"><ul className="divide-y divide-line">{drafts.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center justify-between gap-4 py-4"><div><p className="text-lg font-semibold">{r.title}</p><p className="text-muted">{KIND[r.kind]}, {repeat(r)}, pukul {r.at_time.slice(0, 5).replace(":", ".")}. Dari {r.proposed_by}.{r.instructions && ` ${r.instructions}`}</p></div>
          <div className="flex gap-3"><Button onClick={() => change.mutate({ r, status: "active" })}>Setuju</Button><Button tone="secondary" onClick={() => change.mutate({ r, status: "delete" })}>Tolak</Button></div></li>))}</ul></Panel>}
      <Panel title="Hari ini">{today.isPending ? <Skeleton /> : today.error ? <Failed error={today.error} retry={() => today.refetch()} /> : today.data.length ? <ul className="divide-y divide-line">{today.data.map((i) => <AgendaRow key={i.reminder_id + i.due_at} item={i} tz={me.timezone} actions />)}</ul> : <Empty title="Tidak ada pengingat hari ini" />}</Panel>
      <Panel title="Semua pengingat">{all.isPending ? <Skeleton /> : all.error ? <Failed error={all.error} retry={() => all.refetch()} /> : rest.length ? <ul className="divide-y divide-line">{rest.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0"><p className="text-lg font-semibold [overflow-wrap:anywhere]">{r.title} {r.status === "paused" && <Badge tone="warn">Berhenti sementara</Badge>}</p><p className="text-muted">{KIND[r.kind]}, {repeat(r)}, pukul {r.at_time.slice(0, 5).replace(":", ".")}</p></div>
          <div className="flex flex-wrap gap-1"><Button tone="quiet" onClick={() => change.mutate({ r, status: r.status === "paused" ? "active" : "paused" })}>{r.status === "paused" ? "Aktifkan" : "Hentikan"}</Button><Button tone="quiet" aria-label={`Ubah ${r.title}`} onClick={() => { setEdit(r); setForm(true); }}><Pencil aria-hidden className="size-5" /></Button><Button tone="dangerQuiet" aria-label={`Hapus ${r.title}`} onClick={() => confirm(`Hapus pengingat “${r.title}”?`) && change.mutate({ r, status: "delete" })}><Trash2 aria-hidden className="size-5" /></Button></div></li>))}</ul>
        : <Empty title="Belum ada pengingat">Buat pengingat pertama, atau minta keluarga mengusulkannya.</Empty>}</Panel>
      <Panel title="Riwayat 7 hari">{past.isPending ? <Skeleton /> : past.error ? <Failed error={past.error} /> : past.data.length ? <ul className="divide-y divide-line">{past.data.slice(0, 40).map((i) => <li key={i.reminder_id + i.due_at} className="flex flex-wrap items-center justify-between gap-2 py-3"><span><span className="font-semibold">{i.title}</span> <span className="text-muted">{day(i.due_at)}, {clock(i.due_at, me.timezone)}</span></span>{i.status && <LogBadge s={i.status} />}</li>)}</ul> : <p className="text-muted">Riwayat akan muncul setelah pengingat pertama jatuh tempo.</p>}</Panel>
      <ReminderForm open={form} edit={edit} onClose={() => setForm(false)} />
    </div>
  );
}
