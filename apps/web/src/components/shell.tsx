"use client";
import { useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Bell, CalendarCheck, Camera, HeartHandshake, House, LogOut, MessageCircle, Settings, ShieldCheck, Siren, UsersRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { home, useGuard, useSession } from "@/lib/session";
import type { Role } from "@/lib/types";
import { Live, useNotices } from "./live";
import { Logo } from "./logo";
import { Button, cx, Skeleton } from "./ui";

const NAV: Record<Role, [string, string, typeof House][]> = {
  user: [["/beranda", "Beranda", House], ["/asisten", "Asisten", MessageCircle], ["/aktivitas", "Aktivitas", CalendarCheck], ["/keluarga", "Keluarga", UsersRound], ["/pengaturan", "Pengaturan", Settings]],
  family: [["/pantau", "Keluarga saya", HeartHandshake], ["/notifikasi", "Notifikasi", Bell], ["/pengaturan", "Pengaturan", Settings]],
  caregiver: [["/pantau", "Tugas hari ini", CalendarCheck], ["/notifikasi", "Notifikasi", Bell], ["/pengaturan", "Pengaturan", Settings]],
  admin: [["/admin", "Admin", ShieldCheck], ["/notifikasi", "Notifikasi", Bell], ["/pengaturan", "Pengaturan", Settings]],
};

export function Shell({ children }: { children: React.ReactNode }) {
  const ok = useGuard();
  if (!ok) return <main className="mx-auto max-w-2xl p-8"><Skeleton rows={4} /></main>;
  return <Inner>{children}</Inner>;
}

function Inner({ children }: { children: React.ReactNode }) {
  const { me, signOut } = useSession(), path = usePathname(), router = useRouter(), qc = useQueryClient();
  const unread = useNotices().data?.unread ?? 0;
  useEffect(() => { document.getElementById("isi")?.focus({ preventScroll: true }); }, [path]);
  if (!me) return null;
  const nav = NAV[me.role];
  const item = ([href, label, Icon]: (typeof nav)[number], bar: boolean) => {
    const on = path.startsWith(href), dot = href === "/notifikasi" && unread > 0;
    return (
      <Link key={href} href={href} aria-current={on ? "page" : undefined} className={cx("relative flex items-center font-semibold", bar ? "min-h-16 min-w-0 flex-1 flex-col justify-center gap-0.5 px-0.5 text-[min(.78rem,3.05vw)]" : "min-h-12 gap-3 rounded-lg px-3.5", on ? (bar ? "text-blue-dark" : "text-white") : bar ? "text-muted" : "text-[#c9d4e5] hover:text-white")}>
        {on && <motion.span layoutId={bar ? "bar" : "side"} transition={{ duration: 0.2 }} className={bar ? "absolute inset-x-3 top-0 h-1 rounded-b bg-blue" : "absolute inset-0 rounded-lg bg-[#2a3d5e]"} />}
        <Icon aria-hidden className="relative size-6 shrink-0" /><span className="relative max-w-full truncate">{label}{dot && <span className="ml-1">({unread})</span>}</span>
      </Link>
    );
  };
  const leave = async () => { await signOut(); qc.clear(); router.replace("/masuk"); };
  return (
    <div className="wide:grid wide:min-h-screen wide:grid-cols-[15.5rem_minmax(0,1fr)]">
      <a href="#isi" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:p-4">Langsung ke isi</a>
      <aside className="on-dark hidden bg-[#101828] p-4 wide:sticky wide:top-0 wide:flex wide:h-screen wide:flex-col">
        <Link href={home(me)} className="mb-8 px-2 py-2"><Logo light /></Link>
        <nav aria-label="Menu utama" className="grid gap-1">{nav.map((n) => item(n, false))}</nav>
        <div className="mt-auto border-t border-[#33425c] pt-4 text-[#c9d4e5]"><p className="truncate px-3.5 font-semibold text-white">{me.full_name}</p><button type="button" onClick={leave} className="mt-1 flex min-h-12 w-full items-center gap-3 rounded-lg px-3.5 font-semibold hover:text-white"><LogOut aria-hidden className="size-5" />Keluar</button></div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex min-h-18 flex-wrap items-center justify-between gap-3 border-b border-line bg-ground px-4 py-2.5 wide:static wide:justify-end wide:border-0 wide:px-10 wide:pt-6">
          <Link href={home(me)} className="wide:hidden"><Logo compact={me.role === "user"} /></Link>
          <div className="flex items-center gap-2">
            {me.role === "user" && <>
              <Link href="/notifikasi" className="relative grid size-12 place-items-center rounded-lg hover:bg-soft" aria-label={`Notifikasi${unread ? `, ${unread} belum dibaca` : ""}`}><Bell aria-hidden />{unread > 0 && <span aria-hidden className="absolute right-1 top-1 grid min-w-5 place-items-center rounded-full bg-blue px-1 text-xs font-bold text-white">{unread}</span>}</Link>
              <Link href="/kamera" className="hidden min-h-12 items-center gap-2 rounded-lg px-4 font-semibold hover:bg-soft wide:flex"><Camera aria-hidden />Kamera</Link>
              {path !== "/darurat" && <Link href="/darurat" className="flex min-h-12 items-center gap-2 rounded-lg bg-danger px-5 font-bold text-white hover:bg-danger-dark"><Siren aria-hidden className="size-5" />SOS</Link>}
            </>}
            {me.role !== "user" && <Button tone="quiet" className="wide:hidden" onClick={leave}>Keluar</Button>}
          </div>
        </header>
        <motion.main key={path} id="isi" tabIndex={-1} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="mx-auto max-w-5xl px-4 pb-32 pt-6 outline-none wide:px-10 wide:pb-16">{children}</motion.main>
      </div>
      <nav aria-label="Menu utama" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] wide:hidden">{nav.map((n) => item(n, true))}</nav>
      <Live />
    </div>
  );
}
