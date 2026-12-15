import { API_URL } from "./config";
import { loadToken } from "./token";
import { DEMO, demoApi, demoUpload } from "@/demo/server";
import { ApiError } from "./errors";
import type { Photo } from "./types";

export { ApiError };

async function headers(json: boolean): Promise<Record<string, string>> {
  const h: Record<string, string> = { Accept: "application/json" };
  if (json) h["Content-Type"] = "application/json";
  const t = await loadToken();
  if (t) h.Authorization = `Bearer ${t}`;
  return h;
}

async function read<T>(res: Response, fallback: string): Promise<T> {
  if (res.status === 204) return undefined as T;
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new ApiError(res.status, data.error ?? fallback);
  return data as T;
}

/** Calls the Roundz API with the login token, like the current apps do. Errors carry the server's message. */
export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  if (DEMO) return demoApi<T>(path, init);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method: init.method ?? "GET",
      headers: await headers(init.body !== undefined),
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Can't reach Roundz. Check your connection and try again.");
  }
  return read<T>(res, "Something went wrong");
}

/** A picked image on the device, ready to upload. */
export type LocalImage = { uri: string; name?: string; type?: string };

/** Uploads one photo as multipart "photo", like the website. Returns the full, ordered list. */
export async function uploadPhoto(image: LocalImage): Promise<Photo[]> {
  if (DEMO) return demoUpload(image.uri);
  const form = new FormData();
  // React Native's FormData sends a file from its uri.
  form.append("photo", { uri: image.uri, name: image.name ?? "photo.jpg", type: image.type ?? "image/jpeg" } as unknown as Blob);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/me/photos`, { method: "POST", body: form, headers: await headers(false) });
  } catch {
    throw new ApiError(0, "Upload failed. Check your connection and try again.");
  }
  return (await read<{ photos: Photo[] }>(res, "Upload failed")).photos;
}
