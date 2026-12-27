import { useState } from "react";
import { api, message } from "../api";
import { useStore } from "../store";
import { Button, Input, Note, Screen, Text, Title } from "../ui";

type R = { access_token: string; refresh_token: string; mfa_required?: boolean; mfa_token?: string };
export function Login() {
  const { signIn } = useStore(), [mode, setMode] = useState<"kode" | "email" | "mfa">("kode"), [code, setCode] = useState(""), [email, setEmail] = useState(""), [password, setPassword] = useState(""), [mfa, setMfa] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const run = async (path: string, body: object) => {
    setBusy(true); setError(null);
    try { const r = await api<R>(path, { body }); if (r.mfa_required) { setMfa(r.mfa_token!); setCode(""); setMode("mfa"); } else await signIn(r); }
    catch (e) { setError(message(e)); }
    setBusy(false);
  };
  const digits = code.replace(/\D/g, "");
  return (
    <Screen>
      <Text size={20} bold>NEXA ACCESS</Text>
      {mode === "email" ? <>
        <Title>Masuk keluarga</Title><Input label="Email" autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} /><Input label="Kata sandi" secureTextEntry autoComplete="current-password" value={password} onChangeText={setPassword} />
        {error && <Note tone="bad">{error}</Note>}<Button big label="Masuk" busy={busy} disabled={!email || !password} onPress={() => run("/auth/login", { email: email.trim(), password })} /><Button tone="quiet" label="Masuk dengan kode" onPress={() => { setMode("kode"); setError(null); }} />
      </> : <>
        <Title>{mode === "mfa" ? "Kode autentikator" : "Masukkan kode dari keluarga"}</Title><Text size={19}>{mode === "mfa" ? "Ketik 6 angka dari aplikasi autentikator." : "Mintalah kode 6 angka. Anda tidak perlu kata sandi."}</Text>
        <Input label="Kode 6 angka" keyboardType="number-pad" maxLength={7} value={code} onChangeText={setCode} style={{ fontSize: 36, textAlign: "center", letterSpacing: 6, minHeight: 84, fontWeight: "700" }} />
        {error && <Note tone="bad">{error}</Note>}<Button big label="Masuk" busy={busy} disabled={digits.length !== 6} onPress={() => (mode === "mfa" ? run("/auth/mfa", { mfa_token: mfa, code: digits }) : run("/auth/pair", { code: digits, device_name: "Ponsel" }))} />
        {mode === "kode" && <Button tone="quiet" label="Saya keluarga atau pendamping" onPress={() => { setMode("email"); setError(null); }} />}
      </>}
    </Screen>
  );
}
