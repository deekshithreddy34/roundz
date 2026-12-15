import * as SecureStore from "expo-secure-store";
import { DEMO, getDemoToken, setDemoToken } from "@/demo/server";

/**
 * The login token from POST /api/auth/google|apple (with `app: true`). It's what the website keeps in
 * a cookie; here it lives in the phone's keychain / keystore and goes out as "Authorization: Bearer …".
 */
const KEY = "rz_token";
let token: string | null = null;
let loaded = false;

export async function loadToken(): Promise<string | null> {
  if (DEMO) return getDemoToken();
  if (!loaded) {
    token = await SecureStore.getItemAsync(KEY).catch(() => null);
    loaded = true;
  }
  return token;
}

export async function saveToken(value: string | null): Promise<void> {
  if (DEMO) return setDemoToken(value);
  token = value;
  loaded = true;
  if (value) await SecureStore.setItemAsync(KEY, value);
  else await SecureStore.deleteItemAsync(KEY).catch(() => {});
}
