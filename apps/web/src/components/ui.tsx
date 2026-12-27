"use client";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { ApiError } from "@/lib/api";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export { cx };

const TONE = {
  primary: "bg-blue text-white hover:bg-blue-dark", secondary: "bg-surface text-ink ring-1 ring-inset ring-edge hover:bg-soft", quiet: "text-blue-dark hover:bg-soft",
  danger: "bg-danger text-white hover:bg-danger-dark", dangerQuiet: "text-danger-dark hover:bg-soft-danger", navy: "bg-navy text-white hover:bg-deep", white: "bg-white text-[#101828] hover:bg-[#eaf2ff]",
};
type Tone = keyof typeof TONE;
export const buttonClass = (tone: Tone = "primary", big = false) =>
  cx("inline-flex items-center justify-center gap-2 rounded-lg text-center font-semibold transition active:scale-[.98] disabled:opacity-55 disabled:active:scale-100", big ? "min-h-16 px-6 text-lg" : "min-h-12 px-5", TONE[tone]);

export function Button({ tone, big, busy, className, children, ...p }: React.ComponentProps<"button"> & { tone?: Tone; big?: boolean; busy?: boolean }) {
  return <button type="button" {...p} disabled={p.disabled || busy} aria-busy={busy || undefined} className={cx(buttonClass(tone, big), className)}>{busy ? "Sebentar…" : children}</button>;
}
export function LinkButton({ tone, big, className, ...p }: React.ComponentProps<typeof Link> & { tone?: Tone; big?: boolean }) {
  return <Link {...p} className={cx(buttonClass(tone, big), className)} />;
}

export const inputClass = "min-h-12 w-full rounded-lg border border-edge bg-surface px-3.5 py-2.5 text-ink aria-invalid:border-danger aria-invalid:border-2";
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (p: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => React.ReactNode }) {
  const id = useId(), note = `${id}-n`;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-semibold">{label}</label>
      {children({ id, ...(error ? { "aria-invalid": true as const } : {}), ...(error || hint ? { "aria-describedby": note } : {}) })}
      {(error || hint) && <p id={note} className={cx("text-sm", error ? "font-medium text-danger-dark" : "text-muted")}>{error ?? hint}</p>}
    </div>
  );
}
export function Input({ label, hint, error, className, ...p }: React.ComponentProps<"input"> & { label: string; hint?: string; error?: string }) {
  return <Field label={label} hint={hint} error={error}>{(a) => <input {...p} {...a} className={cx(inputClass, className)} />}</Field>;
}
export function Select({ label, hint, error, children, ...p }: React.ComponentProps<"select"> & { label: string; hint?: string; error?: string }) {
  return <Field label={label} hint={hint} error={error}>{(a) => <select {...p} {...a} className={inputClass}>{children}</select>}</Field>;
}

export function Switch({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex min-h-14 items-center justify-between gap-5 py-2.5">
      <div><p id={id} className="font-medium">{label}</p>{hint && <p id={`${id}h`} className="text-sm text-muted">{hint}</p>}</div>
      <button type="button" role="switch" aria-checked={checked} aria-labelledby={id} aria-describedby={hint ? `${id}h` : undefined} disabled={disabled} onClick={() => onChange(!checked)} className="flex min-h-12 shrink-0 items-center gap-2.5 rounded-lg px-1 disabled:opacity-50">
        <span className="w-9 text-right text-sm font-semibold">{checked ? "Aktif" : "Mati"}</span>
        <span className={cx("flex h-8 w-14 items-center rounded-full border-2 px-0.5 transition-colors", checked ? "justify-end border-teal-dark bg-teal-dark" : "justify-start border-edge bg-surface")}>
          <motion.span layout transition={{ duration: 0.16 }} className={cx("size-6 rounded-full", checked ? "bg-white" : "bg-edge")} />
        </span>
      </button>
    </div>
  );
}

const BADGE = { ok: "bg-soft-ok text-ok", warn: "bg-soft-amber text-amber-dark", bad: "bg-soft-danger text-danger-dark", info: "bg-soft text-blue-dark", plain: "bg-ground text-muted ring-1 ring-inset ring-line" };
export type BadgeTone = keyof typeof BADGE;
export const Badge = ({ tone = "plain", children }: { tone?: BadgeTone; children: React.ReactNode }) => <span className={cx("inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-sm font-semibold", BADGE[tone])}>{children}</span>;

const NOTE = { info: "bg-soft text-deep", warn: "bg-soft-amber text-amber-dark", bad: "bg-soft-danger text-danger-dark", ok: "bg-soft-ok text-ok" };
export const Note = ({ tone = "info", children, role }: { tone?: keyof typeof NOTE; children: React.ReactNode; role?: string }) => <div role={role} className={cx("rounded-lg px-4 py-3 font-medium", NOTE[tone])}>{children}</div>;
export const message = (e: unknown) => (e instanceof ApiError ? e.message : "Terjadi gangguan. Coba lagi.");
export function Failed({ error, retry }: { error: unknown; retry?: () => void }) {
  return <Note tone="bad" role="alert"><div className="flex flex-wrap items-center justify-between gap-3"><span>{message(error)}</span>{retry && <Button tone="secondary" onClick={retry}>Coba lagi</Button>}</div></Note>;
}
export const Skeleton = ({ rows = 3 }: { rows?: number }) => <div role="status" className="grid gap-3"><span className="sr-only">Memuat…</span>{Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton h-14" />)}</div>;
export const Empty = ({ title, children }: { title: string; children?: React.ReactNode }) => <div className="grid justify-items-start gap-3 border-l-4 border-line py-2 pl-5"><p className="text-lg font-semibold">{title}</p>{children && <div className="text-muted">{children}</div>}</div>;
export const Panel = ({ title, action, children, className, id }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) => (
  <section id={id} aria-label={title} className={cx("rounded-xl border border-line bg-surface p-5 mid:p-6", className)}>
    {title && <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl">{title}</h2>{action}</div>}
    {children}
  </section>
);
export const Title = ({ children, sub, action }: { children: React.ReactNode; sub?: React.ReactNode; action?: React.ReactNode }) => (
  <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl">{children}</h1>{sub && <p className="mt-2 max-w-[60ch] text-muted">{sub}</p>}</div>{action}</div>
);

export function Dialog({ open, onClose, title, children, urgent }: { open: boolean; onClose?: () => void; title: string; children: React.ReactNode; urgent?: boolean }) {
  const box = useRef<HTMLDivElement>(null), id = useId(), close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const items = () => [...(box.current?.querySelectorAll<HTMLElement>("a[href],button:not(:disabled),input,select,textarea") ?? [])];
    (box.current?.querySelector<HTMLElement>("[data-autofocus]") ?? box.current)?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current?.();
      if (e.key !== "Tab") return;
      const all = items(), first = all[0], last = all.at(-1);
      if (!first || !last) return e.preventDefault();
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = ""; before?.focus(); };
  }, [open]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="fixed inset-0 z-50 grid place-items-end overflow-y-auto bg-[#101828]/65 mid:place-items-center mid:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
          <motion.div ref={box} tabIndex={-1} role={urgent ? "alertdialog" : "dialog"} aria-modal="true" aria-labelledby={id} initial={{ y: 24 }} animate={{ y: 0 }} exit={{ y: 24 }} transition={{ duration: 0.2 }}
            className={cx("w-full max-w-lg rounded-t-2xl bg-surface p-6 outline-none mid:rounded-2xl mid:p-7", urgent && "border-t-8 border-danger")}>
            <div className="mb-5 flex items-start justify-between gap-4"><h2 id={id} className="text-2xl">{title}</h2>{onClose && <button type="button" onClick={onClose} aria-label="Tutup" className="-m-2 grid size-12 shrink-0 place-items-center rounded-lg hover:bg-soft"><X aria-hidden /></button>}</div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const ToastCtx = createContext<(text: string, tone?: "ok" | "bad") => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function Toasts({ children }: { children: React.ReactNode }) {
  const [list, setList] = useState<{ id: number; text: string; tone: "ok" | "bad" }[]>([]);
  const n = useRef(0);
  const push = useCallback((text: string, tone: "ok" | "bad" = "ok") => {
    const id = ++n.current;
    setList([{ id, text, tone }]);
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 4500);
  }, []);
  return (
    <ToastCtx value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 top-20 z-[60] grid justify-items-center gap-2 wide:bottom-8 wide:top-auto">
        <AnimatePresence>{list.map((t) => <motion.p key={t.id} layout initial={{ y: -12 }} animate={{ y: 0 }} exit={{ opacity: 0 }} className={cx("rounded-lg px-5 py-3 font-semibold text-white", t.tone === "ok" ? "bg-[#101828]" : "bg-[#b42318]")}>{t.text}</motion.p>)}</AnimatePresence>
      </div>
    </ToastCtx>
  );
}

export function Pager({ total, limit, offset, onChange }: { total: number; limit: number; offset: number; onChange: (o: number) => void }) {
  if (total <= limit) return null;
  return <div className="mt-4 flex items-center gap-3"><Button tone="secondary" disabled={!offset} onClick={() => onChange(offset - limit)}>Sebelumnya</Button><span className="text-sm text-muted">{offset + 1} sampai {Math.min(total, offset + limit)} dari {total}</span><Button tone="secondary" disabled={offset + limit >= total} onClick={() => onChange(offset + limit)}>Berikutnya</Button></div>;
}
