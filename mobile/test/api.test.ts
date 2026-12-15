/* The HTTP client: Bearer token, the server's error messages, multipart photo upload, access-checked photo links. */
import { api, ApiError, uploadPhoto } from "@/api/client";
import { clearMediaToken, ensureMediaToken, photoUrl } from "@/api/photos";
import { saveToken } from "@/api/token";

const API = "https://roundz-api.onrender.com";
const fetchMock = jest.fn();

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });

beforeEach(async () => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
  clearMediaToken();
  await saveToken(null);
});

it("calls {API_URL}/api with the login token as a Bearer header and a JSON body", async () => {
  await saveToken("tok");
  fetchMock.mockResolvedValue(reply(200, { ok: true }));
  await api("/me/bio", { method: "PUT", body: { bio: "hi" } });
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe(`${API}/api/me/bio`);
  expect(init.method).toBe("PUT");
  expect(init.headers).toMatchObject({ Authorization: "Bearer tok", "Content-Type": "application/json" });
  expect(init.body).toBe(JSON.stringify({ bio: "hi" }));
});

it("sends no Authorization header when signed out", async () => {
  fetchMock.mockResolvedValue(reply(200, {}));
  await api("/sessions/next");
  expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
});

it("errors carry the server's message and status", async () => {
  fetchMock.mockResolvedValue(reply(400, { error: "That username is taken" }));
  const err = (await api("/me/profile", { method: "PUT", body: {} }).catch((e: unknown) => e)) as ApiError;
  expect(err).toBeInstanceOf(ApiError);
  expect(err.status).toBe(400);
  expect(err.message).toBe("That username is taken");
});

it("no connection gives a plain message", async () => {
  fetchMock.mockRejectedValue(new TypeError("Network request failed"));
  await expect(api("/me")).rejects.toMatchObject({ status: 0, message: "Can't reach Roundz. Check your connection and try again." });
});

it("uploads a photo as multipart field 'photo' to POST /api/me/photos and returns the list", async () => {
  await saveToken("tok");
  fetchMock.mockResolvedValue(reply(200, { photos: [{ id: "a", url: "/api/photos/a" }] }));
  const list = await uploadPhoto({ uri: "file:///shrunk.jpg", name: "photo.jpg", type: "image/jpeg" });
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe(`${API}/api/me/photos`);
  expect(init.method).toBe("POST");
  expect(init.body).toBeInstanceOf(FormData);
  expect(init.headers.Authorization).toBe("Bearer tok");
  expect(init.headers["Content-Type"]).toBeUndefined(); // the boundary is set by fetch
  expect(list).toEqual([{ id: "a", url: "/api/photos/a" }]);
});

describe("photo links", () => {
  it("only server photo paths get the API host and the photo-only media token", () => {
    expect(photoUrl("/api/photos/abc", "m t")).toBe(`${API}/api/photos/abc?mt=m%20t`);
    expect(photoUrl("/api/photos/abc?v=2", "mt")).toBe(`${API}/api/photos/abc?v=2&mt=mt`);
    expect(photoUrl("https://lh3.googleusercontent.com/x", "mt")).toBe("https://lh3.googleusercontent.com/x");
  });

  it("the media token is fetched once and reused, and forgotten on sign-out", async () => {
    await saveToken("tok");
    fetchMock.mockResolvedValue(reply(200, { token: "media-1" }));
    await ensureMediaToken();
    await ensureMediaToken();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/api/auth/media-token`);
    expect(photoUrl("/api/photos/a")).toBe(`${API}/api/photos/a?mt=media-1`);
    clearMediaToken();
    expect(photoUrl("/api/photos/a")).toBe(`${API}/api/photos/a`);
  });

  it("isn't fetched when signed out", async () => {
    await ensureMediaToken();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
