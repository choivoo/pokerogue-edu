import { SESSION_ID_COOKIE_NAME } from "#app/constants";
import { backend } from "#app/edu/backend";
import { loadAttempts, recordAttempt } from "#app/edu/learn/history";
import { REPORT_OVERLAY_ID, showReport } from "#app/edu/learn/report-ui";
import { saveProfile } from "#app/edu/profile";
import { loadStats } from "#app/edu/stats";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DAY = 86_400_000;
const text = () => document.getElementById(REPORT_OVERLAY_ID)?.textContent ?? "";
const btn = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>(`#${REPORT_OVERLAY_ID} button`)].find(b =>
    b.textContent?.includes(label),
  )!;

/** 시험 환경의 localStorage 는 key() 가 없어서, 실제 브라우저처럼 동작하는 저장소로 바꾼다 */
function installStorage(): void {
  const m = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  });
}

describe("학습 리포트 화면", () => {
  const realCreate = URL.createObjectURL;
  const realRevoke = URL.revokeObjectURL;
  afterEach(() => {
    // 시험 파일끼리 window 를 공유하므로, 열어 둔 화면과 키 리스너·가짜 저장소를 남기지 않는다
    document.body.innerHTML = "";
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" })); // 닫힌 화면의 리스너가 스스로 빠진다
    document.documentElement.classList.remove("edu-contrast");
    document.documentElement.style.removeProperty("--edu-font");
    vi.unstubAllGlobals();
    URL.createObjectURL = realCreate;
    URL.revokeObjectURL = realRevoke;
  });
  beforeEach(() => {
    installStorage();
    document.body.innerHTML = "";
  });
  const seed = (now: number) => {
    for (let i = 0; i < 4; i++) {
      recordAttempt("u", {
        at: now - DAY * 2 + i,
        subject: "math",
        kind: "fraction",
        level: 2,
        perfect: i === 0,
        misses: 1,
        hints: 0,
        ms: 4000,
      });
    }
  };
  it("약한 유형과 복습할 유형, 이번 주 풀이를 보여 준다", () => {
    const now = new Date(2026, 11, 3, 12).getTime();
    seed(now);
    showReport({ username: "u", now });
    expect(text()).toContain("fraction");
    expect(text()).toContain("한 번에 맞힌 비율 25%");
    expect(text()).toContain("오늘 복습할 유형");
    expect(text()).toMatch(/이번 주 푼 문제\s*4 \/ 20/);
  });
  it("기록이 없어도 열린다", () => {
    showReport({ username: "nobody" });
    expect(text()).toContain("아직 약한 유형이 없어요");
  });
  it("지우기는 두 번 눌러야 지워지고, 다른 계정은 남는다", () => {
    seed(Date.now());
    saveProfile("other", { grade: 3 } as never);
    showReport({ username: "u" });
    btn("지우기").click();
    expect(loadAttempts("u")).toHaveLength(4);
    btn("정말").click();
    expect(loadAttempts("u")).toHaveLength(0);
    expect(localStorage.getItem("pkr_edu_profile:other")).not.toBeNull();
    expect(text()).toContain("지웠어요");
  });
  it("백업 받기는 파일을 만들어 내려받는다", () => {
    const create = vi.fn(() => "blob:x");
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    showReport({ username: "u" });
    btn("백업 받기").click();
    expect(create).toHaveBeenCalledTimes(1);
    expect(text()).toContain("백업 파일을 저장했어요");
    expect(loadStats("u").math.points).toBe(0);
  });
  it("글자 크기와 고대비 설정이 저장되고 화면에 적용된다", () => {
    showReport({ username: "u" });
    btn("글자 크기").click();
    expect(document.documentElement.style.getPropertyValue("--edu-font")).toBe("1.25");
    expect(JSON.parse(localStorage.getItem("pkr_edu_a11y") ?? "{}").fontScale).toBe(1.25);
    btn("고대비").click();
    expect(document.documentElement.classList.contains("edu-contrast")).toBe(true);
    for (let i = 0; i < 3; i++) {
      btn("글자 크기").click();
    }
    expect(document.documentElement.style.getPropertyValue("--edu-font")).toBe("1"); // 2 다음은 처음으로
  });
  it("칭호·연속 학습일·보호자 요약·CSV·쉬는 알림 설정이 동작한다", () => {
    const now = new Date(2026, 11, 3, 12).getTime();
    for (let d = 0; d < 3; d++) {
      for (let i = 0; i < 10; i++) {
        recordAttempt("u", {
          at: now - d * DAY - i,
          subject: "kor",
          kind: "proverb",
          level: 2,
          perfect: true,
          misses: 0,
          hints: 0,
          ms: 5000,
        });
      }
    }
    const create = vi.fn(() => "blob:y");
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() });
    showReport({ username: "u", now });
    expect(text()).toContain("연속 학습 3일");
    expect(text()).toContain("proverb 초보"); // 30번 한 번에 맞힘: 10번 단계(초보), 달인은 50번부터
    btn("보호자 요약").click();
    expect(text()).toContain("30문제");
    btn("기록 CSV").click();
    expect(create).toHaveBeenCalled();
    btn("쉬는 알림").click();
    expect(localStorage.getItem("pkr_edu_time_limit")).toBe("30");
    expect(text()).toContain("쉬는 알림 30분");
  });
  it("너무 빠른 정답이 연달아 이어지면 안내를 보여 준다", () => {
    const now = Date.now();
    for (let i = 0; i < 6; i++) {
      recordAttempt("u", {
        at: now - 100 + i,
        subject: "math",
        kind: "gugu",
        level: 1,
        perfect: true,
        misses: 0,
        hints: 0,
        ms: 300,
      });
    }
    showReport({ username: "u", now });
    expect(text()).toContain("너무 빠른 정답이 6번 연속");
  });
  it("오늘의 도전·다시 도전권·학습 포인트·반 현황 버튼이 있고 안내 문구가 나온다", () => {
    localStorage.setItem("pkr_edu_wallet:u", JSON.stringify({ points: 12 }));
    showReport({ username: "u" });
    expect(text()).toContain("학습 포인트 12점");
    expect(btn("오늘의 도전 시작")).toBeTruthy();
    btn("오늘의 도전").click(); // 학습 설정이 없으면 안내만
    expect(text()).toContain("먼저 학습 설정을 저장해 주세요");
    btn("다시 도전권").click();
    expect(text()).toContain("오늘의 도전을 먼저 해 주세요");
    btn("우리 반").click();
    expect(text()).toContain("먼저 학습 설정을 저장해 주세요");
  });
  it("서버 계정 삭제: 두 번 눌러야 하고, 서버가 없으면 안내만 한다", async () => {
    showReport({ username: "u" });
    btn("서버 계정 삭제").click();
    expect(btn("비밀번호 입력 후").textContent).toContain("영구 삭제");
    btn("비밀번호 입력 후").click();
    await vi.waitFor(() => expect(text()).toContain("서버가 연결되어 있지 않아요"));
  });
  it("서버 계정 삭제가 성공하면 이 기기의 기록도 함께 지운다", async () => {
    recordAttempt("u", { at: 1, subject: "math", kind: "a", level: 1, perfect: true, misses: 0, hints: 0, ms: 1 });
    const real = { fetch: backend.fetch, url: backend.url, key: backend.key };
    backend.url = () => "https://example.supabase.co";
    backend.key = () => "k".repeat(40);
    backend.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) });
    document.cookie = `${SESSION_ID_COOKIE_NAME}=tok; path=/`;
    try {
      showReport({ username: "u" });
      btn("서버 계정 삭제").click();
      document.querySelector<HTMLInputElement>(`#${REPORT_OVERLAY_ID} input[type=password]`)!.value = "pw1234";
      btn("비밀번호 입력 후").click();
      await vi.waitFor(() => expect(text()).toContain("서버 계정과 랭킹 기록을 모두 지웠어요"));
      expect(loadAttempts("u")).toHaveLength(0);
      // (다른 시험 파일이 남긴 협동 폴링이 섞일 수 있어서 마지막 호출이 아니라 이 함수의 호출을 찾는다)
      const del = (backend.fetch as ReturnType<typeof vi.fn>).mock.calls.find(c =>
        String(c[0]).endsWith("/rpc/edu_delete_account"),
      )!;
      const body = JSON.parse((del[1] as RequestInit).body as string);
      expect(body).toEqual({ p_token: "tok", p_password: "pw1234" });
    } finally {
      Object.assign(backend, real);
      document.cookie = `${SESSION_ID_COOKIE_NAME}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    }
  });
  it("놀이터 버튼들(구구단·짝 맞추기·영어 말하기·반 대항전·복습 쉬는 날)과 상점 동작", () => {
    localStorage.setItem("pkr_edu_wallet:u", JSON.stringify({ points: 25 }));
    showReport({ username: "u" });
    for (const label of ["구구단 레이스", "짝 맞추기", "영어 말하기", "반 대항전"]) {
      expect(btn(label), label).toBeTruthy();
    }
    btn("반 대항전").click(); // 학습 설정이 없으면 안내만
    expect(text()).toContain("먼저 학습 설정을 저장해 주세요");
    btn("복습 쉬는 날").click();
    expect(text()).toContain("푹 쉬어요");
    expect(btn("오늘은 복습 쉬는 날")).toBeTruthy();
    btn("오늘은 복습 쉬는 날").click();
    expect(text()).toContain("이미 복습 쉬는 날");
    expect(JSON.parse(localStorage.getItem("pkr_edu_wallet:u") ?? "{}").points).toBe(5);
  });
  it("박물관·음악 감상실·꾸미기·화면 저장·언어 버튼이 있고 아바타가 보인다", () => {
    showReport({ username: "u" });
    for (const label of ["박물관", "음악 감상실", "꾸미기", "화면 저장", "언어: 한국어"]) {
      expect(btn(label), label).toBeTruthy();
    }
    expect(text()).toContain("내 아바타 🙂");
    btn("화면 저장").click(); // 시험에서는 게임 화면이 없다
    return vi.waitFor(() => expect(text()).toContain("저장할 게임 화면이 없어요"));
  });
  it("언어를 English 로 바꾸면 화면이 영어로 다시 그려지고 한국어로 되돌릴 수 있다", () => {
    showReport({ username: "u" });
    btn("언어: 한국어").click();
    expect(text()).toContain("My Learning Report");
    expect(text()).toContain("Language: English");
    btn("Language: English").click();
    expect(text()).toContain("내 학습 리포트");
    expect(document.querySelectorAll(`#${REPORT_OVERLAY_ID}`)).toHaveLength(1);
  });
  it("선생님 문제: 서버가 없으면 안내만 한다", async () => {
    showReport({ username: "u" });
    btn("선생님 문제").click();
    await vi.waitFor(() => expect(text()).toContain("서버가 연결되어 있지 않아요"));
  });
  it("도서관 버튼이 있고 누르면 허브가 열린다", () => {
    showReport({ username: "u" });
    expect(btn("도서관")).toBeTruthy();
    btn("도서관").click();
    expect(document.getElementById("edu-library-overlay")).not.toBeNull();
    document.getElementById("edu-library-overlay")!.remove();
  });
});
