import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";

/**
 * The same React app runs as the website and inside the Android/iOS apps.
 * - Website: calls /api on its own origin with the login cookie (Vercel forwards to the API).
 * - Apps: call the API server directly and send the login token in a header.
 */
export const isNative = () => Capacitor.isNativePlatform();
export const platform = () => Capacitor.getPlatform() as "web" | "android" | "ios";

const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? "https://roundz-api.onrender.com";

/** Where API calls go: same origin on the web, the API server in the apps. */
export const apiBase = () => (isNative() ? API_URL.replace(/\/$/, "") : "");

/* ---------- login token (apps only) ---------- */

const TOKEN_KEY = "rz_token";
let token: string | null = null;
let loaded = false;

export async function loadToken(): Promise<string | null> {
  if (!loaded && isNative()) {
    token = (await Preferences.get({ key: TOKEN_KEY })).value;
    loaded = true;
  }
  return token;
}

export async function saveToken(t: string | null) {
  token = t;
  loaded = true;
  mediaToken = null;
  if (t) await Preferences.set({ key: TOKEN_KEY, value: t });
  else await Preferences.remove({ key: TOKEN_KEY });
}

/* ---------- photo links (apps only) ---------- */

// An <img> can't send the login header, so in the apps photo links carry a short-lived photo-only token.
let mediaToken: { value: string; until: number } | null = null;

export async function ensureMediaToken(fetchToken: () => Promise<string>) {
  if (!isNative() || !(await loadToken())) return;
  if (mediaToken && mediaToken.until > Date.now()) return;
  mediaToken = { value: await fetchToken(), until: Date.now() + 12 * 3600_000 };
}

/** "/api/photos/abc" → absolute link with the photo token, in the apps. Unchanged on the web. */
export function photoSrc(url: string): string {
  if (!isNative() || !url.startsWith("/api/photos/")) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${apiBase()}${url}${mediaToken ? `${sep}mt=${encodeURIComponent(mediaToken.value)}` : ""}`;
}

/** Rewrites every photo link inside an API answer or live state, so pages need no changes. */
export function withPhotoLinks<T>(data: T): T {
  if (!isNative()) return data;
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return photoSrc(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(data) as T;
}
