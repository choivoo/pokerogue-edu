import { SESSION_ID_COOKIE_NAME } from "#app/constants";
import { backend } from "#app/edu/backend";
import { isEnabled } from "#app/edu/infra/flags";
import { HEARTBEAT_MAX_MS, HEARTBEAT_MS, startPresence } from "#app/edu/server/presence";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("접속 신호 (관리자 동시 접속 확인)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const ok = async () => ({ ok: true });

  it("시작하자마자 한 번, 그 뒤 1분마다 보낸다", async () => {
    const send = vi.fn(ok);
    const stop = startPresence({ send });
    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS - 1);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS * 3);
    expect(send).toHaveBeenCalledTimes(5);
    stop();
  });
  it("멈추면 더 보내지 않는다", async () => {
    const send = vi.fn(ok);
    const stop = startPresence({ send });
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS);
    stop();
    const n = send.mock.calls.length;
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS * 10);
    expect(send).toHaveBeenCalledTimes(n);
  });
  it("탭이 숨겨져 있으면 보내지 않고, 다시 보이면 이어서 보낸다", async () => {
    let shown = false;
    const send = vi.fn(ok);
    const stop = startPresence({ send, visible: () => shown });
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS * 3);
    expect(send).not.toHaveBeenCalled();
    shown = true;
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS);
    expect(send).toHaveBeenCalledTimes(1);
    stop();
  });
  it("실패가 이어지면 간격이 2배씩 늘어 최대 5분에서 멈추고, 성공하면 1분으로 돌아온다", async () => {
    let fail = true;
    const send = vi.fn(async () => (fail ? { ok: false, error: "connection failed" } : { ok: true }));
    const stop = startPresence({ send });
    await vi.advanceTimersByTimeAsync(0); // 1번째(실패)
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS * 2 - 1); // 다음은 2분 뒤
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS * 4); // 그다음 4분
    expect(send).toHaveBeenCalledTimes(3);
    // 아무리 실패해도 5분을 넘기지 않는다
    for (let i = 0; i < 4; i++) {
      await vi.advanceTimersByTimeAsync(HEARTBEAT_MAX_MS);
    }
    const before = send.mock.calls.length;
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MAX_MS);
    expect(send.mock.calls.length).toBe(before + 1);
    fail = false;
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MAX_MS); // 성공 → 1분 간격으로 복귀
    const afterOk = send.mock.calls.length;
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS);
    expect(send.mock.calls.length).toBe(afterOk + 1);
    stop();
  });
  it("예외가 나도 멈추지 않고 간격만 늘린다", async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue({ ok: true });
    const stop = startPresence({ send });
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS * 2);
    expect(send).toHaveBeenCalledTimes(2);
    stop();
  });
  it("서버가 없거나 로그인 전이면 실패로 치지 않아 간격을 늘리지 않는다", async () => {
    const send = vi.fn(async () => ({ ok: false, error: "no server" }));
    const stop = startPresence({ send });
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS * 3);
    expect(send).toHaveBeenCalledTimes(4); // 0, 1, 2, 3분
    stop();
  });
  it("기능 플래그로 끌 수 있다 (?flags=-presence)", () => {
    expect(isEnabled("presence", "")).toBe(true);
    expect(isEnabled("presence", "?flags=-presence")).toBe(false);
  });
});

describe("접속 신호 호출 내용 (실제 호출 경로)", () => {
  const real = { fetch: backend.fetch, url: backend.url, key: backend.key };
  beforeEach(() => {
    backend.url = () => "https://example.supabase.co";
    backend.key = () => "k".repeat(40);
  });
  afterEach(() => {
    Object.assign(backend, real);
    document.cookie = `${SESSION_ID_COOKIE_NAME}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  });
  it("로그인했으면 열쇠만 담아 edu_heartbeat 를 부른다(이름·학교 등은 보내지 않는다)", async () => {
    document.cookie = `${SESSION_ID_COOKIE_NAME}=tok123; path=/`;
    const calls: [string, RequestInit][] = [];
    backend.fetch = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push([url, init as RequestInit]);
      return { ok: true, status: 200, json: async () => ({ ok: true }) } as Response;
    });
    const { heartbeat } = await import("#app/edu/server/extras-api");
    expect(await heartbeat()).toMatchObject({ ok: true });
    const hb = calls.find(c => c[0].endsWith("/rpc/edu_heartbeat"))!;
    expect(JSON.parse(hb[1].body as string)).toEqual({ p_token: "tok123" });
  });
  it("로그인 전이거나 서버가 없으면 아무것도 보내지 않는다", async () => {
    backend.fetch = vi.fn();
    const { heartbeat } = await import("#app/edu/server/extras-api");
    expect(await heartbeat()).toMatchObject({ ok: false, error: "session not found" });
    backend.url = () => "";
    expect(await heartbeat()).toMatchObject({ ok: false, error: "no server" });
    const mine = (backend.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(c =>
      String(c[0]).includes("edu_heartbeat"),
    );
    expect(mine).toHaveLength(0);
  });
});
