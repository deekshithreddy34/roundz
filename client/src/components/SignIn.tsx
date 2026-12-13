import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { isNative } from "../platform";
import { NativeSignIn } from "./NativeSignIn";
import { EmailSignIn, emailSignInEnabled } from "./EmailSignIn";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (opts: { client_id: string; callback: (r: { credential: string }) => void }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
const DEV_LOGIN = import.meta.env.DEV && import.meta.env.VITE_DEV_LOGIN === "true";

function loadGsi(): Promise<void> {
  if (window.google?.accounts) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Couldn't load Google sign-in"));
    document.head.appendChild(s);
  });
}

export function SignIn() {
  if (isNative()) return <NativeSignIn />;
  return <WebSignIn />;
}

function WebSignIn() {
  const { refresh } = useAuth();
  const buttonRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [devEmail, setDevEmail] = useState("");

  useEffect(() => {
    if (!CLIENT_ID) return;
    loadGsi()
      .then(() => {
        window.google!.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: async ({ credential }) => {
            setError(null);
            try {
              await api("/auth/google", { method: "POST", body: { credential } });
              await refresh();
            } catch (e) {
              setError((e as Error).message);
            }
          },
        });
        if (buttonRef.current) {
          window.google!.accounts.id.renderButton(buttonRef.current, {
            theme: "outline",
            size: "large",
            shape: "pill",
            text: "continue_with",
            width: 280,
          });
        }
      })
      .catch((e) => setError(e.message));
  }, [refresh]);

  async function devSignIn(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api("/auth/dev", { method: "POST", body: { email: devEmail } });
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      {CLIENT_ID ? (
        <div ref={buttonRef} className="min-h-11" />
      ) : (
        <p className="rounded-soft bg-tint px-4 py-3 text-sm text-muted">Google sign-in isn't set up yet (VITE_GOOGLE_CLIENT_ID is empty).</p>
      )}

      {emailSignInEnabled() && <EmailSignIn />}

      {DEV_LOGIN && (
        <form onSubmit={devSignIn} className="space-y-2 rounded-soft border border-dashed border-line p-3">
          <label htmlFor="dev-email" className="block text-xs font-semibold uppercase tracking-wider text-muted">
            Local testing: sign in as any email
          </label>
          <div className="flex gap-2">
            <input
              id="dev-email"
              type="email"
              required
              value={devEmail}
              onChange={(e) => setDevEmail(e.target.value)}
              placeholder="test@gmail.com"
              className="field min-w-0 flex-1 py-2 text-sm"
            />
            <button className="btn-ghost px-4 py-2 text-sm">Sign in</button>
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
