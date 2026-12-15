import { useState } from "react";
import { View } from "react-native";
import { api } from "@/api";
import { useAuth } from "@/auth/AuthProvider";
import { Body, Button, ErrorText, Field, Mono } from "../ui";

/** Sign in or sign up without Google: we email a 6-digit code, they type it here (website: EmailSignIn). Hidden by default. */
export function EmailSignIn() {
  const { signedIn } = useAuth();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function sendCode() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api("/auth/email/start", { method: "POST", body: { email } });
      setStep("code");
      setCode("");
      setNotice(`We sent a code to ${email.trim().toLowerCase()}. Check your spam folder if it isn't there in a minute.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ token?: string }>("/auth/email/verify", { method: "POST", body: { email, code, app: true } });
      if (res.token) await signedIn(res.token);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 10 }}>
      {step === "email" ? (
        <>
          <Mono>Or use your email</Mono>
          <Field
            accessibilityLabel="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            placeholder="you@example.com"
          />
          <Button title="Email me a code" variant="ghost" busy={busy} busyTitle="Sending…" disabled={!email.trim()} onPress={sendCode} />
        </>
      ) : (
        <>
          <Mono>6-digit code</Mono>
          <Field
            accessibilityLabel="6-digit code"
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            placeholder="123456"
            style={{ textAlign: "center", letterSpacing: 8, fontSize: 20 }}
          />
          <Button title="Sign in" busy={busy} busyTitle="Checking…" disabled={code.length !== 6} onPress={verify} />
          {notice && (
            <Body size={12} muted>
              {notice}
            </Body>
          )}
          <View style={{ flexDirection: "row", gap: 16 }}>
            <Button title="Send a new code" variant="link" disabled={busy} onPress={sendCode} />
            <Button
              title="Use a different email"
              variant="link"
              onPress={() => {
                setStep("email");
                setError(null);
                setNotice(null);
              }}
            />
          </View>
        </>
      )}
      {error && <ErrorText>{error}</ErrorText>}
    </View>
  );
}
