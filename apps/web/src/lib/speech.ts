"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Prefs } from "./types";

type Recognition = { lang: string; interimResults: boolean; start(): void; stop(): void; abort(): void; onresult: ((e: any) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; onspeechstart?: (() => void) | null; onspeechend?: (() => void) | null };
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

  /** `quiet`: dipakai obrolan bersambung, tidak menampilkan galat bila pengguna memang diam. */
  const start = useCallback(async (quiet = false) => {
    const R = getRecognition();
    if (!R) return setError("Browser ini belum mendukung perintah suara. Pakai Chrome atau Edge, atau ketik.");
    setError(null); setInterim(""); window.speechSynthesis?.cancel();
    const r = new R();
    rec.current = r; r.lang = "id-ID"; r.interimResults = true;
    let final = "";
    r.onresult = (e) => { const all = Array.from(e.results as ArrayLike<any>); final = all.filter((x) => x.isFinal).map((x) => x[0].transcript).join(" "); setInterim(all.map((x) => x[0].transcript).join(" ")); };
    r.onerror = (e) => { if (e.error !== "aborted" && !(quiet && e.error === "no-speech")) setError(ERRORS[e.error] ?? "Suara belum bisa dikenali. Silakan ketik."); };
    r.onend = () => { setListening(false); cleanup.current?.(); cleanup.current = null; setLevel(0); if (final.trim()) cb.current(final.trim()); };
    // Di ponsel, mikrofon tidak bisa dipakai pengenal suara dan pengukur gelombang sekaligus.
    if (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) {
      r.onspeechstart = () => setLevel(0.7); r.onspeechend = () => setLevel(0.1);
      try { r.start(); setLevel(0.1); setListening(true); } catch { setError("Mikrofon belum bisa dipakai. Coba lagi."); }
      return;
    }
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

/** Membacakan teks. Selesai saat bacaan tuntas, dihentikan, atau tidak ada suara. */
export function speak(text: string, p: Pick<Prefs, "speech_rate" | "speech_volume">): Promise<void> {
  const s = typeof window === "undefined" ? null : window.speechSynthesis;
  if (!s || !text) return Promise.resolve();
  s.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/(\d{1,2})\.(\d{2})/g, "$1 $2"));
  u.lang = "id-ID"; u.rate = p.speech_rate; u.volume = p.speech_volume;
  const v = s.getVoices().find((x) => x.lang.replace("_", "-").toLowerCase().startsWith("id"));
  if (v) u.voice = v;
  return new Promise((done) => {
    // Sebagian browser tidak pernah mengabarkan selesai, jadi ada batas waktunya.
    const t = setTimeout(done, 4000 + (text.length * 110) / p.speech_rate), end = () => { clearTimeout(t); done(); };
    u.onend = end; u.onerror = end;
    s.speak(u);
  });
}
export const hush = () => typeof window !== "undefined" && window.speechSynthesis?.cancel();
