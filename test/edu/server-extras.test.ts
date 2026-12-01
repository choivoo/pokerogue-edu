import { SESSION_ID_COOKIE_NAME } from "#app/constants";
import { backend } from "#app/edu/backend";
import { DEFAULT_PROFILE } from "#app/edu/profile";
import {
  bankForMe,
  bankPut,
  classReport,
  deleteAccount,
  isUuid,
  monthMvp,
  myPraise,
  noticePost,
  noticesForMe,
  praiseError,
  sendPraise,
  teacherClasses,
  weeklyTotals,
} from "#app/edu/server/extras-api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const real = { fetch: backend.fetch, url: backend.url, key: backend.key };

describe("추가 서버 호출 (extras-api)", () => {
  beforeEach(() => {
    backend.url = () => "https://example.supabase.co";
    backend.key = () => "k".repeat(40);
    document.cookie = `${SESSION_ID_COOKIE_NAME}=tok123; path=/`;
  });
  afterEach(() => {
    Object.assign(backend, real);
    document.cookie = `${SESSION_ID_COOKIE_NAME}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  });
  /** 다른 시험 파일이 남긴 협동 폴링(edu_coop_*)이 같은 fetch 로 섞일 수 있어서, 협동 호출은 빼고 본다 */
  const mine = () =>
    (backend.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(c => !String(c[0]).includes("/rpc/edu_coop_")) as [
      string,
      RequestInit,
    ][];
  const reply = (body: unknown, ok = true) =>
    vi.fn().mockResolvedValue({ ok, status: ok ? 200 : 500, json: async () => body });

  it("열쇠와 인자를 올바른 함수 이름으로 보낸다", async () => {
    backend.fetch = reply({ ok: true });
    await deleteAccount("pw1234");
    const [url, init] = mine()[0];
    expect(url).toBe("https://example.supabase.co/rest/v1/rpc/edu_delete_account");
    expect(JSON.parse(init.body as string)).toEqual({ p_token: "tok123", p_password: "pw1234" });
  });
  it("학급 현황·칭찬 호출", async () => {
    backend.fetch = reply({ ok: true, rows: [], classes: [], items: [] });
    const p = { ...DEFAULT_PROFILE, grade: 4, className: " 1 ", school: { code: "S:1", name: "시험초", region: "x" } };
    await classReport(p);
    await sendPraise("u", 3);
    const bodies = mine().map(c => JSON.parse(c[1].body as string));
    expect(bodies[0]).toEqual({ p_token: "tok123", p_school_code: "S:1", p_grade: 4, p_class_name: "1" });
    expect(bodies[1]).toEqual({ p_token: "tok123", p_to_uid: "u", p_phrase: 3 });
    expect((await teacherClasses()).ok).toBe(true);
    expect((await myPraise()).ok).toBe(true);
  });
  it("서버가 거절하면 오류 글을 그대로 전달한다", async () => {
    backend.fetch = reply({ ok: false, error: "too many today" });
    const r = await sendPraise("u", 1);
    expect(r).toMatchObject({ ok: false, error: "too many today" });
    expect(praiseError(r.error)).toContain("내일");
  });
  it("서버 연결이 안 되면 예외 없이 실패로 답한다", async () => {
    backend.fetch = vi.fn().mockRejectedValue(new Error("offline"));
    expect(await sendPraise("u", 1)).toMatchObject({ ok: false, error: "connection failed" });
  });
  it("서버가 없거나 로그인 안 했으면 호출하지 않는다", async () => {
    backend.fetch = vi.fn();
    backend.url = () => "";
    expect(await deleteAccount("x")).toMatchObject({ ok: false, error: "no server" });
    backend.url = () => "https://example.supabase.co";
    document.cookie = `${SESSION_ID_COOKIE_NAME}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    expect(await deleteAccount("x")).toMatchObject({ ok: false, error: "session not found" });
    expect(mine()).toHaveLength(0);
  });
  it("uuid 검사와 오류 문구", () => {
    expect(isUuid("11111111-1111-1111-1111-111111111111")).toBe(true);
    expect(isUuid("abc")).toBe(false);
    expect(praiseError("whatever")).toContain("다시");
  });
  it("주간 반 점수: 열쇠 없이 학교 코드만 보내고, 서버가 없으면 no server", async () => {
    backend.fetch = reply({
      week: "2026-W49",
      rows: [{ grade: 4, class_name: "1", points: 10, students: 1, average: 10 }],
    });
    const r = await weeklyTotals("S:1");
    expect(r.ok).toBe(true);
    expect(r.data?.rows[0].average).toBe(10);
    const [url, init] = mine()[0];
    expect(url).toContain("edu_weekly_class_totals");
    expect(JSON.parse(init.body as string)).toEqual({ p_school_code: "S:1" });
    backend.url = () => "";
    expect(await weeklyTotals("S:1")).toMatchObject({ ok: false, error: "no server" });
  });
  it("문제 은행·공지·MVP 호출", async () => {
    backend.fetch = reply({ ok: true, count: 1, items: [], month: "2026-12", rows: [] });
    const p = { ...DEFAULT_PROFILE, grade: 4, className: " 1 ", school: { code: "S:1", name: "시험초", region: "x" } };
    await bankPut(p, [{ prompt: "q", choices: null, answer: 1, hint: "", explanation: "" }]);
    await bankForMe();
    await noticePost(p, "안녕");
    await noticesForMe();
    const bodies = mine().map(c => [c[0].split("/").pop(), JSON.parse(c[1].body as string)]);
    expect(bodies[0]).toEqual([
      "edu_bank_put",
      {
        p_token: "tok123",
        p_school_code: "S:1",
        p_grade: 4,
        p_class_name: "1",
        p_items: [{ prompt: "q", choices: null, answer: 1, hint: "", explanation: "" }],
      },
    ]);
    expect(bodies[1]).toEqual(["edu_bank_for_me", { p_token: "tok123" }]);
    expect(bodies[2]).toEqual([
      "edu_notice_post",
      { p_token: "tok123", p_school_code: "S:1", p_grade: 4, p_class_name: "1", p_body: "안녕" },
    ]);
    expect(bodies[3]).toEqual(["edu_notice_for_me", { p_token: "tok123" }]);
    const r = await monthMvp("S:1");
    expect(r.ok).toBe(true);
    expect(mine().at(-1)![0]).toContain("edu_month_mvp");
    backend.url = () => "";
    expect(await monthMvp("S:1")).toMatchObject({ ok: false, error: "no server" });
  });
});
