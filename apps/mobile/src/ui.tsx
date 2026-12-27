import { Pressable, ScrollView, StyleSheet, Text as T, TextInput, type TextInputProps, type TextProps, View } from "react-native";
import { useStore } from "./store";

export const C = { navy: "#101828", deep: "#172b4d", blue: "#2563eb", soft: "#eaf2ff", teal: "#0a6b63", ground: "#f7f9fc", white: "#fff", ink: "#1d2939", muted: "#596579", line: "#d8dfe9", edge: "#7c889c", danger: "#d92d20", dangerDark: "#b42318", softDanger: "#fdeceb", softAmber: "#fff3dc", amber: "#854800", ok: "#126b49", softOk: "#e4f5ec" };
export const useLook = () => { const p = useStore().me?.preferences, hc = !!p?.high_contrast; return { k: p?.font_scale ?? 1.15, ink: hc ? "#000" : C.ink, muted: hc ? "#1f2733" : C.muted, edge: hc ? "#000" : C.edge, blue: hc ? "#0b3fb8" : C.blue }; };

/** Ukuran dasar 17. Pengaturan huruf ponsel tetap ikut berlaku, dengan batas agar tata letak tidak rusak. */
export function Text({ size = 17, bold, tone, style, ...p }: TextProps & { size?: number; bold?: boolean; tone?: string }) {
  const l = useLook();
  return <T maxFontSizeMultiplier={1.6} {...p} style={[{ fontSize: size * l.k, lineHeight: size * l.k * 1.4, color: tone === "muted" ? l.muted : (tone ?? l.ink), fontWeight: bold ? "700" : "400" }, style]} />;
}
export const Title = ({ children }: { children: React.ReactNode }) => <Text size={27} bold accessibilityRole="header" tone={C.navy} style={{ marginBottom: 6 }}>{children}</Text>;
const TONES = { primary: [C.blue, "#fff"], danger: [C.danger, "#fff"], navy: [C.deep, "#fff"], plain: [C.white, C.ink], quiet: ["transparent", "#1d4fc4"], stop: ["transparent", C.dangerDark] } as const;
export function Button({ label, onPress, tone = "primary", big, busy, disabled, hint, flex }: { label: string; onPress: () => void; tone?: keyof typeof TONES; big?: boolean; busy?: boolean; disabled?: boolean; hint?: string; flex?: boolean }) {
  const l = useLook(), [bg, fg] = TONES[tone];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }} disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [s.button, { backgroundColor: tone === "primary" ? l.blue : bg, minHeight: big ? 88 : 56, borderWidth: tone === "plain" ? 1.5 : 0, borderColor: l.edge, opacity: disabled ? 0.5 : pressed ? 0.82 : 1 }, flex && { flex: 1 }]}>
      <Text size={big ? 21 : 17} bold tone={fg} style={{ textAlign: "center" }}>{busy ? "Sebentar…" : label}</Text>
    </Pressable>
  );
}
export function Input({ label, ...p }: TextInputProps & { label: string }) { const l = useLook(); return <View style={{ gap: 6 }}><Text bold>{label}</Text><TextInput accessibilityLabel={label} placeholderTextColor={C.muted} {...p} style={[s.input, { fontSize: 18 * l.k, borderColor: l.edge, color: l.ink }, p.style]} /></View>; }
export const Card = ({ title, children }: { title?: string; children: React.ReactNode }) => <View style={s.card}>{title && <Text size={20} bold accessibilityRole="header" tone={C.navy}>{title}</Text>}{children}</View>;
export const Note = ({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "bad" | "warn" | "ok" }) => { const [bg, fg] = { info: [C.soft, C.deep], bad: [C.softDanger, C.dangerDark], warn: [C.softAmber, C.amber], ok: [C.softOk, C.ok] }[tone]; return <View accessibilityLiveRegion="polite" accessibilityRole={tone === "bad" ? "alert" : undefined} style={{ backgroundColor: bg, borderRadius: 10, padding: 14 }}><Text bold tone={fg}>{children}</Text></View>; };
export function Toggle({ label, hint, on, set }: { label: string; hint?: string; on: boolean; set: (v: boolean) => void }) {
  return <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ checked: on }} onPress={() => set(!on)} style={s.toggle}><View style={{ flex: 1 }}><Text>{label}</Text>{hint && <Text size={14} tone="muted">{hint}</Text>}</View><View style={[s.pill, { backgroundColor: on ? C.teal : C.white, borderColor: on ? C.teal : C.edge }]}><Text size={15} bold tone={on ? "#fff" : C.ink}>{on ? "Aktif" : "Mati"}</Text></View></Pressable>;
}
export const Screen = ({ children }: { children: React.ReactNode }) => <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 40, gap: 18, maxWidth: 720, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">{children}</ScrollView>;
export const Row = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{children}</View>;
export const clock = (iso: string | Date, tz = "Asia/Jakarta") => new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz }).format(new Date(iso)).replace(":", ".");
const s = StyleSheet.create({
  button: { borderRadius: 12, paddingHorizontal: 18, paddingVertical: 12, alignItems: "center", justifyContent: "center" },
  input: { minHeight: 56, borderWidth: 1.5, borderRadius: 10, paddingHorizontal: 14, backgroundColor: "#fff" },
  card: { backgroundColor: "#fff", borderRadius: 14, borderWidth: 1, borderColor: C.line, padding: 18, gap: 12 },
  toggle: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line },
  pill: { minWidth: 72, minHeight: 40, borderRadius: 20, borderWidth: 2, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
});
