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

describe("우리 반 화면", () => {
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
  const U1 = "11111111-1111-1111-1111-111111111111";
  const U2 = "22222222-2222-2222-2222-222222222222";
  const text = () => document.getElementById(CLASS_OVERLAY_ID)!.textContent!;
  const buttons = () => [...document.querySelectorAll<HTMLButtonElement>(`#${CLASS_OVERLAY_ID} button`)];

  it("학생: 표와 합계, 친구에게 칭찬 보내기(나에게는 없음), CSV는 없다", async () => {
    const praise = vi.fn().mockResolvedValue({ ok: true });
    await showClassView({
      profile,
      myUid: U1,
      load: async s => [row(U1, s, 1), row(U2, s, 2)],
      teacherRows: async () => null,
      praise,
    });
    expect(text()).toContain("별2");
    expect(text()).toContain("학생 2명");
    expect(buttons().filter(b => b.textContent?.includes("보내기"))).toHaveLength(1);
    expect(buttons().find(b => b.textContent?.includes("CSV"))!.style.display).toBe("none");
    buttons()
      .find(b => b.textContent?.includes("보내기"))!
      .click();
    await vi.waitFor(() => expect(praise).toHaveBeenCalledWith(U2, 0));
    await vi.waitFor(() => expect(text()).toContain("응원을 보냈어요"));
  });
  it("학생: 서버가 거절하면 이유를 쉬운 말로 보여 준다", async () => {
    await showClassView({
      profile,
      myUid: U1,
      load: async s => [row(U2, s, 2)],
      teacherRows: async () => null,
      praise: vi.fn().mockResolvedValue({ ok: false, error: "too many for this friend" }),
    });
    buttons()
      .find(b => b.textContent?.includes("보내기"))!
      .click();
    await vi.waitFor(() => expect(text()).toContain("하루 3번까지"));
  });
  it("교사: 서버가 준 학급 기록으로 표를 만들고, CSV와 별명 지우기가 켜지며 칭찬 보내기는 없다", async () => {
    const clear = vi.fn().mockResolvedValue({ ok: true });
    await showClassView({
      profile,
      myUid: "teacher",
      load: vi.fn(),
      teacherRows: async () => [row(U1, "math", 1), row(U2, "math", 2)],
      clear,
    });
    expect(text()).toContain("(교사)");
    expect(buttons().find(b => b.textContent?.includes("CSV"))!.style.display).toBe("");
    expect(buttons().filter(b => b.textContent?.includes("보내기"))).toHaveLength(0);
    const clears = buttons().filter(b => b.textContent?.includes("별명 지우기"));
    expect(clears).toHaveLength(2);
    clears[1].click();
    await vi.waitFor(() => expect(clear).toHaveBeenCalledWith(U2));
  });
  it("학생이 없으면 안내, 서버 오류면 안내(오류로 멈추지 않음)", async () => {
    await showClassView({ profile, load: async () => [], teacherRows: async () => null });
    expect(text()).toContain("아직 랭킹에 참여한 학생이 없어요");
    await showClassView({ profile, load: vi.fn().mockRejectedValue(new Error("x")), teacherRows: async () => null });
    expect(text()).toContain("서버에 연결하지 못했어요");
  });
  it("교사: 문제 CSV 를 올리기 전에 검사하고, 올바르면 서버로 보내고, 잘못되면 올리지 않는다", async () => {
    const put = vi.fn().mockResolvedValue({ ok: true });
    await showClassView({ profile, myUid: "t", load: vi.fn(), teacherRows: async () => [row(U1, "math", 1)], put });
    const input = document.querySelector<HTMLInputElement>(`#${CLASS_OVERLAY_ID} input[type=file]`)!;
    const feed = (text: string) => {
      const f = new File([text], "q.csv", { type: "text/csv" });
      Object.defineProperty(input, "files", { value: [f], configurable: true });
      input.dispatchEvent(new Event("change"));
    };
    feed("문제,정답\n질문,abc");
    await vi.waitFor(() => expect(text()).toContain("올리지 않았어요"));
    expect(put).not.toHaveBeenCalled();
    feed("문제,정답,오답1\n해는?,동쪽,서쪽");
    await vi.waitFor(() => expect(text()).toContain("문제 1개를 올렸어요"));
    expect(put).toHaveBeenCalledWith(profile, [
      { prompt: "해는?", choices: ["동쪽", "서쪽"], answer: 0, hint: "", explanation: "" },
    ]);
  });
  it("교사: 문제 모두 지우기는 두 번 눌러야 하고, 공지는 비어 있으면 안내·성공하면 입력 칸이 비워진다", async () => {
    const put = vi.fn().mockResolvedValue({ ok: true });
    const post = vi.fn().mockResolvedValue({ ok: true });
    await showClassView({
      profile,
      myUid: "t",
      load: vi.fn(),
      teacherRows: async () => [row(U1, "math", 1)],
      put,
      post,
    });
    buttons()
      .find(b => b.textContent?.includes("문제 모두 지우기"))!
      .click();
    expect(put).not.toHaveBeenCalled();
    buttons()
      .find(b => b.textContent?.includes("정말 지울까요"))!
      .click();
    await vi.waitFor(() => expect(put).toHaveBeenCalledWith(profile, []));
    buttons()
      .find(b => b.textContent?.includes("공지 올리기"))!
      .click();
    expect(text()).toContain("공지 내용을 적어 주세요");
    const input = document.querySelector<HTMLInputElement>(`#${CLASS_OVERLAY_ID} input[type=text]`)!;
    input.value = "  내일은 소풍  ";
    buttons()
      .find(b => b.textContent?.includes("공지 올리기"))!
      .click();
    await vi.waitFor(() => expect(post).toHaveBeenCalledWith(profile, "내일은 소풍"));
    await vi.waitFor(() => expect(input.value).toBe(""));
  });
  it("학생 화면에는 문제 올리기·공지 올리기가 없다", async () => {
    await showClassView({ profile, myUid: U1, load: async s => [row(U2, s, 2)], teacherRows: async () => null });
    expect(buttons().some(b => b.textContent?.includes("문제 CSV"))).toBe(false);
    expect(buttons().some(b => b.textContent?.includes("공지 올리기"))).toBe(false);
  });
});
