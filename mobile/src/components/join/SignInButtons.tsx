import { useState } from "react";
import { Platform, View } from "react-native";
import { emailSignInEnabled } from "@/api";
import { useAuth } from "@/auth/AuthProvider";
import { signInErrorMessage, signInWithApple, signInWithGoogle } from "@/auth/signIn";
import { Button, ErrorText } from "../ui";
import { EmailSignIn } from "./EmailSignIn";

/**
 * The phone's own Google sign-in, plus Sign in with Apple on iPhone (App Store rule), then the Roundz
 * login token is kept in secure storage. Email sign-in shows only when EXPO_PUBLIC_EMAIL_SIGNIN=true.
 */
export function SignInButtons() {
  const { signedIn } = useAuth();
  const [busy, setBusy] = useState<"google" | "apple" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(provider: "google" | "apple") {
    setBusy(provider);
    setError(null);
    try {
      const token = provider === "google" ? await signInWithGoogle() : await signInWithApple();
      await signedIn(token);
    } catch (e) {
      setError(signInErrorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ gap: 12 }}>
      <Button title="Continue with Google" busy={busy === "google"} busyTitle="Signing in…" disabled={busy !== null} onPress={() => run("google")} />
      {Platform.OS === "ios" && (
        <Button title="Continue with Apple" variant="ghost" busy={busy === "apple"} busyTitle="Signing in…" disabled={busy !== null} onPress={() => run("apple")} />
      )}
      {error && <ErrorText>{error}</ErrorText>}
      {emailSignInEnabled() && (
        <View style={{ paddingTop: 6 }}>
          <EmailSignIn />
        </View>
      )}
    </View>
  );
}
