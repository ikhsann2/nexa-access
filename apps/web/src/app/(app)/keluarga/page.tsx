"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Phone, Plus, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Badge, Button, buttonClass, Dialog, Empty, Failed, Input, message, Panel, Select, Skeleton, Switch, Title, useToast } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { tel } from "@/lib/format";
import { useGuard } from "@/lib/session";
import type { Contact, Member } from "@/lib/types";

export default function Page() { return useGuard(["user"]) ? <Suspense><Family /></Suspense> : null; }
function Family() {
  const qc = useQueryClient(), toast = useToast();
  const [form, setForm] = useState<Contact | "new" | null>(useSearchParams().get("kontak") ? "new" : null), [invite, setInvite] = useState(false);
  const members = useQuery({ queryKey: ["members"], queryFn: () => api<Member[]>("/family/members") });
  const contacts = useQuery({ queryKey: ["contacts"], queryFn: () => api<Contact[]>("/emergency/contacts") });
  const scopes = useQuery({ queryKey: ["scopes"], queryFn: () => api<Record<string, string>>("/family/scopes"), staleTime: Infinity });
  const refresh = () => ["members", "contacts", "ready", "consents"].forEach((k) => void qc.invalidateQueries({ queryKey: [k] }));
  const fail = (e: unknown) => toast(message(e), "bad");
  const permit = useMutation({ mutationFn: ({ m, s, v }: { m: Member; s: string; v: boolean }) => api<Member[]>(`/family/members/${m.id}/permissions`, { method: "PATCH", body: { scopes: { [s]: v } } }), onSuccess: (d) => qc.setQueryData(["members"], d), onError: fail });
  const remove = useMutation({ mutationFn: (path: string) => api(path, { method: "DELETE" }), onSuccess: () => { refresh(); toast("Dihapus"); }, onError: fail });
  return (
    <div className="grid gap-6">
      <Title sub="Anda yang menentukan siapa boleh melihat apa. Semua izin mati sampai Anda menyalakannya.">Keluarga</Title>
      <Panel title="Kontak darurat" action={<Button onClick={() => setForm("new")}><Plus aria-hidden />Tambah kontak</Button>}>
        {contacts.isPending ? <Skeleton /> : contacts.error ? <Failed error={contacts.error} retry={() => contacts.refetch()} /> : contacts.data.length ? <ul className="divide-y divide-line">{contacts.data.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="text-lg font-semibold">{c.name}{c.relation && <span className="font-normal text-muted">, {c.relation}</span>}</p><p className="mb-1 text-muted">{c.phone}</p>{c.verified ? <Badge tone="ok">Sudah pernah menanggapi</Badge> : <Badge tone="warn">Belum diuji</Badge>} {c.linked_user_id && <Badge tone="info">Memakai aplikasi</Badge>}</div>
            <div className="flex gap-1"><a href={tel(c.phone)} aria-label={`Telepon ${c.name}`} className={buttonClass("quiet")}><Phone aria-hidden className="size-5" /></a><Button tone="quiet" aria-label={`Ubah ${c.name}`} onClick={() => setForm(c)}><Pencil aria-hidden className="size-5" /></Button><Button tone="dangerQuiet" aria-label={`Hapus ${c.name}`} onClick={() => confirm(`Hapus kontak ${c.name}?`) && remove.mutate(`/emergency/contacts/${c.id}`)}><Trash2 aria-hidden className="size-5" /></Button></div></li>))}</ul>
          : <Empty title="Belum ada kontak darurat">Tambahkan orang yang akan dikabari saat Anda menekan SOS. Disarankan tiga orang.</Empty>}
      </Panel>
      <Panel title="Siapa melihat data saya" action={<Button tone="secondary" onClick={() => setInvite(true)}>Undang orang</Button>}>
        {members.isPending ? <Skeleton /> : members.error ? <Failed error={members.error} retry={() => members.refetch()} /> : members.data.length ? <div className="grid gap-8">{members.data.map((m) => (
          <section key={m.id} aria-label={m.name}><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-xl">{m.name}</h3><p className="text-muted">{m.role === "caregiver" ? "Pendamping" : "Keluarga"}{m.ends_on && `, sampai ${m.ends_on.split("-").reverse().join("-")}`}. {Object.values(m.scopes).some(Boolean) ? `Melihat ${Object.values(m.scopes).filter(Boolean).length} jenis data.` : "Belum melihat data apa pun."}</p></div>
            <div className="flex flex-wrap gap-2">{!m.is_contact && <Button tone="secondary" onClick={() => setForm({ id: "", name: m.name, phone: m.phone ?? "", relation: null, email: null, linked_user_id: m.id, priority: 1, verified: false })}>Jadikan kontak SOS</Button>}<Button tone="dangerQuiet" onClick={() => confirm(`Keluarkan ${m.name}? Semua izinnya dicabut.`) && remove.mutate(`/family/members/${m.id}`)}>Keluarkan</Button></div></div>
            <div className="mt-2 divide-y divide-line">{Object.entries(scopes.data ?? {}).map(([s, l]) => <Switch key={s} label={l.replace(/\bsaya\b/g, "Anda")} checked={m.scopes[s]} disabled={permit.isPending} onChange={(v) => permit.mutate({ m, s, v })} />)}</div></section>))}</div>
          : <Empty title="Belum ada yang bergabung">Undang keluarga atau pendamping. Bergabung tidak otomatis membuka data Anda.</Empty>}
      </Panel>
      <Dialog open={!!form} onClose={() => setForm(null)} title={form && form !== "new" && form.id ? "Ubah kontak" : "Kontak darurat baru"}>{form && <ContactForm key={form === "new" ? "new" : form.id + form.name} c={form === "new" ? null : form} members={members.data ?? []} done={() => { setForm(null); refresh(); }} />}</Dialog>
      <Dialog open={invite} onClose={() => setInvite(false)} title="Undang orang"><Invite /></Dialog>
    </div>
  );
}

function ContactForm({ c, members, done }: { c: Contact | null; members: Member[]; done: () => void }) {
  const toast = useToast();
  const [v, set] = useState({ name: c?.name ?? "", relation: c?.relation ?? "", phone: c?.phone ?? "", email: c?.email ?? "", linked_user_id: c?.linked_user_id ?? "", priority: c?.priority ?? 1 });
  const up = (p: Partial<typeof v>) => set((o) => ({ ...o, ...p }));
  const save = useMutation({ mutationFn: () => api(c?.id ? `/emergency/contacts/${c.id}` : "/emergency/contacts", { method: c?.id ? "PUT" : "POST", body: { ...v, phone: v.phone.replace(/[^\d+]/g, ""), relation: v.relation || null, email: v.email || null, linked_user_id: v.linked_user_id || null } }), onSuccess: () => { toast("Kontak disimpan"); done(); } });
  const err = save.error instanceof ApiError ? save.error.fields : {};
  return (
    <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <Input label="Nama" required maxLength={100} value={v.name} onChange={(e) => up({ name: e.target.value })} data-autofocus />
      <Input label="Nomor telepon" type="tel" required value={v.phone} onChange={(e) => up({ phone: e.target.value })} hint="Contoh: +628123456789" error={err.phone && "Nomor belum benar. Contoh: +628123456789"} />
      <Input label="Hubungan (boleh kosong)" value={v.relation} onChange={(e) => up({ relation: e.target.value })} placeholder="Anak, tetangga" />
      <Select label="Memakai aplikasi NEXA?" value={v.linked_user_id} onChange={(e) => up({ linked_user_id: e.target.value })} hint="Kontak dengan aplikasi menerima SOS langsung di layarnya."><option value="">Tidak, hanya telepon</option>{members.map((m) => <option key={m.id} value={m.id}>Ya, {m.name}</option>)}</Select>
      <Input label="Email (boleh kosong)" type="email" value={v.email} onChange={(e) => up({ email: e.target.value })} error={err.email && "Email belum benar"} />
      {save.error && <p role="alert" className="font-medium text-danger-dark">{message(save.error)}</p>}
      <Button type="submit" big busy={save.isPending}>Simpan kontak</Button>
    </form>
  );
}

function Invite() {
  const toast = useToast(), [role, setRole] = useState("family"), [ends, setEnds] = useState(""), [link, setLink] = useState<string | null>(null);
  const make = useMutation({ mutationFn: () => api<{ path: string }>("/family/invite", { body: { role, ends_on: role === "caregiver" && ends ? ends : null } }), onSuccess: (r) => setLink(location.origin + r.path), onError: (e) => toast(message(e), "bad") });
  if (link) return <div className="grid gap-4"><p>Kirim tautan ini ke orang yang Anda undang. Berlaku 3 hari dan hanya untuk satu orang.</p><p className="rounded-lg bg-ground p-4 [overflow-wrap:anywhere]">{link}</p><Button data-autofocus onClick={() => navigator.clipboard.writeText(link).then(() => toast("Tautan disalin"), () => toast("Salin manual tautan di atas", "bad"))}>Salin tautan</Button></div>;
  return (
    <div className="grid gap-5">
      <Select label="Sebagai" value={role} onChange={(e) => setRole(e.target.value)}><option value="family">Keluarga</option><option value="caregiver">Pendamping</option></Select>
      {role === "caregiver" && <Input label="Akses berakhir pada (boleh kosong)" type="date" value={ends} onChange={(e) => setEnds(e.target.value)} />}
      <Button busy={make.isPending} onClick={() => make.mutate()}>Buat undangan</Button>
    </div>
  );
}
