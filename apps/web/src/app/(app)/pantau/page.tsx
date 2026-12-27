"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import { useState } from "react";
import { AgendaRow, ReminderForm } from "@/components/reminders";
import { Badge, Button, buttonClass, Dialog, Empty, Failed, Input, message, Note, Panel, Skeleton, Title, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { ago, clock, SOS, stamp, tel } from "@/lib/format";
import { useGuard, useMe } from "@/lib/session";
import type { Person } from "@/lib/types";

export default function Page() { return useGuard(["family", "caregiver"]) ? <Watch /> : null; }
const Hidden = () => <p className="text-muted">Tidak dibagikan kepada Anda.</p>;

function Watch() {
  const me = useMe(), [pair, setPair] = useState(false);
  const q = useQuery({ queryKey: ["overview"], queryFn: () => api<{ people: Person[]; waiting: string | null }>("/family/overview"), refetchInterval: 20000 });
  const care = me.role === "caregiver";
  const tasks = care ? (q.data?.people ?? []).flatMap((p) => (p.agenda ?? []).map((i) => ({ p, i }))).sort((a, b) => a.i.due_at.localeCompare(b.i.due_at)) : [];
  return (
    <div className="grid gap-6">
      <Title sub={care ? "Kegiatan semua orang yang Anda dampingi, diurutkan menurut jam." : "Anda hanya melihat hal yang dibagikan. Bila ada yang kurang, mintalah izinnya langsung."} action={<Button onClick={() => setPair(true)}>Hubungkan orang</Button>}>{care ? "Tugas hari ini" : "Keluarga saya"}</Title>
      {q.isPending ? <Skeleton rows={4} /> : q.error ? <Failed error={q.error} retry={() => q.refetch()} /> : <>
        {q.data.waiting && <Note>{q.data.waiting} menunggu kode dimasukkan di ponselnya. <button type="button" className="min-h-11 font-semibold underline" onClick={() => setPair(true)}>Buat kode baru</button></Note>}
        {!q.data.people.length && <Empty title="Belum ada yang terhubung">Siapkan akun untuk orang tua Anda, atau buka tautan undangan yang mereka kirim.<br /><Button className="mt-4" onClick={() => setPair(true)}>Siapkan ponsel orang tua</Button></Empty>}
        {care && !!q.data.people.length && <Panel title="Jadwal gabungan">{tasks.length ? <ul className="divide-y divide-line">{tasks.map(({ p, i }) => <li key={p.id + i.reminder_id + i.due_at}><p className="pt-3 text-sm font-semibold text-blue-dark">{p.name}</p><ul><AgendaRow item={i} tz={p.timezone} /></ul></li>)}</ul> : <p className="text-muted">Tidak ada jadwal yang dibagikan untuk hari ini.</p>}</Panel>}
        {q.data.people.map((p) => <PersonCard key={p.id} p={p} compact={care} />)}
      </>}
      <Dialog open={pair} onClose={() => setPair(false)} title="Siapkan ponsel orang tua"><Pair /></Dialog>
    </div>
  );
}

function PersonCard({ p, compact }: { p: Person; compact: boolean }) {
  const toast = useToast(), qc = useQueryClient(), [propose, setPropose] = useState(false);
  const checkin = useMutation({ mutationFn: () => api("/family/check-in", { body: { user_id: p.id } }), onSuccess: () => toast(`Pertanyaan dikirim ke ${p.name}`), onError: (e) => toast(message(e), "bad") });
  const safety = useMutation({ mutationFn: ({ id, answer }: { id: string; answer: "ok" | "help" }) => api(`/safety/events/${id}/respond`, { body: { answer } }), onSuccess: () => { void qc.invalidateQueries({ queryKey: ["overview"] }); toast("Hasil pemeriksaan disimpan"); }, onError: (e) => toast(message(e), "bad") });
  const active = p.emergencies?.find((e) => !["closed", "cancelled"].includes(e.status) && !e.is_drill), check = p.safety?.find((s) => s.status === "unverified");
  const done = p.agenda?.filter((i) => i.status === "done").length ?? 0;
  return (
    <article aria-label={p.name} className="overflow-hidden rounded-2xl border border-line bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-4 bg-[#172b4d] p-5 text-white mid:px-7">
        <div><h2 className="text-2xl" style={{ color: "#fff" }}>{p.name}</h2><p className="text-[#c9d4e5]">{active ? "SOS sedang aktif" : !p.activity_shared ? "Waktu aktif tidak dibagikan" : p.last_active_at ? `Terakhir memakai aplikasi ${ago(p.last_active_at)}` : "Belum pernah aktif"}</p></div>
        <div className="on-dark flex flex-wrap gap-3">{p.phone && <a href={tel(p.phone)} className={buttonClass("white")}><Phone aria-hidden className="size-5" />Telepon</a>}<Button tone="white" busy={checkin.isPending} onClick={() => checkin.mutate()}>Tanya kabar</Button></div>
      </header>
      <div className="grid gap-7 p-5 mid:p-7">
        {check && <Note tone="warn"><p className="mb-3">{check.signal === "impact" ? "Ada gerakan yang tidak biasa" : "Belum ada aktivitas untuk beberapa waktu"} ({stamp(check.created_at)}). Kami belum bisa memastikan. Telepon dulu, lalu pilih hasilnya.</p><div className="flex flex-wrap gap-3"><Button tone="secondary" onClick={() => safety.mutate({ id: check.id, answer: "ok" })}>Sudah saya pastikan aman</Button><Button tone="danger" onClick={() => safety.mutate({ id: check.id, answer: "help" })}>Perlu bantuan, kirim SOS</Button></div></Note>}
        {!compact && <section><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg">Pengingat hari ini{p.agenda?.length && p.agenda[0].status ? <span className="font-normal text-muted">, {done} dari {p.agenda.length} sudah</span> : null}</h3>{p.can_propose && <Button tone="quiet" onClick={() => setPropose(true)}>Usulkan pengingat</Button>}</div>{p.agenda === null ? <Hidden /> : p.agenda.length ? <ul className="divide-y divide-line">{p.agenda.map((i) => <AgendaRow key={i.reminder_id + i.due_at} item={i} tz={p.timezone} />)}</ul> : <p className="text-muted">Tidak ada pengingat hari ini.</p>}</section>}
        {compact && p.can_propose && <Button tone="secondary" className="justify-self-start" onClick={() => setPropose(true)}>Usulkan pengingat</Button>}
        <div className="grid gap-7 mid:grid-cols-2">
          <section><h3 className="mb-2 text-lg">SOS terakhir</h3>{p.emergencies === null ? <p className="text-muted">Anda belum menjadi kontak darurat.</p> : p.emergencies.length ? <ul className="grid gap-2">{p.emergencies.map((e) => <li key={e.id} className="flex flex-wrap items-center gap-2">{stamp(e.created_at)}{e.is_drill && " (latihan)"} <Badge tone={e.status === "failed" ? "bad" : e.status === "unconfirmed" ? "warn" : "plain"}>{SOS[e.status]}</Badge></li>)}</ul> : <p className="text-muted">Belum pernah ada.</p>}</section>
          <section><h3 className="mb-2 text-lg">Perangkat</h3>{p.devices === null ? <Hidden /> : p.devices.length ? <ul className="grid gap-2">{p.devices.map((d) => <li key={d.id}>{d.name}{d.battery != null && `, baterai ${d.battery}%`} <Badge tone={d.status === "terpantau" ? "ok" : "warn"}>{d.status === "terpantau" ? "Terpantau" : "Tidak terpantau"}</Badge></li>)}</ul> : <p className="text-muted">Belum ada perangkat.</p>}</section>
          {!!p.safety?.length && <section className="mid:col-span-2"><h3 className="mb-2 text-lg">Kejadian keselamatan</h3><ul className="grid gap-1">{p.safety.map((s) => <li key={s.id}>{stamp(s.created_at)}: {s.resolution ?? "Belum terverifikasi"}</li>)}</ul></section>}
        </div>
      </div>
      <ReminderForm open={propose} onClose={() => setPropose(false)} forUser={{ id: p.id, name: p.name }} />
    </article>
  );
}

function Pair() {
  const [name, setName] = useState(""), [code, setCode] = useState<{ code: string; at: number } | null>(null), toast = useToast(), qc = useQueryClient();
  const make = useMutation({ mutationFn: () => api<{ code: string }>("/family/pairing", { body: { name } }), onSuccess: (r) => { setCode({ code: r.code, at: Date.now() + 900000 }); void qc.invalidateQueries({ queryKey: ["overview"] }); }, onError: (e) => toast(message(e), "bad") });
  if (code) return <div><ol className="grid list-decimal gap-2 pl-5"><li>Di ponsel orang tua, buka NEXA ACCESS.</li><li>Pilih <b>Masuk dengan kode</b>.</li><li>Ketik kode ini sebelum pukul {clock(new Date(code.at).toISOString())}.</li></ol><p data-testid="kode" className="my-6 text-center text-5xl font-extrabold tabular-nums tracking-widest">{code.code.slice(0, 3)} {code.code.slice(3)}</p><p className="text-muted">Setelah itu, biarkan {name} sendiri yang memilih apa yang boleh Anda lihat.</p></div>;
  return <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); make.mutate(); }}><p>Orang tua Anda tidak perlu membuat email atau kata sandi.</p><Input label="Nama panggilan" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: Ibu Sri" data-autofocus /><Button type="submit" busy={make.isPending}>Buat kode</Button></form>;
}
