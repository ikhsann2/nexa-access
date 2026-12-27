"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api";
import type { Consents } from "@/lib/types";
import { Button, Dialog, message, useToast } from "./ui";

export const useConsents = () => useQuery({ queryKey: ["consents"], queryFn: () => api<Consents>("/consents") });
const TEXT: Record<string, [string, string]> = {
  microphone: ["Boleh memakai mikrofon?", "Mikrofon hanya menyala setelah Anda menekan tombol bicara. Ucapan diubah menjadi teks oleh layanan suara browser Anda, misalnya milik Google di Chrome. NEXA tidak menyimpan rekamannya."],
  camera: ["Boleh memakai kamera?", "Kamera hanya menyala di halaman ini. Deteksi langsung diproses di perangkat Anda dan gambarnya tidak dikirim. Baca tulisan dikirim ke server NEXA lalu fotonya langsung dihapus."],
  location: ["Boleh mengambil lokasi saat SOS?", "Lokasi hanya diambil saat Anda mengaktifkan SOS. Keluarga baru bisa melihatnya bila Anda mengizinkan orangnya di halaman Keluarga."],
  ai_processing: ["Boleh memakai layanan AI luar?", "Ucapan atau foto yang Anda kirim akan diproses penyedia AI di luar NEXA, misalnya Google Gemini. Pada layanan gratisnya, Google dapat memakai isinya untuk mengembangkan produknya, dan bisa dibaca petugasnya. Jangan menunjukkan dokumen pribadi atau menyebut kata sandi atau nomor kartu."],
};

/** Meminta izin tepat saat dibutuhkan. `need` mengembalikan true bila sudah diizinkan. */
export function useConsent() {
  const qc = useQueryClient(), toast = useToast();
  const { data } = useConsents();
  const [ask, setAsk] = useState<{ scope: string; done: (ok: boolean) => void } | null>(null);
  const granted = (s: string) => !!data?.system.find((x) => x.scope === s)?.granted;
  const need = (scope: string) => (granted(scope) ? Promise.resolve(true) : new Promise<boolean>((done) => setAsk({ scope, done })));
  const answer = async (ok: boolean) => {
    if (!ask) return;
    if (ok) try { qc.setQueryData(["consents"], await api("/consents", { method: "PUT", body: { scope: ask.scope, granted: true } })); } catch (e) { toast(message(e), "bad"); ok = false; }
    setAsk(null); ask.done(ok);
  };
  const dialog = (
    <Dialog open={!!ask} onClose={() => answer(false)} title={ask ? TEXT[ask.scope][0] : ""}>
      <p className="mb-6">{ask && TEXT[ask.scope][1]} Izin ini bisa dicabut kapan saja di Pengaturan.</p>
      <div className="grid gap-3 mid:grid-cols-2"><Button data-autofocus onClick={() => answer(true)}>Izinkan</Button><Button tone="secondary" onClick={() => answer(false)}>Jangan dulu</Button></div>
    </Dialog>
  );
  return { need, granted, dialog };
}
