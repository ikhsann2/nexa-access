"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Prefs } from "./types";

type Recognition = { lang: string; interimResults: boolean; start(): void; stop(): void; abort(): void; onresult: ((e: any) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };
const getRecognition = (): (new () => Recognition) | null => (typeof window === "undefined" ? null : ((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition ?? null));

const ERRORS: Record<string, string> = {
  "not-allowed": "Mikrofon belum diizinkan di browser. Buka pengaturan situs lalu izinkan mikrofon.",
  "no-speech": "Saya tidak mendengar suara. Coba lagi.",
  "audio-capture": "Mikrofon tidak ditemukan.",
  network: "Layanan pengenal suara browser tidak dapat dihubungi. Silakan ketik.",
};

/** Mendengarkan lewat pengenal suara bawaan browser, sekaligus mengukur keras suara untuk gelombang di layar. */
export function useListen(onText: (t: string) => void) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const rec = useRef<Recognition | null>(null), cleanup = useRef<(() => void) | null>(null), cb = useRef(onText);
  cb.current = onText;
  const [supported, setSupported] = useState(true);
  useEffect(() => { setSupported(!!getRecognition()); return () => { rec.current?.abort(); cleanup.current?.(); }; }, []);

  const start = useCallback(async () => {
    const R = getRecognition();
    if (!R) return setError("Browser ini belum mendukung perintah suara. Pakai Chrome atau Edge, atau ketik.");
    setError(null); setInterim(""); window.speechSynthesis?.cancel();
    const r = new R();
    rec.current = r; r.lang = "id-ID"; r.interimResults = true;
    let final = "";
    r.onresult = (e) => { const all = Array.from(e.results as ArrayLike<any>); final = all.filter((x) => x.isFinal).map((x) => x[0].transcript).join(" "); setInterim(all.map((x) => x[0].transcript).join(" ")); };
    r.onerror = (e) => { if (e.error !== "aborted") setError(ERRORS[e.error] ?? "Suara belum bisa dikenali. Silakan ketik."); };
    r.onend = () => { setListening(false); cleanup.current?.(); cleanup.current = null; setLevel(0); if (final.trim()) cb.current(final.trim()); };
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext(), node = ctx.createAnalyser(), buf = new Uint8Array(256);
      node.fftSize = 256; ctx.createMediaStreamSource(stream).connect(node);
      const timer = setInterval(() => { node.getByteTimeDomainData(buf); setLevel(Math.min(1, (Math.max(...buf) - 128) / 60)); }, 80);
      cleanup.current = () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); void ctx.close(); };
      r.start(); setListening(true);
    } catch { cleanup.current?.(); setError(ERRORS["not-allowed"]); }
  }, []);
  const stop = useCallback(() => rec.current?.stop(), []);
  return { listening, interim, error, level, supported, start, stop };
}

export function speak(text: string, p: Pick<Prefs, "speech_rate" | "speech_volume">) {
  const s = typeof window === "undefined" ? null : window.speechSynthesis;
  if (!s) return;
  s.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/(\d{1,2})\.(\d{2})/g, "$1 $2"));
  u.lang = "id-ID"; u.rate = p.speech_rate; u.volume = p.speech_volume;
  const v = s.getVoices().find((x) => x.lang.replace("_", "-").toLowerCase().startsWith("id"));
  if (v) u.voice = v;
  s.speak(u);
}
export const hush = () => typeof window !== "undefined" && window.speechSynthesis?.cancel();
