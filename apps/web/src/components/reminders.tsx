"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { clock, DAYS, isoDay, KIND, LOG } from "@/lib/format";
import type { AgendaItem, Kind, LogStatus, Reminder } from "@/lib/types";
import { Badge, type BadgeTone, Button, cx, Dialog, Field, Input, inputClass, message, Select, Switch, useToast } from "./ui";

const TONE: Record<LogStatus, BadgeTone> = { pending: "plain", done: "ok", snoozed: "info", skipped: "plain", unconfirmed: "warn" };
export const LogBadge = ({ s }: { s: LogStatus }) => <Badge tone={TONE[s]}>{LOG[s]}</Badge>;

export function AgendaRow({ item, tz, actions }: { item: AgendaItem; tz?: string; actions?: boolean }) {
  const qc = useQueryClient(), toast = useToast();
  const confirm = useMutation({
    mutationFn: (status: "done" | "snoozed" | "skipped") => api(`/reminders/${item.reminder_id}/confirm`, { body: { due_at: item.due_at, status } }),
    onSuccess: (_, s) => { void qc.invalidateQueries({ queryKey: ["today"] }); toast(s === "done" ? "Dicatat sudah" : s === "snoozed" ? "Diingatkan lagi dalam 10 menit" : "Dilewati"); },
    onError: (e) => toast(message(e), "bad"),
  });
  const due = Date.parse(item.due_at) <= Date.now() + 3600_000, open = actions && item.status && !["done", "skipped"].includes(item.status);
  return (
    <li className="grid gap-3 py-4 mid:grid-cols-[5rem_minmax(0,1fr)_auto] mid:items-center">
      <time dateTime={item.due_at} className="text-xl font-bold tabular-nums text-navy">{clock(item.due_at, tz)}</time>
      <div className="min-w-0"><p className="text-lg font-semibold [overflow-wrap:anywhere]">{item.title}</p><p className="text-muted">{KIND[item.kind]}{item.instructions && `. ${item.instructions}`}</p></div>
      {open && due ? (
        <div className="flex flex-wrap gap-2">
          <Button busy={confirm.isPending} onClick={() => confirm.mutate("done")} aria-label={`Sudah: ${item.title}`}>Sudah</Button>
          <Button tone="secondary" disabled={confirm.isPending} onClick={() => confirm.mutate("snoozed")} aria-label={`Nanti: ${item.title}`}>Nanti</Button>
          <Button tone="quiet" disabled={confirm.isPending} onClick={() => confirm.mutate("skipped")} aria-label={`Lewati: ${item.title}`}>Lewati</Button>
        </div>
      ) : item.status && (item.status !== "pending" || !due) ? (item.status === "pending" ? <Badge>Nanti</Badge> : <LogBadge s={item.status} />) : <Badge>{item.status ? "Menunggu" : "Status tidak dibagikan"}</Badge>}
    </li>
  );
}

export function ReminderForm({ open, onClose, edit, forUser }: { open: boolean; onClose: () => void; edit?: Reminder | null; forUser?: { id: string; name: string } }) {
  return <Dialog open={open} onClose={onClose} title={edit ? "Ubah pengingat" : forUser ? `Usulkan untuk ${forUser.name}` : "Pengingat baru"}><Form key={edit?.id ?? "baru"} edit={edit} forUser={forUser} onClose={onClose} /></Dialog>;
}
function Form({ edit, forUser, onClose }: { edit?: Reminder | null; forUser?: { id: string; name: string }; onClose: () => void }) {
  const qc = useQueryClient(), toast = useToast();
  const [v, set] = useState({ title: edit?.title ?? "", kind: edit?.kind ?? ("activity" as Kind), instructions: edit?.instructions ?? "", start_date: edit?.start_date ?? isoDay(), at_time: edit?.at_time.slice(0, 5) ?? "08:00", recurrence: edit?.recurrence ?? "daily", weekdays: edit?.weekdays ?? ([] as number[]), notify_family: edit?.notify_family ?? false });
  const up = (p: Partial<typeof v>) => set((o) => ({ ...o, ...p }));
  const save = useMutation({
    mutationFn: () => api(edit ? `/reminders/${edit.id}` : "/reminders", { method: edit ? "PATCH" : "POST", body: { ...v, instructions: v.instructions || null, weekdays: v.recurrence === "weekly" ? v.weekdays : [], ...(forUser ? { for_user: forUser.id } : {}) } }),
    onSuccess: () => { for (const k of ["reminders", "today", "overview"]) void qc.invalidateQueries({ queryKey: [k] }); toast(forUser ? `Usulan dikirim ke ${forUser.name}` : "Pengingat disimpan"); onClose(); },
  });
  const err = save.error instanceof ApiError ? save.error.fields : {};
  return (
    <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <Input label="Apa yang perlu diingat?" required maxLength={120} value={v.title} onChange={(e) => up({ title: e.target.value })} error={err.title} data-autofocus placeholder={v.kind === "medication" ? "Tulis persis seperti di resep" : "Contoh: jalan pagi"} />
      <Select label="Jenis" value={v.kind} onChange={(e) => up({ kind: e.target.value as Kind })}>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
      <Field label="Catatan (boleh kosong)" hint={v.kind === "medication" ? "Salin dari resep. NEXA tidak memeriksa atau mengubah dosis." : undefined}>{(a) => <textarea {...a} rows={2} maxLength={500} className={inputClass} value={v.instructions} onChange={(e) => up({ instructions: e.target.value })} />}</Field>
      <div className="grid gap-5 mid:grid-cols-2">
        <Input label="Jam" type="time" required value={v.at_time} onChange={(e) => up({ at_time: e.target.value })} error={err.at_time} />
        <Select label="Diulang" value={v.recurrence} onChange={(e) => up({ recurrence: e.target.value as Reminder["recurrence"] })}><option value="once">Sekali saja</option><option value="daily">Setiap hari</option><option value="weekly">Hari tertentu</option></Select>
      </div>
      {v.recurrence !== "weekly" && <Input label={v.recurrence === "once" ? "Tanggal" : "Mulai tanggal"} type="date" required value={v.start_date} onChange={(e) => up({ start_date: e.target.value })} />}
      {v.recurrence === "weekly" && <fieldset><legend className="mb-2 font-semibold">Hari</legend><div className="flex flex-wrap gap-2">{DAYS.map((d, i) => { const on = v.weekdays.includes(i); return <button key={d} type="button" aria-pressed={on} onClick={() => up({ weekdays: on ? v.weekdays.filter((x) => x !== i) : [...v.weekdays, i] })} className={cx("min-h-12 rounded-lg px-4 font-semibold ring-1 ring-inset", on ? "bg-navy text-white ring-navy" : "ring-edge")}>{d}</button>; })}</div></fieldset>}
      {!forUser && <Switch label="Kabari keluarga bila belum dikonfirmasi" hint="Hanya untuk orang yang Anda izinkan di halaman Keluarga." checked={v.notify_family} onChange={(x) => up({ notify_family: x })} />}
      {save.error && <p role="alert" className="font-medium text-danger-dark">{err.body ?? message(save.error)}</p>}
      <Button type="submit" big busy={save.isPending} disabled={v.recurrence === "weekly" && !v.weekdays.length}>{forUser ? "Kirim usulan" : "Simpan pengingat"}</Button>
    </form>
  );
}
