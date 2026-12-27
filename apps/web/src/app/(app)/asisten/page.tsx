"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Phone, Send, Volume2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { useConsent } from "@/components/consent";
import { Button, buttonClass, cx, Dialog, Empty, inputClass, message, Note, Title, useToast } from "@/components/ui";
import { HandsFree, type Talk, TalkButton, useClientActions, useSpeak } from "@/components/voice";
import { api } from "@/lib/api";
import { stamp, tel } from "@/lib/format";
import { useGuard } from "@/lib/session";
import type { Action, ClientAction, Reply } from "@/lib/types";

type Turn = { id: number | string; who: "user" | "assistant"; text: string; actions?: Action[]; calls?: Extract<ClientAction, { type: "call" }>[] };
type Status = { llm: boolean; llm_enabled: boolean; consent: boolean };
const TRY = ["Apa jadwal saya hari ini?", "Ingatkan saya minum obat setiap hari jam 8 pagi", "Perbesar huruf"];
export default function Page() { return useGuard(["user"]) ? <Suspense><Chat /></Suspense> : null; }

function Chat() {
  const qc = useQueryClient(), toast = useToast(), say = useSpeak(), act = useClientActions(), consent = useConsent();
  const said = useSearchParams().get("ucapan");
  const [turns, setTurns] = useState<Turn[]>([]), [text, setText] = useState(""), [session, setSession] = useState<string | null>(null), [history, setHistory] = useState(false);
  const n = useRef(0), end = useRef<HTMLDivElement>(null), used = useRef<string | null>(null);
  const talk = useRef<Talk>(null), [chain, setChain] = useState(false), chained = useRef(false), spoken = useRef(false);
  chained.current = chain;
  const status = useQuery({ queryKey: ["ai"], queryFn: () => api<Status>("/assistant/status") });
  const active = status.data?.llm && status.data.llm_enabled && status.data.consent;

  const send = useMutation({
    mutationFn: (t: string) => api<Reply>("/assistant/message", { body: { text: t, session_id: session }, timeout: 90000 }),
    onMutate: (t) => { setTurns((l) => [...l, { id: ++n.current, who: "user", text: t }]); setText(""); },
    onSuccess: (r) => {
      setSession(r.session_id);
      setTurns((l) => [...l, { id: ++n.current, who: "assistant", text: r.answer, actions: r.actions, calls: r.client_actions.filter((a) => a.type === "call") }]);
      const wait = r.actions.some((a) => a.status === "proposed") || r.client_actions.length > 0;
      // Mikrofon tidak dinyalakan lagi saat menunggu keputusan pengguna atau saat berpindah halaman.
      void say(r.answer).then(() => { if (chained.current && spoken.current && !wait) talk.current?.listen(); });
      act(r.client_actions);
    },
    onError: (e) => setTurns((l) => [...l, { id: ++n.current, who: "assistant", text: message(e) }]),
  });
  const ask = send.mutate;
  useEffect(() => { if (said && used.current !== said) { used.current = said; window.history.replaceState(null, "", "/asisten"); ask(said); } }, [said, ask]);
  useEffect(() => { void end.current?.scrollIntoView({ block: "end" }); }, [turns, send.isPending]);

  const decide = useMutation({
    mutationFn: ({ a, ok }: { a: Action; ok: boolean }) => api<Action & { client_action: ClientAction | null }>(`/agents/actions/${a.id}/${ok ? "approve" : "reject"}`, { method: "POST" }),
    onSuccess: (r) => {
      setTurns((l) => l.map((t) => (t.actions?.some((x) => x.id === r.id) ? { ...t, actions: t.actions.map((x) => (x.id === r.id ? r : x)), calls: r.client_action?.type === "call" ? [r.client_action] : t.calls } : t)));
      say(r.result ?? ""); act([r.client_action]);
      for (const k of ["today", "reminders"]) void qc.invalidateQueries({ queryKey: [k] });
    },
    onError: (e) => toast(message(e), "bad"),
  });

  return (
    <div className="mx-auto max-w-3xl">
      <Title action={<Button tone="secondary" onClick={() => setHistory(true)}>Riwayat</Button>}>Asisten</Title>
      {status.data && !active && (
        <div className="mb-6"><Note tone="warn">{!status.data.llm ? "Mode perintah: layanan AI percakapan belum diaktifkan. NEXA hanya mengenali perintah tertentu." : !status.data.llm_enabled ? "Asisten AI sedang dihentikan administrator. NEXA hanya mengenali perintah tertentu." : (
          <div className="flex flex-wrap items-center justify-between gap-3"><span>Mode perintah. Untuk percakapan bebas, izinkan layanan AI luar.</span><Button tone="secondary" onClick={async () => { if (await consent.need("ai_processing")) void qc.invalidateQueries({ queryKey: ["ai"] }); }}>Atur izin</Button></div>)}</Note></div>
      )}
      {!turns.length && <Empty title="Tekan tombol bicara, atau coba salah satu ini"><ul className="mt-1 grid justify-items-start gap-2">{TRY.map((t) => <li key={t}><button type="button" onClick={() => ask(t)} className="min-h-12 rounded-lg px-4 text-left font-semibold text-blue-dark ring-1 ring-inset ring-line hover:bg-soft">{t}</button></li>)}</ul></Empty>}
      <ol aria-live="polite" aria-label="Percakapan" className="grid gap-5">
        <AnimatePresence initial={false}>{turns.map((t) => (
          <motion.li key={t.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cx("max-w-[88%] text-lg", t.who === "user" ? "justify-self-end rounded-2xl rounded-br-sm bg-soft px-5 py-3 text-deep" : "justify-self-start")}>
            <span className="sr-only">{t.who === "user" ? "Anda: " : "NEXA: "}</span><p className="whitespace-pre-line">{t.text}</p>
            {t.actions?.filter((a) => a.status === "proposed" || ["executed", "rejected", "failed"].includes(a.status) && a.summary && a.result !== t.text).map((a) => (
              <div key={a.id} className="mt-3 rounded-xl border-2 border-blue bg-surface p-4">
                <p className="font-semibold">{a.status === "proposed" ? a.summary : a.result}</p>
                {a.status === "proposed" && <div className="mt-3 flex flex-wrap gap-3"><Button busy={decide.isPending} onClick={() => decide.mutate({ a, ok: true })}>Setuju</Button><Button tone="secondary" disabled={decide.isPending} onClick={() => decide.mutate({ a, ok: false })}>Batal</Button></div>}
              </div>
            ))}
            {t.calls?.map((c) => <a key={c.phone} href={tel(c.phone)} className={cx(buttonClass("secondary"), "mt-3")}><Phone aria-hidden className="size-5" />Telepon {c.name}</a>)}
            {t.who === "assistant" && <button type="button" onClick={() => say(t.text, true)} className="mt-1 flex min-h-11 items-center gap-2 text-base font-semibold text-blue-dark"><Volume2 aria-hidden className="size-5" />Bacakan</button>}
          </motion.li>
        ))}</AnimatePresence>
        {send.isPending && <li role="status" className="flex items-center gap-3 text-muted"><span aria-hidden className="flex gap-1">{[0, 1, 2].map((i) => <motion.span key={i} className="size-2.5 rounded-full bg-blue" animate={{ opacity: [0.25, 1, 0.25] }} transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }} />)}</span>NEXA sedang memeriksa…</li>}
      </ol>
      <div className="mt-8 grid gap-4 rounded-2xl border border-line bg-surface p-4">
        <TalkButton ref={talk} onText={(t) => { spoken.current = true; ask(t); }} busy={send.isPending} />
        <HandsFree on={chain} set={setChain} />
        <form className="flex gap-3" onSubmit={(e) => { e.preventDefault(); if (text.trim() && !send.isPending) { spoken.current = false; ask(text.trim()); } }}>
          <input aria-label="Ketik pesan" className={inputClass} placeholder="Atau ketik di sini" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" disabled={!text.trim() || send.isPending} aria-label="Kirim"><Send aria-hidden /></Button>
        </form>
      </div>
      <div ref={end} />
      <p className="mt-4 text-sm text-muted">NEXA bisa keliru dan bukan pengganti dokter. Untuk keadaan darurat, tekan SOS.</p>
      <History open={history} onClose={() => setHistory(false)} pick={(id, t) => { setSession(id); setTurns(t); setHistory(false); }} />
      {consent.dialog}
    </div>
  );
}

function History({ open, onClose, pick }: { open: boolean; onClose: () => void; pick: (id: string, t: Turn[]) => void }) {
  const qc = useQueryClient(), toast = useToast();
  const q = useQuery({ queryKey: ["sessions"], queryFn: () => api<{ id: string; title: string; updated_at: string }[]>("/assistant/sessions"), enabled: open, staleTime: 0 });
  const load = async (id: string) => { try { const s = await api<{ messages: { id: string; role: Turn["who"]; content: string }[] }>(`/assistant/sessions/${id}`); pick(id, s.messages.map((m) => ({ id: m.id, who: m.role, text: m.content }))); } catch (e) { toast(message(e), "bad"); } };
  return (
    <Dialog open={open} onClose={onClose} title="Riwayat percakapan">
      {!q.data?.length ? <p className="text-muted">{q.isPending ? "Memuat…" : "Belum ada percakapan yang disimpan."}</p> : <>
        <ul className="max-h-[50vh] divide-y divide-line overflow-y-auto">{q.data.map((s) => <li key={s.id}><button type="button" onClick={() => load(s.id)} className="min-h-14 w-full py-3 text-left hover:bg-soft"><span className="block font-semibold">{s.title}</span><span className="text-sm text-muted">{stamp(s.updated_at)}</span></button></li>)}</ul>
        <Button tone="dangerQuiet" className="mt-4" onClick={async () => { if (!confirm("Hapus semua riwayat percakapan? Ini tidak dapat dibatalkan.")) return; await api("/assistant/sessions", { method: "DELETE" }); void qc.invalidateQueries({ queryKey: ["sessions"] }); toast("Riwayat dihapus"); }}>Hapus semua riwayat</Button>
      </>}
    </Dialog>
  );
}
