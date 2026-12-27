"use client";
import { Button } from "@/components/ui";
export default function ErrorPage({ reset }: { reset: () => void }) { return <main className="mx-auto grid min-h-[70vh] max-w-xl content-center justify-items-start gap-5 p-6"><h1 className="text-3xl">Halaman ini gagal dimuat</h1><p className="text-lg text-muted">Bila keadaannya darurat, telepon keluarga atau layanan darurat langsung dari ponsel Anda.</p><Button onClick={reset}>Muat ulang</Button></main>; }
