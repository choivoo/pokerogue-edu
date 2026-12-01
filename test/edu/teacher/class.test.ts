import { DEFAULT_PROFILE } from "#app/edu/profile";
import type { RankRow } from "#app/edu/ranking";
import { CLASS_OVERLAY_ID, showClassView } from "#app/edu/teacher/class-ui";
import { classCsv, summarizeClass } from "#app/edu/teacher/class-view";
import { afterEach, describe, expect, it, vi } from "vitest";

const row = (uid: string, subject: RankRow["subject"], no: number, extra: Partial<RankRow> = {}): RankRow => ({
  uid,
  subject,
  school_code: "x",
  school_name: "시험초",
  grade: 4,
  class_name: "1",
  student_no: no,
  nickname: `별${no}`,
  points: 100,
  solved: 10,
  perfect: 5,
  best_wave: 8,
  best_streak: 3,
  ...extra,
});

describe("교사용 반 현황", () => {
  it("과목별 기록을 학생 한 줄로 합치고 번호 순으로 정렬한다", () => {
    const s = summarizeClass([
      row("b", "math", 2),
      row("a", "math", 1, { points: 50, solved: 4, perfect: 1, best_wave: 12 }),
      row("a", "kor", 1, { points: 70, solved: 6, perfect: 3, best_wave: 5 }),
    ]);
    expect(s.students.map(x => x.studentNo)).toEqual([1, 2]);
    expect(s.students[0]).toMatchObject({ points: 120, solved: 10, perfect: 4, bestWave: 12, perfectRate: 0.4 });
    expect(s.students[0].bySubject).toEqual({ math: 50, kor: 70 });
    expect(s).toMatchObject({ totalPoints: 220, totalSolved: 20, active: 2 });
  });
  it("기록이 없으면 빈 요약, 푼 문제가 0이면 정답률 0", () => {
    expect(summarizeClass([])).toMatchObject({ students: [], totalPoints: 0, active: 0 });
    expect(summarizeClass([row("a", "eng", 3, { solved: 0, perfect: 0, points: 0 })]).active).toBe(0);
  });
  it("CSV: 머리글과 학생 줄, 수식으로 시작하는 별명은 무력화", () => {
    const csv = classCsv(summarizeClass([row("a", "math", 1, { nickname: "=cmd" })]));
    const [head, line] = csv.split("\r\n");
    expect(head).toContain('"번호","별명"');
    expect(line).toContain(`"'=cmd"`);
    expect(line.split(",")).toHaveLength(9);
  });
});

describe("교사용 반 현황 화면", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
  });
  const profile = {
    ...DEFAULT_PROFILE,
    grade: 4,
    className: "1",
    school: { code: "x", name: "시험초", region: "서울" },
  };
  it("표와 합계를 보여 주고 CSV 버튼이 켜진다", async () => {
    await showClassView({ profile, load: async s => [row("a", s, 1)] });
    const text = document.getElementById(CLASS_OVERLAY_ID)!.textContent!;
    expect(text).toContain("별1");
    expect(text).toContain("학생 1명");
    const csvBtn = [...document.querySelectorAll<HTMLButtonElement>(`#${CLASS_OVERLAY_ID} button`)].find(b =>
      b.textContent?.includes("CSV"),
    )!;
    expect(csvBtn.disabled).toBe(false);
  });
  it("학생이 없으면 안내, 서버 오류면 안내(오류로 멈추지 않음)", async () => {
    await showClassView({ profile, load: async () => [] });
    expect(document.getElementById(CLASS_OVERLAY_ID)!.textContent).toContain("아직 랭킹에 참여한 학생이 없어요");
    await showClassView({ profile, load: vi.fn().mockRejectedValue(new Error("x")) });
    expect(document.getElementById(CLASS_OVERLAY_ID)!.textContent).toContain("서버에 연결하지 못했어요");
  });
});
