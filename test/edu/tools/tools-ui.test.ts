import { loadWallet } from "#app/edu/game/wallet";
import { ERASE_PREFIXES, eraseLocalData } from "#app/edu/infra/erase";
import { recordAttempt } from "#app/edu/learn/history";
import { clearActiveProfile, DEFAULT_PROFILE, getActiveProfile, setActiveProfile } from "#app/edu/profile";
import { choiceQ } from "#app/edu/question";
import type { RankRow } from "#app/edu/ranking";
import { isAdaptive, isSharedPc } from "#app/edu/tools/misc";
import { loadPiggy } from "#app/edu/tools/rewards";
import { showTools, TOOLS_OVERLAY_ID } from "#app/edu/tools/tools-ui";
import { loadWrong, recordWrong } from "#app/edu/tools/wrongbook";
import { loadCounters } from "#app/edu/world/counters";
import { buildMuseum } from "#app/edu/world/museum";
import type { MathGateOptions } from "#app/math/math-gate-ui";
import { seeded } from "#test/math/seeded-rng";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 9, 14, 0).getTime();
function installStorage(): Map<string, string> {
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
  return m;
}
const give = (u: string, points: number) => localStorage.setItem(`pkr_edu_wallet:${u}`, JSON.stringify({ points }));
const text = () => document.getElementById(TOOLS_OVERLAY_ID)!.textContent!;
const buttons = () => [...document.querySelectorAll<HTMLButtonElement>(`#${TOOLS_OVERLAY_ID} button`)];
const btn = (label: string) => buttons().find(b => b.textContent?.includes(label))!;
const openPanel = (id: string) =>
  document.querySelector<HTMLButtonElement>(`#${TOOLS_OVERLAY_ID} [data-panel="${id}"]`)!.click();
const res = (perfect: boolean) => ({ perfect, misses: perfect ? 0 : 1, hints: 0, level: 2, kind: "x", timeouts: 0 });

describe("학습 도구 화면", () => {
  beforeEach(() => {
    installStorage();
    clearActiveProfile(); // (다른 시험이 남긴 학습 설정이 보이지 않게)
  });
  afterEach(() => {
    document.body.innerHTML = "";
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    vi.unstubAllGlobals();
  });
  const profile = () =>
    setActiveProfile("u", {
      ...DEFAULT_PROFILE,
      subject: "math",
      grade: 4,
      semester: 1,
      unit: 1,
      school: { code: "S:1", name: "시험초", region: "x" },
      className: "2",
      rankingConsent: true,
    });

  it("13개 도구 버튼이 있고, 돌아가기로 목록에 돌아온다", () => {
    void showTools({ username: "u", now: NOW });
    expect(document.querySelectorAll(`#${TOOLS_OVERLAY_ID} [data-panel]`)).toHaveLength(13);
    openPanel("plan");
    expect(text()).toContain("맞춤 플랜");
    btn("도구 목록").click();
    expect(document.querySelectorAll(`#${TOOLS_OVERLAY_ID} [data-panel]`)).toHaveLength(13);
  });
  it("오답 노트: 비어 있으면 안내, 있으면 해설이 보이고, 다시 풀어 맞히면 지워진다", async () => {
    void showTools({ username: "u", now: NOW });
    openPanel("wrong");
    expect(text()).toContain("오답 노트가 비어 있어요");
    btn("도구 목록").click();
    const q = choiceQ(
      seeded(1),
      { subject: "kor", kind: "antonym", category: "반대말", level: 1 },
      "'크다'의 반대말은?",
      "작다",
      ["높다", "길다", "많다"],
      "힌트",
      "크다 ↔ 작다",
    );
    recordWrong("u", q);
    recordWrong("u", { ...q, prompt: "'길다'의 반대말은?", explanation: "길다 ↔ 짧다" });
    openPanel("wrong");
    expect(text()).toContain("틀린 문제 2개");
    expect(text()).toContain("해설: 크다 ↔ 작다");
    btn("도구 목록").click();
    let n = 0;
    const show = vi.fn(async (_o: MathGateOptions) => res(n++ === 0));
    document.body.innerHTML = "";
    void showTools({ username: "u", now: NOW, show });
    openPanel("wrong");
    btn("다시 풀기").click();
    await vi.waitFor(() => expect(text()).toContain("2개 중 1개를 한 번에 맞혀서"));
    expect(show).toHaveBeenCalledTimes(2);
    expect(loadWrong("u")).toHaveLength(1); // 맞힌 1개만 지워진다
  });
  it("오답 노트 다시 풀기는 노트의 문제를 그대로(정답 번호 포함) 낸다", async () => {
    const q = choiceQ(
      seeded(1),
      { subject: "kor", kind: "antonym", category: "반대말", level: 1 },
      "'크다'의 반대말은?",
      "작다",
      ["높다", "길다", "많다"],
      "힌트",
      "해설",
    );
    recordWrong("u", q);
    const asked: unknown[] = [];
    void showTools({
      username: "u",
      now: NOW,
      show: async o => {
        const asked1 = o.question!();
        asked.push(asked1);
        return res(true);
      },
    });
    openPanel("wrong");
    btn("다시 풀기").click();
    await vi.waitFor(() => expect(loadWrong("u")).toHaveLength(0));
    expect((asked[0] as { choices: string[]; answer: number }).choices[(asked[0] as { answer: number }).answer]).toBe(
      "작다",
    );
  });
  it("단원 평가: 학습 설정이 없으면 안내, 있으면 10문제를 풀고 결과·기록", async () => {
    void showTools({ username: "u", now: NOW, show: async () => res(true) });
    openPanel("exam");
    expect(text()).toContain("먼저 학습 설정을 저장해 주세요");
    btn("도구 목록").click();
    profile();
    openPanel("exam");
    expect(text()).toContain("4학년 1학기 1단원");
    btn("단원 평가 시작").click();
    await vi.waitFor(() => expect(text()).toContain("단원 평가 10/10 · 100점 · 등급 A"));
    expect(text()).toContain("4학년 1학기 1단원"); // 화면이 다시 그려지고 기록이 보인다
    expect(document.querySelectorAll(`#${TOOLS_OVERLAY_ID} .tl-item`).length).toBeGreaterThan(0);
  });
  it("학기말 총정리와 맞춤 플랜", () => {
    void showTools({ username: "u", now: NOW });
    openPanel("term");
    expect(text()).toContain("아직 기록이 없어요");
    btn("도구 목록").click();
    for (let i = 0; i < 6; i++) {
      recordAttempt("u", {
        at: NOW - i * 1000,
        subject: "math",
        kind: "분수",
        level: 1,
        perfect: true,
        misses: 0,
        hints: 0,
        ms: 1000,
      });
    }
    openPanel("term");
    expect(text()).toContain("6문제를 풀었어요");
    expect(text()).toContain("잘하는 유형: 분수");
    btn("도구 목록").click();
    openPanel("plan");
    expect(text()).toContain("목표까지 14문제 남았어요");
  });
  it("학습 분석: 히트맵·시간대 그래프가 그려지고, 랭킹 동의가 없으면 안내, 있으면 반 평균과 비교", async () => {
    void showTools({ username: "u", now: NOW });
    openPanel("analysis");
    expect(document.querySelectorAll(`#${TOOLS_OVERLAY_ID} svg`)).toHaveLength(2);
    expect(text()).toContain("랭킹에 동의하면");
    btn("도구 목록").click();
    profile();
    const me = (await import("#app/edu/stats")).getUid();
    const row = (uid: string, points: number) => ({
      uid,
      subject: "math",
      school_code: "S:1",
      school_name: "시험초",
      grade: 4,
      class_name: "2",
      student_no: 1,
      nickname: "",
      points,
      solved: 1,
      best_wave: 1,
      best_streak: 1,
    });
    document.body.innerHTML = "";
    void showTools({
      username: "u",
      now: NOW,
      loadClass: async s => (s === "math" ? [row(me, 300), row("a", 100), row("b", 200)] : []) as unknown as RankRow[],
    });
    openPanel("analysis");
    await vi.waitFor(() =>
      expect(text()).toContain("우리 반 3명 평균 200점, 내 점수 300점. 우리 반 평균보다 50% 높아요"),
    );
    expect(text()).not.toContain('"a"');
  });
  it("분석: 반 기록을 못 불러오면 안내하고 멈추지 않는다", async () => {
    profile();
    void showTools({ username: "u", now: NOW, loadClass: async () => Promise.reject(new Error("x")) });
    openPanel("analysis");
    await vi.waitFor(() => expect(text()).toContain("불러오지 못했어요"));
  });
  it("기록 카드 저장: 저장 함수에 아바타·숫자만 넘긴다", () => {
    for (let i = 0; i < 3; i++) {
      recordAttempt("u", {
        at: NOW - i * DAY,
        subject: "math",
        kind: "a",
        level: 1,
        perfect: i !== 1,
        misses: 0,
        hints: 0,
        ms: 1,
      });
    }
    const save = vi.fn().mockReturnValue(true);
    void showTools({ username: "u", now: NOW, save });
    openPanel("card");
    btn("기록 카드 저장").click();
    expect(save).toHaveBeenCalledTimes(1);
    const data = save.mock.calls[0][0];
    expect(data).toMatchObject({ avatar: "🙂", solved: 3, bosses: 0, streakDays: 3 }); // 오늘·어제·그제
    expect([...Object.keys(data as object)].sort()).toEqual([
      "avatar",
      "bestFloor",
      "bosses",
      "dateText",
      "perfectRate",
      "solved",
      "streakDays",
      "titles",
    ]);
    expect(text()).toContain("그림 파일로 저장했어요");
    save.mockReturnValue(false);
    btn("기록 카드 저장").click();
    expect(text()).toContain("만들 수 없어요");
  });
  it("저금통: 맡기고 모자라면 안내하고 찾으면 지갑으로", () => {
    give("u", 70);
    void showTools({ username: "u", now: NOW });
    openPanel("piggy");
    btn("50점 맡기기").click();
    expect(loadPiggy("u").balance).toBe(50);
    expect(loadWallet("u").points).toBe(20);
    btn("100점 맡기기").click();
    expect(text()).toContain("학습 포인트가 모자라요");
    btn("모두 찾기").click();
    expect(loadWallet("u").points).toBe(70);
    expect(text()).toContain("50점과 이자 0점을 찾았어요");
    btn("모두 찾기").click();
    expect(text()).toContain("저금통이 비어 있어요");
  });
  it("위시리스트: 고르면 진행 막대와 모자란 점수가 보이고, 안 고르면 안내", () => {
    give("u", 15);
    void showTools({ username: "u", now: NOW });
    openPanel("wish");
    btn("위시리스트에 담기").click();
    expect(text()).toContain("물건을 골라 주세요");
    const select = document.querySelector<HTMLSelectElement>(`#${TOOLS_OVERLAY_ID} select`)!;
    select.value = "theme:sea";
    btn("위시리스트에 담기").click();
    expect(text()).toContain("테마 바다 (40점)");
    expect(text()).toContain("25점 더 모으면 살 수 있어요");
    expect(document.querySelector<HTMLElement>(`#${TOOLS_OVERLAY_ID} .tl-bar i`)!.style.width).toBe("37%");
  });
  it("시즌 패스: 단계에 따라 보상을 받고 다시 받을 수 없다", () => {
    for (let i = 0; i < 26; i++) {
      recordAttempt("u", {
        at: NOW - i * 1000,
        subject: "math",
        kind: "a",
        level: 1,
        perfect: true,
        misses: 0,
        hints: 0,
        ms: 1,
      });
    }
    void showTools({ username: "u", now: NOW });
    openPanel("season");
    expect(text()).toContain("2026-12 시즌 · 26문제 · 1/10단계");
    btn("받을 보상 모두 받기").click();
    expect(text()).toContain("1단계 보상 10점");
    expect(loadWallet("u").points).toBe(10);
    btn("받을 보상 모두 받기").click();
    expect(text()).toContain("받을 보상이 아직 없어요");
    expect(loadWallet("u").points).toBe(10);
  });
  it("기념일: 없는 날짜는 거절하고, 저장하면 보이고, 지우면 사라진다", () => {
    void showTools({ username: "u", now: NOW });
    openPanel("anniv");
    const [m, d] = [...document.querySelectorAll<HTMLInputElement>(`#${TOOLS_OVERLAY_ID} input`)];
    m.value = "2";
    d.value = "30";
    btn("저장").click();
    expect(text()).toContain("없는 날짜예요");
    const [m2, d2] = [...document.querySelectorAll<HTMLInputElement>(`#${TOOLS_OVERLAY_ID} input`)];
    m2.value = "5";
    d2.value = "5";
    btn("저장").click();
    expect(text()).toContain("내 기념일: 5월 5일");
    btn("지우기").click();
    expect(text()).not.toContain("내 기념일: 5월 5일");
  });
  it("기념일 당일에 도구를 열면 축하 메시지와 선물", () => {
    localStorage.setItem("pkr_edu_anniv:u", JSON.stringify({ month: 12, day: 9, lastYear: 0 }));
    void showTools({ username: "u", now: NOW });
    expect(text()).toContain("오늘은 내 기념일이에요");
    expect(loadWallet("u").points).toBe(30);
  });
  it("진급: 두 번 눌러야 하고, 학습 설정이 바뀌며 기록은 그대로, 6학년은 졸업 축하", () => {
    setActiveProfile("u", { ...DEFAULT_PROFILE, subject: "math", grade: 3, semester: 2, unit: 4, className: "5" });
    recordAttempt("u", { at: 1, subject: "math", kind: "a", level: 1, perfect: true, misses: 0, hints: 0, ms: 1 });
    void showTools({ username: "u", now: NOW });
    openPanel("promote");
    btn("다음 학년으로 진급").click();
    expect(getActiveProfile("u")!.grade).toBe(3);
    btn("정말요").click();
    expect(getActiveProfile("u")).toMatchObject({ grade: 4, semester: 1, unit: 1, className: "" });
    expect(text()).toContain("4학년으로 진급했어요");
    expect(localStorage.getItem("pkr_edu_attempts:u")).toContain('"kind":"a"');
    setActiveProfile("u", { ...DEFAULT_PROFILE, grade: 6 });
    btn("도구 목록").click();
    openPanel("promote");
    btn("졸업 축하받기").click();
    btn("정말요").click();
    expect(text()).toContain("졸업을 축하해요");
    expect(getActiveProfile("u")!.grade).toBe(6);
  });
  it("접근성 패널: 색약·저학년·지원·야간·터치 설정이 저장되고 화면 변수에 적용된다", () => {
    void showTools({ username: "u", now: NOW });
    openPanel("a11y");
    expect(text()).toContain("색약 모드: 사용 안 함");
    btn("색약 모드 바꾸기").click();
    expect(text()).toContain("색약 모드: 적색약");
    expect(document.documentElement.style.getPropertyValue("--edu-good")).toBe("#4890e8");
    btn("저학년 모드 켜기").click();
    expect(text()).toContain("저학년 모드: 켜짐");
    expect(document.documentElement.classList.contains("edu-junior")).toBe(true);
    btn("지원 모드 켜기").click();
    expect(JSON.parse(localStorage.getItem("pkr_edu_a11y")!).supportMode).toBe(true);
    btn("야간 모드 켜기").click();
    expect(document.documentElement.classList.contains("edu-night")).toBe(true);
    btn("터치 영역 크기 바꾸기").click();
    expect(text()).toContain("터치 영역 크기: ×2"); // 저학년 모드의 1.5에서 한 단계 위
    btn("저학년 모드 끄기").click();
    btn("야간 모드 끄기").click();
    expect(document.documentElement.classList.contains("edu-night")).toBe(false);
    document.documentElement.removeAttribute("style");
    document.documentElement.className = "";
  });
  it("접근성 패널: 읽기 쉬운 글꼴을 켜고 끈다", () => {
    void showTools({ username: "u", now: NOW });
    openPanel("a11y");
    expect(text()).toContain("읽기 쉬운 글꼴: 꺼짐");
    btn("읽기 쉬운 글꼴 켜기").click();
    expect(text()).toContain("읽기 쉬운 글꼴: 켜짐");
    expect(document.documentElement.classList.contains("edu-dyslexia")).toBe(true);
    btn("읽기 쉬운 글꼴 끄기").click();
    expect(document.documentElement.classList.contains("edu-dyslexia")).toBe(false);
    document.documentElement.className = "";
  });
  it("English UI: 학습 도구 목록과 각 도구 이름이 영어로 보인다", async () => {
    const { setLang } = await import("#app/edu/i18n/lang");
    setLang("en");
    try {
      void showTools({ username: "u", now: NOW });
      expect(text()).toContain("Study Tools");
      for (const label of [
        "Wrong-answer notebook",
        "My study plan",
        "Unit test",
        "Term summary",
        "Study analysis",
        "Record card",
        "Piggy bank",
        "Wish list",
        "Season pass",
        "Anniversary",
        "Promotion",
        "Settings",
        "Accessibility",
      ]) {
        expect(text(), label).toContain(label);
      }
      openPanel("piggy");
      expect(text()).toContain("Deposit 50");
      expect(text()).toContain("Withdraw all");
      btn("Tools").click();
      expect(text()).toContain("Study Tools");
    } finally {
      setLang("ko");
    }
  });
  it("접근성 패널에서 도움말이 열린다", async () => {
    void showTools({ username: "u", now: NOW });
    openPanel("a11y");
    btn("도움말 열기").click();
    expect(document.getElementById("edu-help-overlay")).not.toBeNull();
    document.getElementById("edu-help-overlay")!.remove();
  });
  it("위시리스트 비우기", () => {
    give("u", 15);
    void showTools({ username: "u", now: NOW });
    openPanel("wish");
    const select = document.querySelector<HTMLSelectElement>(`#${TOOLS_OVERLAY_ID} select`)!;
    select.value = "theme:sea";
    btn("위시리스트에 담기").click();
    expect(text()).toContain("갖고 싶은 것: 테마 바다");
    btn("위시리스트 비우기").click();
    expect(text()).not.toContain("갖고 싶은 것: 테마 바다");
    expect(text()).toContain("위시리스트를 비웠어요");
  });
  it("설정: 난이도 자동 보정 켜기·끄기, 공용 PC 모드는 두 번 눌러야 켜진다", () => {
    void showTools({ username: "u", now: NOW });
    openPanel("settings");
    expect(isAdaptive("u")).toBe(false);
    btn("자동 보정 켜기").click();
    expect(isAdaptive("u")).toBe(true);
    expect(text()).toContain("난이도 자동 보정: 켜짐");
    btn("공용 PC 모드 켜기").click();
    expect(isSharedPc()).toBe(false);
    expect(text()).toContain("창을 닫으면 기록이 지워져요");
    btn("창을 닫으면").click();
    expect(isSharedPc()).toBe(true);
    btn("공용 PC 모드 끄기").click();
    expect(isSharedPc()).toBe(false);
  });
});

describe("연결: 삭제 목록과 박물관", () => {
  beforeEach(installStorage);
  afterEach(() => vi.unstubAllGlobals());
  it("내 학습 데이터 삭제가 새로 생긴 저장 키를 모두 지운다(기념일 날짜 포함)", () => {
    const m = installStorage();
    for (const p of ERASE_PREFIXES) {
      m.set(`${p}u`, "1");
      m.set(`${p}other`, "1");
    }
    m.set("pkr_edu_sharedpc", "true");
    m.set("pkr_edu_a11y", "{}");
    expect(eraseLocalData(localStorage, "u")).toBe(ERASE_PREFIXES.length);
    for (const p of ERASE_PREFIXES) {
      expect(m.has(`${p}u`), p).toBe(false);
      expect(m.has(`${p}other`), p).toBe(true);
    }
    expect(m.has("pkr_edu_sharedpc")).toBe(true); // 기기 설정은 남는다
    for (const need of ["anniv", "wrong", "piggy", "season", "exams", "wish", "days", "daybonus", "adapt"]) {
      expect(
        ERASE_PREFIXES.some(p => p.includes(need)),
        need,
      ).toBe(true);
    }
  });
  it("박물관: 비밀 업적은 얻기 전 ???, 얻으면 이름, 시즌 배지는 완주했을 때만", () => {
    const e0 = buildMuseum("u").filter(x => x.section === "비밀");
    expect(e0).toHaveLength(8);
    expect(e0.every(x => !x.have && x.name === "❓ ???")).toBe(true);
    recordAttempt("u", {
      at: new Date(2026, 11, 1, 5).getTime(),
      subject: "math",
      kind: "a",
      level: 1,
      perfect: true,
      misses: 0,
      hints: 0,
      ms: 1,
    });
    const e1 = buildMuseum("u").filter(x => x.section === "비밀");
    expect(e1.find(x => x.name === "🌅 새벽 학습자")?.have).toBe(true);
    expect(e1.filter(x => x.have)).toHaveLength(1);
    expect(buildMuseum("u").some(x => x.section === "시즌")).toBe(false);
    expect(loadCounters("u").dailyDone).toBe(0);
  });
});
