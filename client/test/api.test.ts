import { beforeEach, describe, expect, it, vi } from "vitest";
import { fail, mockFetch } from "./helpers";

/* The same code runs on the website and in the apps; these tests flip between the two. */
const native = { value: false };
const store = new Map<string, string>();
vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => native.value, getPlatform: () => (native.value ? "android" : "web") },
}));
vi.mock("@capacitor/preferences", () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: store.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => void store.set(key, value),
    remove: async ({ key }: { key: string }) => void store.delete(key),
  },
}));

async function load() {
  vi.resetModules();
  const api = await import("../src/api");
  const platform = await import("../src/platform");
  return { ...api, ...platform };
}

beforeEach(() => {
  native.value = false;
  store.clear();
});

describe("on the website", () => {
  it("calls /api on the same site with the cookie, and leaves photo links alone", async () => {
    const { api } = await load();
    const { calls } = mockFetch({ "GET /me": { photos: [{ id: "p", url: "/api/photos/p" }] } });
    const me = await api<{ photos: { url: string }[] }>("/me");
    expect(calls[0]!.url).toBe("/api/me");
    expect(calls[0]!.init.credentials).toBe("same-origin");
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBeUndefined();
    expect(me.photos[0]!.url).toBe("/api/photos/p");
  });

  it("sends JSON bodies", async () => {
    const { api } = await load();
    const { calls } = mockFetch({ "PUT /me/bio": { ok: true } });
    await api("/me/bio", { method: "PUT", body: { bio: "hi" } });
    expect(calls[0]!.body).toEqual({ bio: "hi" });
    expect((calls[0]!.init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
  });

  it("turns server errors into readable messages", async () => {
    const { api, ApiError } = await load();
    mockFetch({ "GET /me": fail(401, "Not signed in") });
    const err = await api("/me").catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(401);
    expect(err.message).toBe("Not signed in");
  });

  it("falls back to a generic message when the server says nothing", async () => {
    const { api } = await load();
    mockFetch({ "GET /me": new Response("oops", { status: 500 }) });
    await expect(api("/me")).rejects.toThrow("Something went wrong");
  });
});

describe("in the apps", () => {
  it("calls the API server directly with the saved token", async () => {
    native.value = true;
    store.set("rz_token", "tok123");
    const { api } = await load();
    const { calls } = mockFetch({ "GET /me": { ok: true } });
    await api("/me");
    expect(calls[0]!.url).toBe("https://roundz-api.onrender.com/api/me");
    expect(calls[0]!.init.credentials).toBe("omit");
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe("Bearer tok123");
  });

  it("adds the photo token to every photo link, even nested", async () => {
    native.value = true;
    store.set("rz_token", "tok123");
    const { api, refreshPhotoAccess } = await load();
    mockFetch({
      "GET /auth/media-token": { token: "media9" },
      "GET /matches": [{ partner: { photos: ["/api/photos/a", "/api/photos/b"] }, note: "keep me" }],
    });
    await refreshPhotoAccess();
    const rows = await api<{ partner: { photos: string[] }; note: string }[]>("/matches");
    expect(rows[0]!.partner.photos).toEqual([
      "https://roundz-api.onrender.com/api/photos/a?mt=media9",
      "https://roundz-api.onrender.com/api/photos/b?mt=media9",
    ]);
    expect(rows[0]!.note).toBe("keep me");
  });

  it("asks for a photo token only once while it's fresh, and not when signed out", async () => {
    native.value = true;
    const { refreshPhotoAccess, saveToken } = await load();
    const { calls } = mockFetch({ "GET /auth/media-token": { token: "m" } });
    await refreshPhotoAccess();
    expect(calls).toHaveLength(0); // no login yet
    await saveToken("tok");
    await refreshPhotoAccess();
    await refreshPhotoAccess();
    expect(calls).toHaveLength(1);
  });

  it("keeps the login token between launches and forgets it on sign out", async () => {
    native.value = true;
    let p = await load();
    await p.saveToken("abc");
    expect(store.get("rz_token")).toBe("abc");
    p = await load();
    expect(await p.loadToken()).toBe("abc");
    await p.saveToken(null);
    expect(store.has("rz_token")).toBe(false);
  });

  it("uploads photos to the API server with the token", async () => {
    native.value = true;
    store.set("rz_token", "tok123");
    const { uploadPhoto } = await load();
    const { calls } = mockFetch({ "POST /me/photos": { photos: [{ id: "1", url: "/api/photos/1" }] } });
    const photos = await uploadPhoto(new Blob(["x"]));
    expect(calls[0]!.url).toBe("https://roundz-api.onrender.com/api/me/photos");
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe("Bearer tok123");
    expect(photos[0]!.url).toMatch(/^https:\/\/roundz-api\.onrender\.com\/api\/photos\/1/);
  });
});

describe("photo links", () => {
  it("leaves non-photo strings and web links unchanged", async () => {
    native.value = true;
    const { photoSrc } = await load();
    expect(photoSrc("https://example.com/x.jpg")).toBe("https://example.com/x.jpg");
    expect(photoSrc("hello")).toBe("hello");
  });
});
