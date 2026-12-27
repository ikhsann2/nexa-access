"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNotices } from "@/components/live";
import { Button, cx, Empty, Failed, LinkButton, message, Skeleton, Title, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { stamp } from "@/lib/format";
import { useMe } from "@/lib/session";

export default function Page() {
  const q = useNotices(), qc = useQueryClient(), me = useMe(), toast = useToast(), [perm, setPerm] = useState("granted"), [replied, setReplied] = useState<string[]>([]);
  useEffect(() => { if (typeof Notification !== "undefined") setPerm(Notification.permission); }, []);
  const unread = q.data?.unread ?? 0;
  return (
    <div className="mx-auto max-w-3xl">
      <Title action={unread > 0 && <Button tone="secondary" onClick={async () => { await api("/notifications/read", { method: "POST" }); void qc.invalidateQueries({ queryKey: ["notices"] }); }}>Tandai semua sudah dibaca</Button>}>Notifikasi</Title>
      {perm === "default" && <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-soft p-5"><p className="max-w-[46ch] font-medium">Izinkan notifikasi browser agar SOS tetap terlihat saat tab ini tidak dibuka.</p><Button onClick={async () => setPerm(await Notification.requestPermission())}>Izinkan notifikasi</Button></div>}
      {q.isPending ? <Skeleton rows={5} /> : q.error ? <Failed error={q.error} retry={() => q.refetch()} /> : !q.data.items.length ? <Empty title="Belum ada notifikasi">Kabar dari keluarga dan pengingat akan muncul di sini.</Empty> :
        <ul className="divide-y divide-line">{q.data.items.map((n) => (
          <li key={n.id} className={cx("grid gap-1 border-l-4 py-4 pl-4", n.read_at ? "border-transparent" : "border-blue")}><p className="text-lg font-semibold">{!n.read_at && <span className="sr-only">Belum dibaca. </span>}{n.title}</p><p>{n.body.replace(/https:\S+/, "tautan ada di layar SOS")}</p><p className="text-sm text-muted">{stamp(n.created_at)}</p>
            {n.kind === "checkin" && !replied.includes(n.id) && <div className="mt-2 flex flex-wrap gap-3"><Button onClick={async () => { try { await api("/family/check-in/reply", { body: { user_id: n.data.from } }); setReplied([...replied, n.id]); toast("Balasan dikirim"); } catch (e) { toast(message(e), "bad"); } }}>Saya baik</Button><LinkButton tone="danger" href="/darurat">Saya butuh bantuan</LinkButton></div>}
            {n.kind === "proposal" && me.role === "user" && <LinkButton tone="secondary" href="/aktivitas" className="mt-2 justify-self-start">Lihat usulan</LinkButton>}</li>))}</ul>}
    </div>
  );
}
