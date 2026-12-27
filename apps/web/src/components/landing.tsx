"use client";
import { useQuery } from "@tanstack/react-query";
import { motion, useScroll, useTransform } from "framer-motion";
import { Bell, Camera, Check, Mic, Siren } from "lucide-react";
import { useRef, useState } from "react";
import { api } from "@/lib/api";
import { Button, cx, LinkButton } from "./ui";

/** Tiruan tampilan aplikasi yang digambar dengan komponen, bukan foto. Diberi keterangan sebagai contoh. */
function Phone() {
  return (
    <div className="w-[17.5rem] rounded-[2.6rem] bg-[#101828] p-2.5 ring-1 ring-[#33425c]">
      <div className="grid gap-3 rounded-[2.1rem] bg-[#f7f9fc] px-4 pb-5 pt-7 text-[#1d2939]">
        <p className="text-xl font-bold text-[#101828]">Selamat pagi, Ibu Sri</p>
        <div className="flex min-h-26 items-center justify-center gap-3 rounded-2xl bg-[#2563eb] text-base font-bold text-white"><Mic aria-hidden className="size-7" />Bicara dengan NEXA</div>
        <div className="grid grid-cols-2 gap-3 font-bold text-white"><div className="flex min-h-18 items-center justify-center gap-2 rounded-xl bg-[#d92d20]"><Siren aria-hidden className="size-6" />Darurat</div><div className="flex min-h-18 items-center justify-center gap-2 rounded-xl bg-[#172b4d]"><Camera aria-hidden className="size-6" />Kamera</div></div>
        <div className="rounded-xl bg-white p-4 ring-1 ring-[#d8dfe9]"><div className="flex items-baseline gap-3"><b className="text-lg">08.00</b><span className="font-semibold">Minum obat pagi</span></div><p className="text-sm text-[#596579]">Sesudah makan</p><div className="mt-3 grid grid-cols-2 gap-2 text-center font-semibold"><span className="rounded-lg bg-[#2563eb] py-2.5 text-white">Sudah</span><span className="rounded-lg py-2.5 ring-1 ring-[#7c889c]">Nanti</span></div></div>
        <div className="flex items-center justify-between rounded-xl bg-white px-4 py-3 ring-1 ring-[#d8dfe9]"><span><b>16.00</b> Jalan sore</span><Bell aria-hidden className="size-5 text-[#596579]" /></div>
      </div>
    </div>
  );
}
function Board() {
  return (
    <div className="w-[33rem] overflow-hidden rounded-xl bg-white text-[#1d2939] ring-1 ring-[#c4cede]">
      <div className="bg-[#172b4d] px-6 py-4 text-white"><p className="text-lg font-bold">Ibu Sri</p><p className="text-sm text-[#c9d4e5]">Terakhir memakai aplikasi 4 menit lalu</p></div>
      <div className="grid gap-1 px-6 py-4">{[["07.00", "Jalan pagi", "Sudah", "bg-[#e4f5ec] text-[#126b49]"], ["08.00", "Minum obat pagi", "Menunggu", "bg-[#f7f9fc] text-[#596579]"], ["16.00", "Jalan sore", "Nanti", "bg-[#f7f9fc] text-[#596579]"]].map(([t, n, s, c]) => <div key={t} className="flex items-center gap-4 border-b border-[#e6ebf3] py-3 last:border-0"><b className="tabular-nums">{t}</b><span className="w-32">{n}</span><span className={`rounded-md px-2 py-0.5 text-sm font-semibold ${c}`}>{s}</span></div>)}</div>
      <p className="border-t border-[#e6ebf3] px-6 py-3 text-sm text-[#596579]">Lokasi tidak dibagikan kepada Anda.</p>
    </div>
  );
}

export function Hero() {
  const ref = useRef<HTMLElement>(null), { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] }), y = useTransform(scrollYProgress, [0, 1], [0, 60]);
  return (
    <section ref={ref} id="produk" className="overflow-hidden">
      <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 pb-20 pt-14 lg:grid-cols-[1fr_1.05fr] lg:pb-28 lg:pt-20">
        <div><h1 lang="en" className="text-[clamp(2.6rem,5.6vw,4.6rem)] font-bold leading-[1.03] tracking-[-.04em]">Live More Independently. Stay Connected. Feel Safer.</h1>
          <p lang="en" className="mt-7 max-w-[46ch] text-xl text-muted">An intelligent daily living companion designed to make everyday activities easier, safer, and more accessible.</p>
          <div className="mt-9 flex flex-wrap gap-3"><LinkButton big href="/daftar">Mulai</LinkButton><LinkButton big tone="secondary" href="#fitur">Lihat NEXA ACCESS</LinkButton></div></div>
        <figure><div role="img" aria-label="Contoh tampilan: aplikasi ponsel untuk Ibu Sri dan dashboard keluarga" className="relative mx-auto h-[35rem] max-w-[17.5rem] lg:max-w-none">
          <motion.div style={{ y }} className="absolute left-0 top-10 hidden lg:block"><Board /></motion.div>
          <motion.div initial={{ y: 28 }} animate={{ y: 0 }} transition={{ duration: 0.6, ease: "easeOut" }} className="relative lg:absolute lg:right-0 lg:top-0"><Phone /></motion.div>
        </div><figcaption className="mt-4 text-center text-sm text-muted lg:text-left">Contoh tampilan dengan nama dan jadwal rekaan.</figcaption></figure>
      </div>
    </section>
  );
}

const STEPS = [["Tombol SOS ditekan", "Ada waktu beberapa detik untuk membatalkan."], ["Pesan dikirim", "Tertulis “belum pasti sampai” karena buktinya belum ada."], ["Sampai di ponsel Rani", "Baru sekarang tertulis “sampai”."], ["Rani menekan “Saya tangani”", "Ibu Sri tahu siapa yang akan membantunya."]];
/** Menjelaskan janji utama produk: status hanya berubah bila ada bukti. */
export function SosStory() {
  const [n, setN] = useState(0);
  return (
    <div className="rounded-2xl bg-[#101828] p-6 text-white sm:p-9">
      <ol className="grid gap-5">{STEPS.map(([t, d], i) => <li key={t} aria-current={i === n ? "step" : undefined} className={cx("flex gap-4 transition-opacity", i > n && "opacity-60")}><span aria-hidden className={cx("mt-0.5 grid size-8 shrink-0 place-items-center rounded-full transition-colors", i < n || (n === 3 && i === 3) ? "bg-[#0a6b63]" : i === n ? "bg-[#2563eb]" : "ring-2 ring-[#66758f]")}>{(i < n || (n === 3 && i === 3)) && <Check className="size-5" />}</span><span><b className="block text-lg">{t}</b><span className="text-[#c9d4e5]">{d}</span></span></li>)}</ol>
      <div className="on-dark mt-7 flex flex-wrap items-center gap-4"><Button tone="white" onClick={() => setN(n === 3 ? 0 : n + 1)}>{n === 3 ? "Ulangi" : "Langkah berikutnya"}</Button><span className="text-sm text-[#c9d4e5]">Ilustrasi alur, tidak mengirim apa pun.</span></div>
    </div>
  );
}

export function TextDemo() {
  const [s, setS] = useState(1.4);
  return (
    <div className="rounded-2xl bg-surface p-6 ring-1 ring-line sm:p-9">
      <label htmlFor="demo" className="font-semibold">Geser untuk mengubah ukuran huruf</label>
      <input id="demo" type="range" min={1} max={2} step={0.1} value={s} aria-valuetext={`${Math.round(s * 100)} persen`} onChange={(e) => setS(+e.target.value)} className="mt-2 h-12 w-full accent-blue" />
      <div className="mt-4 grid min-h-52 content-start gap-3" style={{ fontSize: `${s}rem` }}><p className="font-bold leading-tight">08.00 Minum obat pagi</p><p className="leading-snug text-muted">Sesudah makan</p><span className="justify-self-start rounded-lg bg-[#2563eb] px-[1em] py-[.6em] font-semibold text-white">Sudah</span></div>
    </div>
  );
}

type Plan = { id: string; name: string; for: string; price_monthly: number | null; features: string[] };
export function Pricing() {
  const q = useQuery({ queryKey: ["pricing"], queryFn: () => api<{ plans: Plan[] }>("/pricing"), staleTime: Infinity });
  if (!q.data) return <p className="text-muted">{q.isError ? "Daftar paket belum bisa dimuat." : "Memuat paket…"}</p>;
  const rp = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
  return (
    <div className="grid border-y border-line md:grid-cols-2 xl:grid-cols-4">{q.data.plans.map((p) => (
      <section key={p.id} aria-label={`Paket ${p.name}`} className="flex flex-col gap-4 border-line py-8 not-first:border-t md:px-7 md:not-first:border-t-0 md:not-first:border-l md:first:pl-0"><div><h3 className="text-2xl">{p.name}</h3><p className="text-muted">{p.for}</p></div>
        <p className="text-xl font-bold text-navy">{p.price_monthly === null ? "Harga belum ditetapkan" : p.price_monthly === 0 ? "Gratis" : `${rp(p.price_monthly)} per bulan`}</p>
        <ul className="grid flex-1 content-start gap-2">{p.features.map((f) => <li key={f} className="flex gap-2.5"><Check aria-hidden className="mt-1 size-4 shrink-0 text-teal-dark" />{f}</li>)}</ul>
        {p.price_monthly === 0 ? <LinkButton href="/daftar">Mulai</LinkButton> : <LinkButton tone="secondary" href="/kontak">Tanyakan paket ini</LinkButton>}</section>))}</div>
  );
}
