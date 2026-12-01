import { DEFAULT_PROFILE } from "#app/edu/profile";
import { CONTEST_OVERLAY_ID, showContest } from "#app/edu/social/contest-ui";
import { afterEach, describe, expect, it, vi } from "vitest";

const profile = { ...DEFAULT_PROFILE, grade: 4, className: "1", school: { code: "S:1", name: "시험초", region: "x" } };
const text = () => document.getElementById(CONTEST_OVERLAY_ID)!.textContent!;

describe("주간 반 대항전 화면", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
  });
  it("평균 순서로 반을 보여 주고 내 반을 표시하며 공동 목표 진행률을 보여 준다", async () => {
    const load = vi.fn().mockResolvedValue({
      ok: true,
      data: {
        week: "2026-W49",
        rows: [
          { grade: 4, class_name: "1", points: 900, students: 3, average: 300 },
          { grade: 5, class_name: "2", points: 400, students: 4, average: 100 },
        ],
      },
    });
    await showContest({ profile, load });
    expect(load).toHaveBeenCalledWith("S:1");
    const rows = [...document.querySelectorAll(`#${CONTEST_OVERLAY_ID} .ct-row:not(.head)`)];
    expect(rows).toHaveLength(2);
    expect(rows[0].classList.contains("me")).toBe(true);
    expect(rows[0].textContent).toContain("4학년 1반");
    expect(rows[1].classList.contains("me")).toBe(false);
    expect(text()).toContain("2026-W49");
    expect(text()).toContain("공동 목표(학생 1명당 200점): 92%"); // 1300 / (7×200)
  });
  it("학교가 없으면 안내, 점수가 없으면 안내, 서버가 없거나 실패하면 안내", async () => {
    await showContest({ profile: { ...profile, school: null }, load: vi.fn() });
    expect(text()).toContain("먼저 학습 설정");
    await showContest({ profile, load: async () => ({ ok: true, data: { week: "w", rows: [] } }) });
    expect(text()).toContain("아직 점수가 없어요");
    await showContest({ profile, load: async () => ({ ok: false, error: "no server" }) });
    expect(text()).toContain("서버가 연결되어 있지 않아요");
    await showContest({ profile, load: vi.fn().mockRejectedValue(new Error("x")) });
    expect(text()).toContain("불러오지 못했어요");
  });
  it("이번 달 MVP 를 반별로 보여 주고 내 반을 표시한다", async () => {
    const load = vi.fn().mockResolvedValue({
      ok: true,
      data: { week: "2026-W49", rows: [{ grade: 4, class_name: "1", points: 900, students: 3, average: 300 }] },
    });
    const loadMvp = vi.fn().mockResolvedValue({
      ok: true,
      data: {
        month: "2026-12",
        rows: [
          { grade: 4, class_name: "1", points: 700, nickname: "별이", student_no: 3 },
          { grade: 5, class_name: "2", points: 100, nickname: null, student_no: null },
        ],
      },
    });
    await showContest({ profile, load, loadMvp });
    expect(text()).toContain("이번 달 MVP (2026-12)");
    expect(text()).toContain("3번 별이");
    expect(text()).toContain("700점");
    expect(text()).toContain("?번");
  });
  it("MVP 를 못 불러와도 대항전 표는 그대로 보인다", async () => {
    const load = vi.fn().mockResolvedValue({
      ok: true,
      data: { week: "w", rows: [{ grade: 4, class_name: "1", points: 1, students: 1, average: 1 }] },
    });
    await showContest({ profile, load, loadMvp: vi.fn().mockRejectedValue(new Error("x")) });
    expect(text()).toContain("4학년 1반");
    expect(text()).not.toContain("MVP");
  });
});
