import { loadAttempts, recordAttempt } from "#app/edu/learn/history";
import { REPORT_OVERLAY_ID, showReport } from "#app/edu/learn/report-ui";
import { saveProfile } from "#app/edu/profile";
import { loadStats } from "#app/edu/stats";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
});
