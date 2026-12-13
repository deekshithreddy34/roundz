import { useEffect, useState } from "react";
import { SocialLogin } from "@capgo/capacitor-social-login";
import { api } from "../api";
import { useAuth } from "../auth";
import { platform, saveToken } from "../platform";
import { EmailSignIn, emailSignInEnabled } from "./EmailSignIn";

const WEB_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
const IOS_CLIENT_ID = import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID as string | undefined;
const APPLE_CLIENT_ID = import.meta.env.VITE_APPLE_CLIENT_ID as string | undefined;

let ready: Promise<void> | null = null;
function init() {
  ready ??= SocialLogin.initialize({
    google: {
      webClientId: WEB_CLIENT_ID,
      iOSClientId: IOS_CLIENT_ID,
      iOSServerClientId: WEB_CLIENT_ID,
      mode: "online",
      // We only need the sign-in itself (the ID token), not access to Google APIs. Skipping that extra
      // step avoids a known hang on Android.
      skipAuthOnlyAuthorizationAfterSignIn: true,
    },
    apple: platform() === "ios" ? { clientId: APPLE_CLIENT_ID } : undefined,
  });
  return ready;
}

/**
 * Sign-in inside the Android/iOS apps. Google blocks its web button inside apps, so this uses the
 * phone's own Google (and on iPhone, Apple) sign-in, then trades the result for a Roundz login token.
 */
export function NativeSignIn() {
  const { refresh } = useAuth();
  const [busy, setBusy] = useState<"google" | "apple" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    init().catch((e) => setError(e?.message ?? "Sign-in isn't available"));
  }, []);

  async function signIn(provider: "google" | "apple") {
    setBusy(provider);
    setError(null);
    try {
      await init();
      let token: string;
      if (provider === "google") {
        // Android always includes email and profile, and rejects a scopes list unless the app's
        // MainActivity is modified for it. iPhone needs them asked for.
        const res = await SocialLogin.login({ provider: "google", options: platform() === "ios" ? { scopes: ["email", "profile"] } : {} });
        const idToken = "idToken" in res.result ? res.result.idToken : null;
        if (!idToken) throw new Error("Google didn't return a sign-in. Try again.");
        token = (await api<{ token: string }>("/auth/google", { method: "POST", body: { credential: idToken, app: true } })).token;
      } else {
        const res = await SocialLogin.login({ provider: "apple", options: { scopes: ["email", "name"] } });
        const r = res.result as { idToken: string | null; profile?: { givenName?: string | null } };
        if (!r.idToken) throw new Error("Apple didn't return a sign-in. Try again.");
        token = (
          await api<{ token: string }>("/auth/apple", {
            method: "POST",
            body: { identityToken: r.idToken, firstName: r.profile?.givenName ?? undefined, app: true },
          })
        ).token;
      }
      await saveToken(token);
      await refresh();
    } catch (e) {
      const msg = (e as Error)?.message ?? "";
      // Closing the sign-in sheet isn't an error worth showing. But Google also reports some setup
      // problems as "cancelled" with a code like [16] or [28444]; show those, they explain what's wrong.
      const userClosed = /cancel/i.test(msg) && !/\[\d+\]/.test(msg);
      if (!userClosed) setError(msg || "Sign-in failed. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      <button type="button" onClick={() => signIn("google")} disabled={busy !== null} className="btn-primary w-full">
        {busy === "google" ? "Signing in…" : "Continue with Google"}
      </button>
      {platform() === "ios" && (
        <button type="button" onClick={() => signIn("apple")} disabled={busy !== null} className="btn-ghost w-full">
          {busy === "apple" ? "Signing in…" : "Continue with Apple"}
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-accent">
          {error}
        </p>
      )}
      {emailSignInEnabled() && (
        <div className="pt-2">
          <EmailSignIn />
        </div>
      )}
    </div>
  );
}
