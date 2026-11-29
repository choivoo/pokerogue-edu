import { backend } from "#app/edu/backend";
import { diagnoseCoop } from "#app/edu/diagnose";
import { afterEach, describe, expect, it, vi } from "vitest";

const real = backend.fetch;
const reply = (status: number, body: string) =>
  vi.fn().mockResolvedValue({ ok: status < 400, status, text: async () => body });

describe("협동 서버 점검(?diag)", () => {
  afterEach(() => {
    backend.fetch = real;
    vi.unstubAllEnvs();
  });

  it("설치된 서버: 가짜 열쇠로 불러 보면 'session not found' → 정상", async () => {
    backend.fetch = reply(200, '{"ok":false,"error":"session not found"}');
    const r = await diagnoseCoop("https://x.supabase.co");
    expect(r.line.ok).toBe(true);
    expect(r.line.detail).toContain("1.0.1");
  });
  it("협동 SQL 이 없으면 coop.sql 을 Run 하라고 알려 준다", async () => {
    backend.fetch = reply(404, '{"code":"PGRST202","message":"Could not find the function public.edu_coop_mine"}');
    const r = await diagnoseCoop("https://x.supabase.co");
    expect(r.line.ok).toBe(false);
    expect(r.tip).toContain("coop.sql");
  });
  it("진단은 데이터를 만들거나 바꾸는 함수를 부르지 않는다 (읽기 전용 함수 하나만)", async () => {
    const f = reply(200, '{"ok":false,"error":"session not found"}');
    backend.fetch = f;
    await diagnoseCoop("https://x.supabase.co");
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0][0])).toContain("/rpc/edu_coop_mine");
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ p_token: "diag" });
  });
  it("서버에 닿지 않으면 그렇게 알려 준다", async () => {
    backend.fetch = vi.fn().mockRejectedValue(new Error("net"));
    const r = await diagnoseCoop("https://x.supabase.co");
    expect(r.line.ok).toBe(false);
    expect(r.line.detail).toContain("닿지 않아요");
  });
});
