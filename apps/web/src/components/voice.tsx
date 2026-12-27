"use client";
import { Mic, Square } from "lucide-react";
import { useRouter } from "next/navigation";
import { type Ref, useEffect, useImperativeHandle, useRef } from "react";
import { hush, speak, useListen } from "@/lib/speech";
import { useMe } from "@/lib/session";
import type { ClientAction } from "@/lib/types";
import { useQueryClient } from "@tanstack/react-query";
import { useConsent } from "./consent";
import { cx } from "./ui";

const BARS = [0.45, 0.75, 1, 0.7, 0.9, 0.55, 0.8];

/** Tombol bicara. Gelombangnya mengikuti keras suara yang benar-benar diterima mikrofon. */
export type Talk = { listen: () => void; stop: () => void };
export function TalkButton({ onText, big, busy, ref, onListening, label = "Bicara dengan NEXA" }: { onText: (t: string) => void; big?: boolean; busy?: boolean; ref?: Ref<Talk>; onListening?: (on: boolean) => void; label?: string }) {
  const l = useListen(onText), consent = useConsent(), tell = useRef(onListening);
  tell.current = onListening;
  useImperativeHandle(ref, () => ({ listen: () => { if (consent.granted("microphone")) void l.start(true); }, stop: l.stop }));
  useEffect(() => { tell.current?.(l.listening); }, [l.listening]);
  useEffect(() => () => { hush(); }, []);
  const press = async () => { if (l.listening) return l.stop(); if (await consent.need("microphone")) await l.start(); };
  return (
    <div className="grid justify-items-center gap-3">
      <button type="button" onClick={press} disabled={busy} aria-pressed={l.listening}
        className={cx("on-dark flex items-center justify-center gap-4 font-bold text-white transition-colors active:scale-[.98] disabled:opacity-60", big ? "min-h-40 w-full rounded-3xl px-6 text-2xl" : "min-h-16 rounded-2xl px-6 text-lg", l.listening ? "bg-teal-dark" : "bg-blue hover:bg-blue-dark")}>
        {l.listening ? <span aria-hidden className="flex h-14 items-center gap-1.5">{BARS.map((b, i) => <span key={i} className="w-2 rounded-full bg-white transition-[height] duration-75" style={{ height: `${14 + 86 * b * l.level}%` }} />)}</span> : <Mic aria-hidden className={big ? "size-12" : "size-7"} />}
        <span>{busy ? "Sedang memproses…" : l.listening ? "Mendengarkan. Tekan bila selesai" : label}</span>
        {l.listening && <Square aria-hidden className="size-5 fill-current" />}
      </button>
      <p aria-live="polite" className={cx("min-h-6 text-center", l.error ? "font-medium text-danger-dark" : "text-muted")}>{l.error ?? (l.listening ? l.interim || "Mikrofon aktif" : "")}</p>
      {consent.dialog}
    </div>
  );
}

export function useClientActions() {
  const router = useRouter(), qc = useQueryClient();
  return (list: (ClientAction | null | undefined)[]) => list.forEach((a) => {
    if (a?.type === "navigate") router.push(`/${a.to}`);
    if (a?.type === "refresh_preferences") void qc.invalidateQueries({ queryKey: ["me"] });
  });
}
export function useSpeak() { const p = useMe().preferences; return (t: string, force = false): Promise<void> => (p.speak_answers || force ? speak(t, p) : Promise.resolve()); }

/** Sakelar obrolan bersambung: setelah NEXA selesai menjawab, mikrofon mendengarkan lagi. */
export function HandsFree({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)} className="mx-auto flex min-h-12 items-center gap-3 rounded-lg px-3 font-semibold text-ink hover:bg-soft">
      <span aria-hidden className={cx("flex h-8 w-14 items-center rounded-full border-2 px-0.5 transition-colors", on ? "justify-end border-teal-dark bg-teal-dark" : "border-muted")}><span className={cx("size-6 rounded-full", on ? "bg-white" : "bg-muted")} /></span>
      Obrolan bersambung
    </button>
  );
}
