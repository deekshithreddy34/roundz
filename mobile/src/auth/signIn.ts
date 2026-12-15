import { Platform } from "react-native";
import { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } from "@react-native-google-signin/google-signin";
import * as AppleAuthentication from "expo-apple-authentication";
import { api, GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from "@/api";
import { DEMO, demoSignIn } from "@/demo/server";

/*
 * Native sign-in, then trade the result for a Roundz login token, with the exact request bodies the
 * Capacitor app sends (client/src/components/NativeSignIn.tsx):
 *   POST /api/auth/google { credential: <Google ID token>, app: true }
 *   POST /api/auth/apple  { identityToken, firstName?, app: true }
 * Both answer { ok: true, token } for apps.
 */

/** The person closed the sign-in sheet. Not worth an error message. */
export class SignInCancelled extends Error {
  constructor() {
    super("Sign-in cancelled");
  }
}

let configured = false;
function configureGoogle() {
  if (configured) return;
  // We only need the ID token (no Google API access). Its audience is the web client, like the server expects.
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, iosClientId: GOOGLE_IOS_CLIENT_ID, offlineAccess: false });
  configured = true;
}

export async function signInWithGoogle(): Promise<string> {
  if (DEMO) return demoSignIn();
  configureGoogle();
  try {
    if (Platform.OS === "android") await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) throw new SignInCancelled();
    const idToken = res.data.idToken;
    if (!idToken) throw new Error("Google didn't return a sign-in. Try again.");
    const { token } = await api<{ token: string }>("/auth/google", { method: "POST", body: { credential: idToken, app: true } });
    return token;
  } catch (e) {
    if (isErrorWithCode(e) && e.code === statusCodes.SIGN_IN_CANCELLED) throw new SignInCancelled();
    throw e;
  }
}

export async function signInWithApple(): Promise<string> {
  if (DEMO) return demoSignIn();
  let cred: AppleAuthentication.AppleAuthenticationCredential;
  try {
    cred = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
    });
  } catch (e) {
    if ((e as { code?: string })?.code === "ERR_REQUEST_CANCELED") throw new SignInCancelled();
    throw e;
  }
  if (!cred.identityToken) throw new Error("Apple didn't return a sign-in. Try again.");
  const { token } = await api<{ token: string }>("/auth/apple", {
    method: "POST",
    body: { identityToken: cred.identityToken, firstName: cred.fullName?.givenName ?? undefined, app: true },
  });
  return token;
}

/** Signs out of Google on the device too, so the next sign-in shows the account picker. */
export async function signOutOfGoogle() {
  if (!configured) return;
  await GoogleSignin.signOut().catch(() => {});
}

/**
 * What to show for a failed sign-in, or null when the person simply closed the sheet.
 * Google setup problems (wrong SHA-1, missing client) come with a code; show it, it explains what's wrong.
 */
export function signInErrorMessage(e: unknown): string | null {
  if (e instanceof SignInCancelled) return null;
  if (isErrorWithCode(e)) {
    if (e.code === statusCodes.IN_PROGRESS) return null;
    if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) return "Google Play services isn't available on this phone.";
    return `${e.message || "Sign-in failed. Try again."} [${e.code}]`;
  }
  return (e as Error)?.message || "Sign-in failed. Try again.";
}
