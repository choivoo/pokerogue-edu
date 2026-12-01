import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

/** 서비스 워커 파일을 가짜 환경(self, caches, fetch)에서 그대로 실행해서 동작을 확인한다 */
function loadSw(opts: { origin?: string; existing?: string[] } = {}) {
  const origin = opts.origin ?? "https://site.example";
  const stores = new Map<string, Map<string, Response>>();
  for (const name of opts.existing ?? []) {
    stores.set(name, new Map());
  }
  const listeners: Record<string, (e: unknown) => void> = {};
  const net = { online: true, calls: [] as string[] };
  const mkRes = (body: string, ok = true, type = "basic") =>
    ({
      ok,
      type,
      body,
      clone() {
        return mkRes(body, ok, type);
      },
    }) as unknown as Response;
  const fakeCaches = {
    keys: async () => [...stores.keys()],
    delete: async (k: string) => stores.delete(k),
    open: async (name: string) => {
      const m = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, m);
      return {
        match: async (req: { url: string }) => m.get(req.url),
        put: async (req: { url: string }, res: Response) => void m.set(req.url, res),
      };
    },
  };
  const fakeFetch = vi.fn(async (req: { url: string }) => {
    net.calls.push(req.url);
    if (!net.online) {
      throw new Error("offline");
    }
    return mkRes(`net:${req.url}`);
  });
  const self = {
    location: { origin },
    addEventListener: (t: string, f: (e: unknown) => void) => void (listeners[t] = f),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn(async () => {}) },
  };
  const code = readFileSync("scripts/pages/sw.js", "utf8").replaceAll("__BUILD_ID__", "v2");
  new Function("self", "caches", "fetch", code)(self, fakeCaches, fakeFetch);
  const fire = async (req: { url: string; method?: string }) => {
    let promise: Promise<Response> | undefined;
    listeners.fetch({ request: { method: "GET", ...req }, respondWith: (p: Promise<Response>) => void (promise = p) });
    return promise ? await promise : undefined;
  };
  return { self, listeners, stores, net, fire, fakeFetch };
}

describe("오프라인 캐시(서비스 워커)", () => {
  it("설치하면 바로 쓰기 시작하고, 활성화하면 예전 배포의 저장본만 지운다", async () => {
    const t = loadSw({ existing: ["pkr-edu-v1", "pkr-edu-v2", "other-app"] });
    t.listeners.install({});
    expect(t.self.skipWaiting).toHaveBeenCalled();
    let p: Promise<unknown> | undefined;
    t.listeners.activate({ waitUntil: (x: Promise<unknown>) => void (p = x) });
    await p;
    expect([...t.stores.keys()].sort()).toEqual(["other-app", "pkr-edu-v2"]); // 남의 저장본은 건드리지 않는다
    expect(t.self.clients.claim).toHaveBeenCalled();
  });
  it("POST·다른 주소(서버 Supabase 등)는 건드리지 않는다(respondWith 없음)", async () => {
    const t = loadSw();
    expect(await t.fire({ url: "https://site.example/a.png", method: "POST" })).toBeUndefined();
    expect(await t.fire({ url: "https://abc.supabase.co/rest/v1/rpc/edu_login" })).toBeUndefined();
    expect(t.fakeFetch).not.toHaveBeenCalled();
  });
  it("그림·소리: 처음엔 받아서 저장하고, 다음부터는 인터넷 없이 저장본을 쓴다", async () => {
    const t = loadSw();
    const url = "https://site.example/play/images/pokemon/25.png";
    expect(((await t.fire({ url })) as unknown as { body: string }).body).toBe(`net:${url}`);
    t.net.online = false;
    expect(((await t.fire({ url })) as unknown as { body: string }).body).toBe(`net:${url}`); // 저장본
    expect(t.net.calls).toHaveLength(1); // 두 번째는 인터넷을 쓰지 않았다
  });
  it("화면·스크립트: 인터넷이 되면 항상 새것, 끊기면 저장본, 저장본도 없으면 실패", async () => {
    const t = loadSw();
    const url = "https://site.example/play/assets/index-abc.js";
    await t.fire({ url });
    t.net.online = true;
    await t.fire({ url });
    expect(t.net.calls).toHaveLength(2); // 매번 인터넷을 먼저 쓴다
    t.net.online = false;
    expect(((await t.fire({ url })) as unknown as { body: string }).body).toBe(`net:${url}`);
    await expect(t.fire({ url: "https://site.example/play/never-cached.js" })).rejects.toThrow("offline");
  });
  it("실패한 응답(404 등)이나 다른 종류의 응답은 저장하지 않는다", async () => {
    const t = loadSw();
    t.fakeFetch.mockResolvedValueOnce({ ok: false, type: "basic", clone: () => ({}) } as unknown as Response);
    await t.fire({ url: "https://site.example/play/images/missing.png" });
    expect([...(t.stores.get("pkr-edu-v2")?.keys() ?? [])]).toEqual([]);
  });
});
