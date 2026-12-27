"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Badge, type BadgeTone, Button, cx, Failed, Input, LinkButton, message, Note, Pager, Panel, Skeleton, Switch, Title, useToast } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { stamp } from "@/lib/format";
import { useGuard } from "@/lib/session";
import type { Page as P } from "@/lib/types";

const TABS = { ringkasan: "Ringkasan", pengguna: "Pengguna", perangkat: "Perangkat", agent: "Agent AI", audit: "Audit", keamanan: "Keamanan", kesalahan: "Kesalahan", pesan: "Pesan masuk" };
type Tab = keyof typeof TABS;
type Row = Record<string, any>;
export default function Page() { return useGuard(["admin"]) ? <Admin /> : null; }

function Admin() {
  const [tab, setTab] = useState<Tab>("ringkasan");
  const o = useQuery({ queryKey: ["admin", "overview"], queryFn: () => api<Row>("/admin/overview"), refetchInterval: 15000 });
  if (o.error instanceof ApiError && o.error.code === "mfa_required") return <><Title>Admin</Title><Note tone="warn">Aktifkan verifikasi dua langkah sebelum membuka halaman admin. <LinkButton tone="secondary" className="mt-3" href="/pengaturan">Buka Pengaturan</LinkButton></Note></>;
  return (
    <div>
      <Title>Admin</Title>
      <div role="tablist" aria-label="Bagian admin" className="mb-6 flex gap-1 overflow-x-auto border-b border-line" onKeyDown={(e) => { const k = Object.keys(TABS) as Tab[], d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { const n = k[(k.indexOf(tab) + d + k.length) % k.length]; setTab(n); document.getElementById(`t-${n}`)?.focus(); } }}>
        {(Object.entries(TABS) as [Tab, string][]).map(([k, l]) => <button key={k} id={`t-${k}`} role="tab" type="button" aria-selected={tab === k} aria-controls="panel" tabIndex={tab === k ? 0 : -1} onClick={() => setTab(k)} className={cx("min-h-12 whitespace-nowrap border-b-4 px-4 font-semibold", tab === k ? "border-blue text-blue-dark" : "border-transparent text-muted hover:text-ink")}>{l}</button>)}
      </div>
      <div id="panel" role="tabpanel" aria-labelledby={`t-${tab}`}>
        {o.isPending ? <Skeleton /> : o.error ? <Failed error={o.error} retry={() => o.refetch()} /> : tab === "ringkasan" ? <Overview d={o.data} /> : tab === "pengguna" ? <Users /> : tab === "agent" ? <Agents /> :
          tab === "perangkat" ? <Table path="/admin/devices" cols={{ Jenis: (r) => (r.kind === "phone" ? "Ponsel" : "Sensor"), Platform: (r) => r.platform ?? "", Baterai: (r) => (r.battery == null ? "" : `${r.battery}%`), "Terakhir terhubung": (r) => r.last_seen_at && stamp(r.last_seen_at) }} /> :
          tab === "audit" ? <Table path="/audit/logs" cols={{ Waktu: (r) => stamp(r.created_at), Tindakan: (r) => r.action, Rincian: (r) => Object.entries(r.detail).map(([k, v]) => `${k}: ${v}`).join(", ") }} /> :
          tab === "keamanan" ? <Table path="/admin/security" cols={{ Waktu: (r) => stamp(r.created_at), Kejadian: (r) => r.kind, "Alamat IP": (r) => r.ip ?? "" }} /> :
          tab === "kesalahan" ? <Table path="/admin/errors" cols={{ Waktu: (r) => stamp(r.created_at), Sumber: (r) => r.source, Pesan: (r) => r.message }} /> :
          <Table path="/admin/support" cols={{ Waktu: (r) => stamp(r.created_at), Nama: (r) => r.name, Email: (r) => r.email, Pesan: (r) => r.message }} />}
      </div>
    </div>
  );
}

function Overview({ d }: { d: Row }) {
  const role: Row = { user: "Pengguna utama", family: "Keluarga", caregiver: "Pendamping", admin: "Admin" };
  return (
    <div className="grid gap-6">
      {d.sos_open > 0 && <Note tone="bad">{d.sos_open} SOS nyata belum ditanggapi.</Note>}
      <dl className="grid grid-cols-2 gap-x-8 gap-y-5 mid:grid-cols-4">{Object.entries({ ...Object.fromEntries(Object.entries(d.users as Row).map(([k, v]) => [role[k], v])), "Aktif 24 jam": d.active_24h, Perangkat: d.devices, "SOS gagal 24 jam": d.sos_failed_24h, "Kesalahan 24 jam": d.errors_24h }).map(([k, v]) => <div key={k} className="border-l-4 border-line pl-4"><dt className="text-muted">{k}</dt><dd className="text-3xl font-bold tabular-nums text-navy">{v as number}</dd></div>)}</dl>
      <Panel title="Status integrasi"><ul className="divide-y divide-line">{d.integrations.map((i: Row) => <li key={i.name} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="font-semibold">{i.name}</p><p className="text-sm text-muted">{i.note}</p></div><Badge tone={i.active ? "ok" : "warn"}>{i.active ? "Aktif" : "Belum aktif"}</Badge></li>)}</ul></Panel>
    </div>
  );
}

function Table({ path, cols, extra, filter = "" }: { path: string; cols: Record<string, (r: Row) => React.ReactNode>; extra?: (r: Row) => React.ReactNode; filter?: string }) {
  const [offset, setOffset] = useState(0);
  const q = useQuery({ queryKey: ["admin", path, offset, filter], queryFn: () => api<P<Row>>(`${path}?limit=25&offset=${offset}${filter}`), placeholderData: (p) => p });
  if (q.isPending) return <Skeleton rows={6} />;
  if (q.error) return <Failed error={q.error} retry={() => q.refetch()} />;
  if (!q.data.items.length) return <p className="text-muted">Belum ada data.</p>;
  return <><div tabIndex={0} role="region" aria-label="Tabel data" className="overflow-x-auto rounded-xl border border-line bg-surface"><table className="w-full text-left"><thead><tr>{Object.keys(cols).map((c) => <th key={c} scope="col" className="whitespace-nowrap border-b border-line px-4 py-3">{c}</th>)}{extra && <th scope="col" className="border-b border-line px-4"><span className="sr-only">Tindakan</span></th>}</tr></thead><tbody>{q.data.items.map((r) => <tr key={r.id} className="border-b border-line last:border-0">{Object.entries(cols).map(([k, f]) => <td key={k} className="max-w-md px-4 py-3 align-top [overflow-wrap:anywhere]">{f(r)}</td>)}{extra && <td className="px-4 py-2 text-right">{extra(r)}</td>}</tr>)}</tbody></table></div><Pager total={q.data.total} limit={25} offset={offset} onChange={setOffset} /></>;
}

function Users() {
  const [text, setText] = useState(""), [find, setFind] = useState(""), qc = useQueryClient(), toast = useToast();
  const act = useMutation({ mutationFn: ({ path, method, body }: { path: string; method: string; body: object }) => api(path, { method, body }), onSuccess: () => { void qc.invalidateQueries({ queryKey: ["admin"] }); toast("Perubahan disimpan"); }, onError: (e) => toast(message(e), "bad") });
  return (
    <div className="grid gap-5">
      <form role="search" className="grid gap-3 mid:grid-cols-[1fr_auto] mid:items-end" onSubmit={(e) => { e.preventDefault(); setFind(text); }}><Input label="Cari nama atau email" type="search" value={text} onChange={(e) => setText(e.target.value)} /><Button type="submit" tone="secondary">Cari</Button></form>
      <Table key={find} path="/admin/users" filter={find ? `&q=${encodeURIComponent(find)}` : ""} cols={{ Nama: (r) => r.name, Email: (r) => r.email ?? "Tanpa email", Peran: (r) => r.role, Paket: (r) => <select aria-label={`Paket ${r.name}`} value={r.plan} onChange={(e) => act.mutate({ path: `/admin/users/${r.id}/plan`, method: "PUT", body: { plan: e.target.value } })} className="min-h-11 rounded-lg border border-edge bg-surface px-2">{["free", "personal", "family", "organization"].map((p) => <option key={p}>{p}</option>)}</select>, Status: (r) => <Badge tone={r.is_active ? "ok" : "bad"}>{r.is_active ? "Aktif" : "Nonaktif"}</Badge> }}
        extra={(r) => r.role !== "admin" && <Button tone={r.is_active ? "dangerQuiet" : "quiet"} onClick={() => (!r.is_active || confirm(`Nonaktifkan ${r.name}? SOS dari akun ini ikut berhenti.`)) && act.mutate({ path: `/admin/users/${r.id}`, method: "PATCH", body: { is_active: !r.is_active } })}>{r.is_active ? "Nonaktifkan" : "Aktifkan"}</Button>} />
    </div>
  );
}

const ACT: Record<string, [BadgeTone, string]> = { executed: ["ok", "Dijalankan"], proposed: ["info", "Menunggu"], rejected: ["plain", "Ditolak"], blocked: ["bad", "Diblokir"], failed: ["warn", "Gagal"] };
function Agents() {
  const qc = useQueryClient(), toast = useToast(), q = useQuery({ queryKey: ["admin", "agents"], queryFn: () => api<Row[]>("/admin/agents") });
  const flip = useMutation({ mutationFn: ({ agent, tool, enabled }: { agent: string; tool: string; enabled: boolean }) => api(`/admin/agents/${agent}`, { method: "PATCH", body: { tool, enabled } }), onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin"] }), onError: (e) => toast(message(e), "bad") });
  return (
    <div className="grid gap-6">
      {q.isPending ? <Skeleton /> : q.error ? <Failed error={q.error} /> : <Panel title="Agent dan batas kewenangannya"><p className="mb-3 text-muted">Menghentikan agent tidak mematikan SOS dan alarm pengingat.</p><div className="divide-y divide-line">{q.data.map((a) => (
        <section key={a.agent} aria-label={a.name} className="py-3"><Switch label={a.name} hint={a.duty + (a.locked ? ". Selalu aktif demi keselamatan." : "")} checked={a.enabled} disabled={a.locked || flip.isPending} onChange={(v) => flip.mutate({ agent: a.agent, tool: "*", enabled: v })} />
          {!!a.tools.length && <ul className="mb-2 grid gap-1 pl-4">{a.tools.map((t: Row) => <li key={t.name} className="flex flex-wrap items-center gap-2"><code className="text-sm">{t.name}</code><Badge tone={t.risk === "low" ? "plain" : t.risk === "medium" ? "info" : "warn"}>{t.approval ? "Perlu persetujuan" : "Otomatis"}</Badge>{!a.locked && <Button tone="quiet" className="text-sm" disabled={!a.enabled} onClick={() => flip.mutate({ agent: a.agent, tool: t.name, enabled: !t.enabled })}>{t.enabled ? "Matikan" : "Nyalakan"}</Button>}</li>)}</ul>}
          {!!Object.keys(a.actions_7d).length && <p className="pl-4 text-sm text-muted">7 hari terakhir: {Object.entries(a.actions_7d).map(([k, v]) => `${v} ${ACT[k]?.[1].toLowerCase() ?? k}`).join(", ")}</p>}</section>))}</div></Panel>}
      <section><h2 className="mb-1 text-xl">Riwayat tindakan</h2><p className="mb-4 text-muted">Hanya metadata. Isi percakapan dan pengingat tidak terlihat oleh admin.</p><Table path="/admin/actions" cols={{ Waktu: (r) => stamp(r.created_at), Agent: (r) => r.agent, Alat: (r) => r.tool, Status: (r) => <Badge tone={ACT[r.status]?.[0]}>{ACT[r.status]?.[1] ?? r.status}</Badge>, Dasar: (r) => r.basis }} /></section>
    </div>
  );
}
