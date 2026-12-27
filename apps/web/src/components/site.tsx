"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { home, useSession } from "@/lib/session";
import { Logo } from "./logo";
import { LinkButton } from "./ui";

const LINKS = [["/#produk", "Produk"], ["/#fitur", "Fitur"], ["/#cara-kerja", "Cara kerja"], ["/#keluarga", "Untuk keluarga"], ["/#organisasi", "Untuk organisasi"], ["/#harga", "Harga"]];
export function Header() {
  const [open, setOpen] = useState(false), { me } = useSession();
  const cta = me ? <LinkButton href={home(me)}>Buka aplikasi</LinkButton> : <><LinkButton href="/masuk" tone="quiet">Masuk</LinkButton><LinkButton href="/daftar">Mulai</LinkButton></>;
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ground">
      <div className="mx-auto flex min-h-18 max-w-7xl items-center justify-between gap-4 px-5">
        <Link href="/" className="py-2"><Logo /></Link>
        <nav aria-label="Menu utama" className="hidden xl:flex">{LINKS.map(([h, l]) => <Link key={h} href={h} className="flex min-h-12 items-center rounded-lg px-3.5 font-medium hover:bg-soft">{l}</Link>)}</nav>
        <div className="hidden gap-2 sm:flex xl:min-w-48 xl:justify-end">{cta}</div>
        <button type="button" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)} className="flex min-h-12 items-center gap-2 rounded-lg px-3 font-semibold hover:bg-soft xl:hidden">{open ? <X aria-hidden /> : <Menu aria-hidden />}Menu</button>
      </div>
      <AnimatePresence>{open && <motion.nav id="menu" aria-label="Menu" initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden border-t border-line xl:hidden"><div className="grid gap-1 px-5 py-4">{LINKS.map(([h, l]) => <Link key={h} href={h} onClick={() => setOpen(false)} className="flex min-h-13 items-center rounded-lg px-3 text-lg font-semibold hover:bg-soft">{l}</Link>)}<div className="mt-3 grid grid-cols-2 gap-3 sm:hidden">{cta}</div></div></motion.nav>}</AnimatePresence>
    </header>
  );
}
export const Footer = () => (
  <footer className="on-dark bg-[#101828] text-[#c9d4e5]"><div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
    <div className="grid content-start gap-4"><Logo light /><p className="max-w-[44ch]">NEXA ACCESS membantu mengingatkan dan menghubungkan. Bukan pengganti dokter, pendamping, layanan darurat, tongkat, atau anjing pemandu.</p></div>
    {[[["/tentang", "Tentang"], ["/kontak", "Kontak"], ["/dokumentasi", "Dokumentasi"]], [["/privasi", "Privasi"], ["/ketentuan", "Ketentuan"], ["/aksesibilitas", "Pernyataan aksesibilitas"]]].map((g, i) => <nav key={i} aria-label={i ? "Kebijakan" : "Informasi"} className="grid content-start">{g.map(([h, l]) => <Link key={h} href={h} className="flex min-h-11 items-center font-medium hover:text-white hover:underline">{l}</Link>)}</nav>)}
  </div></footer>
);
