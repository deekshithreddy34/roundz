import { apiBase, ensureMediaToken, isNative, loadToken, withPhotoLinks } from "./platform";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function headers(json: boolean): Promise<Record<string, string>> {
  const h: Record<string, string> = json ? { "Content-Type": "application/json" } : {};
  const t = await loadToken();
  if (t) h.Authorization = `Bearer ${t}`;
  return h;
}

/** Calls the API. Works the same on the website (cookie) and in the apps (token header). */
export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${apiBase()}/api${path}`, {
    method: init.method ?? "GET",
    credentials: isNative() ? "omit" : "same-origin",
    headers: await headers(init.body !== undefined),
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? "Something went wrong");
  return withPhotoLinks(data) as T;
}

/** In the apps, refreshes the photo-only token before pages show photos. */
export const refreshPhotoAccess = () =>
  ensureMediaToken(async () => (await api<{ token: string }>("/auth/media-token")).token);

export type Gender = "MAN" | "WOMAN" | "NON_BINARY";
export type InterestedIn = "MEN" | "WOMEN" | "EVERYONE";
export type Status = "PENDING" | "CHANGES_REQUESTED" | "APPROVED" | "REJECTED";

export type Photo = { id: string; url: string };

/** Uploads one photo (multipart). Returns the full, ordered list. */
export async function uploadPhoto(blob: Blob): Promise<Photo[]> {
  const form = new FormData();
  form.append("photo", blob, "photo.jpg");
  const res = await fetch(`${apiBase()}/api/me/photos`, {
    method: "POST",
    body: form,
    credentials: isNative() ? "omit" : "same-origin",
    headers: await headers(false),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? "Upload failed");
  return withPhotoLinks(data.photos);
}

export type Me = {
  photos: Photo[];
  reviewNote: string | null;
  id: string;
  email: string;
  avatarUrl: string | null;
  firstName: string | null;
  /** Unique @handle, lower-case, without the "@". */
  username: string | null;
  /** "YYYY-MM-DD". */
  birthDate: string | null;
  age: number | null;
  bio: string | null;
  place: Place | null;
  /** When a location was last saved, or null. */
  locationAt: string | null;
  gender: Gender | null;
  interestedIn: InterestedIn | null;
  profileComplete: boolean;
  status: Status;
  isAdmin: boolean;
};

export type ThemeTokens = {
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  like: string;
  pass: string;
  radius: string;
  fontDisplay: string;
  fontBody: string;
};

export type Theme = {
  id: string;
  name: string;
  tokens: ThemeTokens;
  art: { hero?: string; pattern?: string };
  copy: { tagline?: string };
};

export type SessionBrief = { id: string; startsAt: string; endsAt: string; minAge: number | null; maxAge: number | null };

export type NextSession = {
  /** The server's clock when it answered (ms). Older servers don't send it. */
  serverNow?: number;
  /** The very next session, whoever it's for. Its theme dresses the site. */
  session: SessionBrief | null;
  /** The next few sessions, soonest first. Older servers don't send it. */
  upcoming?: SessionBrief[];
  theme: Theme;
};

export type PlaceKind = "COLLEGE" | "WORK" | "HANGOUT";
export type Place = { kind: PlaceKind; name: string };
export const placeLead: Record<PlaceKind, string> = { COLLEGE: "Studies at", WORK: "Works at", HANGOUT: "Often at" };
