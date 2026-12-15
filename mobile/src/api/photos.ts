import { useSyncExternalStore } from "react";
import { api } from "./client";
import { API_URL } from "./config";
import { loadToken } from "./token";

/*
 * Photos are never public. The server only serves /api/photos/:id to the owner, a matched partner and the
 * partner in a live round. An image can't send the login header, so (exactly like the Capacitor app) photo
 * links carry a photo-only "media token" as ?mt=…, which opens photos and nothing else and expires in a day.
 */

let mediaToken: { value: string; until: number } | null = null;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Fetches a media token if there isn't a fresh one. Refreshed after 12 h (the server's lasts 24 h). */
export async function ensureMediaToken(): Promise<void> {
  if (!(await loadToken())) return;
  if (mediaToken && mediaToken.until > Date.now()) return;
  pending ??= api<{ token: string }>("/auth/media-token")
    .then(({ token }) => {
      mediaToken = { value: token, until: Date.now() + 12 * 3600_000 };
      notify();
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}

/** On sign-out, so the next person never reuses it. */
export function clearMediaToken() {
  mediaToken = null;
  notify();
}

/** "/api/photos/abc" → "https://api…/api/photos/abc?mt=…". Anything else is left alone. */
export function photoUrl(url: string, token: string | null = mediaToken?.value ?? null): string {
  if (!url.startsWith("/api/photos/")) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${API_URL}${url}${token ? `${sep}mt=${encodeURIComponent(token)}` : ""}`;
}

/** The current media token, re-rendering when it changes. */
export function useMediaToken(): string | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => mediaToken?.value ?? null,
  );
}
