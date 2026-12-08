import { vi } from "vitest";

/** A fake fetch that answers by "METHOD /path". Records every call. */
export function mockFetch(routes: Record<string, unknown | ((body: any, init: RequestInit) => unknown)>) {
  const calls: { method: string; url: string; body: any; init: RequestInit }[] = [];
  const fn = vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET";
    const path = url.replace(/^https?:\/\/[^/]+/, "").split("?")[0]!.replace(/^\/api/, "");
    const body = typeof init.body === "string" ? JSON.parse(init.body) : init.body;
    calls.push({ method, url, body, init });
    const key = Object.keys(routes).find((k) => k === `${method} ${path}`);
    if (!key) return new Response(JSON.stringify({ error: `No mock for ${method} ${path}` }), { status: 500 });
    let out = routes[key];
    if (typeof out === "function") out = await (out as (b: any, i: RequestInit) => unknown)(body, init);
    if (out instanceof Response) return out;
    return new Response(JSON.stringify(out ?? {}), { status: 200, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", fn);
  return { fn, calls };
}

export const fail = (status: number, error: string) => new Response(JSON.stringify({ error }), { status });
