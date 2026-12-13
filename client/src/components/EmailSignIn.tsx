import { useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { isNative, saveToken } from "../platform";

/**
 * Email sign-in is hidden until the server can send email (Render's free plan blocks SMTP).
 * To bring it back, set VITE_EMAIL_SIGNIN=true where the client is built (Vercel, app builds) and redeploy.
 */
export function emailSignInEnabled(env: Record<string, string | boolean | undefined> = import.meta.env): boolean {
  return env.VITE_EMAIL_SIGNIN === "true";
}

/** Sign in or sign up without Google: we email a 6-digit code, they type it here. */
export function EmailSignIn() {
  const { refresh } = useAuth();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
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

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const app = isNative();
      const res = await api<{ token?: string }>("/auth/email/verify", { method: "POST", body: { email, code, app } });
      if (app && res.token) await saveToken(res.token);
      await refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {step === "email" ? (
        <form onSubmit={sendCode} className="space-y-2">
          <label htmlFor="signin-email" className="block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
            Or use your email
          </label>
          <div className="flex gap-2">
            <input
              id="signin-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="field min-w-0 flex-1 py-2 text-sm"
            />
            <button disabled={busy} className="btn-ghost shrink-0 px-4 py-2 text-sm">
              {busy ? "Sending…" : "Email me a code"}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-2">
          <label htmlFor="signin-code" className="block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
            6-digit code
          </label>
          <div className="flex gap-2">
            <input
              id="signin-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="123456"
              className="field min-w-0 flex-1 py-2 text-center font-mono text-lg tracking-[0.4em]"
            />
            <button disabled={busy || code.length !== 6} className="btn-primary shrink-0 px-4 py-2 text-sm">
              {busy ? "Checking…" : "Sign in"}
            </button>
          </div>
          {notice && <p className="text-xs text-muted">{notice}</p>}
          <div className="flex gap-4 text-xs">
            <button type="button" onClick={() => sendCode()} disabled={busy} className="text-muted underline underline-offset-2">
              Send a new code
            </button>
            <button
              type="button"
              onClick={() => {
                setStep("email");
                setError(null);
                setNotice(null);
              }}
              className="text-muted underline underline-offset-2"
            >
              Use a different email
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-accent">
          {error}
        </p>
      )}
    </div>
  );
}
