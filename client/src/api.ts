export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init.method ?? "GET",
    credentials: "same-origin",
    headers: init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? "Something went wrong");
  return data as T;
}

export type Gender = "MAN" | "WOMAN" | "NON_BINARY";
export type InterestedIn = "MEN" | "WOMEN" | "EVERYONE";
export type Status = "PENDING" | "CHANGES_REQUESTED" | "APPROVED" | "REJECTED";

export type Photo = { id: string; url: string };

/** Uploads one photo (multipart). Returns the full, ordered list. */
export async function uploadPhoto(blob: Blob): Promise<Photo[]> {
  const form = new FormData();
  form.append("photo", blob, "photo.jpg");
  const res = await fetch("/api/me/photos", { method: "POST", body: form, credentials: "same-origin" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? "Upload failed");
  return data.photos;
}

export type Me = {
  photos: Photo[];
  reviewNote: string | null;
  id: string;
  email: string;
  avatarUrl: string | null;
  firstName: string | null;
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

export type NextSession = {
  session: { id: string; startsAt: string; endsAt: string } | null;
  theme: Theme;
};

export type PlaceKind = "COLLEGE" | "WORK" | "HANGOUT";
export type Place = { kind: PlaceKind; name: string };
export const placeLead: Record<PlaceKind, string> = { COLLEGE: "Studies at", WORK: "Works at", HANGOUT: "Often at" };
