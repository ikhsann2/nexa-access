/** Dua orang yang terhubung: titik besar untuk pengguna, titik kecil untuk keluarga. */
export const Logo = ({ light, compact }: { light?: boolean; compact?: boolean }) => (
  <span className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight" style={{ color: light ? "#fff" : "var(--color-navy)" }}>
    <svg viewBox="0 0 32 32" className="size-8" aria-hidden><path d="M7 25V11a4 4 0 0 1 7.2-2.4l7.6 10.8A4 4 0 0 0 29 17v-6" fill="none" stroke={light ? "#fff" : "#2563eb"} strokeWidth="5" strokeLinecap="round" /><circle cx="28.500" cy="6" r="3" fill="#0f9d92" /></svg>
    <span className={compact ? "sr-only mid:not-sr-only mid:whitespace-nowrap" : "whitespace-nowrap in-data-[large]:max-lg:sr-only"}>NEXA ACCESS</span>
  </span>
);
