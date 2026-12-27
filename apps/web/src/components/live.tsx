"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, getToken } from "@/lib/api";
import { tel } from "@/lib/format";
import { useMe } from "@/lib/session";
import type { Notice, Sos } from "@/lib/types";
import { Badge, Button, buttonClass, Dialog, message, useToast } from "./ui";

export type NoticeList = { items: Notice[]; total: number; unread: number };
export const useNotices = () => useQuery({ queryKey: ["notices"], queryFn: () => api<NoticeList>("/notifications?limit=30"), refetchInterval: 10000, refetchIntervalInBackground: true });

/** Koneksi real-time. Bila terputus, data tetap ditarik berkala. */
function useSocket() {
  const qc = useQueryClient();
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_WS_URL === "off") return;
    let ws: WebSocket | null = null, stop = false, wait = 1000, timer: ReturnType<typeof setTimeout>;
    const open = () => {
      const t = getToken();
      if (!t || stop) return;
      ws = new WebSocket(`${process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8000"}/api/v1/ws`);
      ws.onopen = () => ws!.send(getToken() ?? "");
      ws.onmessage = (m) => {
        const e = JSON.parse(m.data).event as string;
        if (e === "ready") wait = 1000;
        if (e === "notification") { qc.invalidateQueries({ queryKey: ["notices"] }); qc.invalidateQueries({ queryKey: ["today"] }); qc.invalidateQueries({ queryKey: ["overview"] }); }
        if (e === "sos") qc.invalidateQueries({ queryKey: ["sos"] });
        if (e === "family") qc.invalidateQueries({ queryKey: ["overview"] });
      };
      ws.onclose = () => { if (!stop) { timer = setTimeout(open, wait); wait = Math.min(wait * 2, 30000); } };
    };
    open();
    return () => { stop = true; clearTimeout(timer); ws?.close(); };
  }, [qc]);
}

export function Live() {
  useSocket();
  const me = useMe(), qc = useQueryClient(), toast = useToast(), router = useRouter(), path = usePathname();
  const { data } = useNotices();
  const seen = useRef<Set<string> | null>(null);
  const [handled, setHandled] = useState<string[]>([]);

  useEffect(() => {
    if (!data) return;
    const first = !seen.current;
    seen.current ??= new Set();
    for (const n of data.items) {
      if (seen.current.has(n.id)) continue;
      // "Terkirim" untuk SOS hanya dilaporkan bila notifikasinya memang bisa dilihat penerima.
      const system = typeof Notification !== "undefined" && Notification.permission === "granted";
      const visible = document.visibilityState === "visible";
      if (n.kind === "sos" && !visible && !system) continue;
      seen.current.add(n.id);
      if (!first && system && !visible) new Notification(n.title, { body: n.kind === "sos" ? n.body : "Buka NEXA ACCESS untuk melihatnya.", tag: n.id });
      if (!n.received_at) void api(`/notifications/${n.id}/received`, { method: "POST" }).catch(() => seen.current?.delete(n.id));
      if (!first && n.kind !== "sos" && !n.read_at) toast(n.title);
    }
  }, [data, toast]);
  useEffect(() => { const f = () => document.visibilityState === "visible" && qc.invalidateQueries({ queryKey: ["notices"] }); document.addEventListener("visibilitychange", f); return () => document.removeEventListener("visibilitychange", f); }, [qc]);

  const call = data?.items.find((n) => n.kind === "sos" && Date.now() - Date.parse(n.created_at) < 3600_000 && !handled.includes(n.data.event_id));
  const ask = me.role === "user" ? data?.items.find((n) => n.kind === "safety_ask" && Date.now() - Date.parse(n.created_at) < 3600_000 && !handled.includes(n.data.safety_id) && !n.read_at) : undefined;
  if (call) return <Incoming key={call.data.event_id} notice={call} done={() => setHandled((h) => [...h, call.data.event_id])} />;
  if (ask) return (
    <Dialog open urgent title={ask.title}>
      <p className="mb-5 text-lg">{ask.body}</p>
      <div className="grid gap-3">
        {(["ok", "help"] as const).map((answer) => (
          <Button key={answer} big tone={answer === "ok" ? "primary" : "danger"} onClick={async () => {
            try { await api(`/safety/events/${ask.data.safety_id}/respond`, { body: { answer } }); setHandled((h) => [...h, ask.data.safety_id]); if (answer === "help") router.push("/darurat"); }
            catch (e) { toast(message(e), "bad"); if (path) setHandled((h) => [...h, ask.data.safety_id]); }
          }}>{answer === "ok" ? "Saya baik" : "Saya butuh bantuan"}</Button>
        ))}
      </div>
    </Dialog>
  );
  return null;
}

/** Layar yang muncul di perangkat keluarga saat SOS diterima. */
function Incoming({ notice, done }: { notice: Notice; done: () => void }) {
  const toast = useToast(), qc = useQueryClient();
  const id = notice.data.event_id;
  const { data: e, isError } = useQuery({ queryKey: ["sos", id], queryFn: () => api<Sos>(`/emergency/events/${id}`), refetchInterval: 5000 });
  const over = e && ["closed", "cancelled"].includes(e.status);
  useEffect(() => { if (isError || (over && e && Date.now() - Date.parse(e.closed_at ?? "") > 60000)) done(); }, [isError, over, e, done]);
  const act = async (verb: "acknowledge" | "close") => { try { qc.setQueryData(["sos", id], await api(`/emergency/events/${id}/${verb}`, { method: "POST" })); } catch (x) { toast(message(x), "bad"); } };
  return (
    <Dialog open urgent title={notice.title}>
      {!e ? <p role="status">Memuat rincian…</p> : (
        <div className="grid gap-5">
          {e.is_drill && <Badge tone="info">Ini latihan, bukan keadaan nyata</Badge>}
          <p className="text-lg">{over ? (e.status === "cancelled" ? `${e.user_name} membatalkan SOS.` : "SOS sudah ditutup.") : e.status === "acknowledged" ? `${e.responder} sedang menangani.` : `${e.user_name} meminta bantuan. Telepon dulu, lalu beri tahu yang lain bahwa Anda menanganinya.`}</p>
          {e.location ? <a className={buttonClass("secondary")} target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${e.location.lat},${e.location.lng}`}>Lihat lokasi terakhir</a> : <p className="text-muted">Lokasi tidak tersedia atau tidak dibagikan.</p>}
          {!over && e.user_phone && <a className={buttonClass("danger", true)} href={tel(e.user_phone)}>Telepon {e.user_name}</a>}
          {!over && e.status !== "acknowledged" && <Button big onClick={() => act("acknowledge")}>Saya tangani</Button>}
          {!over && e.status === "acknowledged" && <Button big onClick={() => act("close")}>Sudah aman, tutup SOS</Button>}
          {(over || e.status === "acknowledged") && <Button tone="secondary" onClick={done}>Sembunyikan layar ini</Button>}
        </div>
      )}
    </Dialog>
  );
}
