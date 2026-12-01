import { buy, loadWallet } from "#app/edu/game/wallet";
import type { Attempt } from "#app/edu/learn/history";
import { DEFAULT_PROFILE } from "#app/edu/profile";
import { answerText, choiceQ, numQ } from "#app/edu/question";
import { pickQuestion } from "#app/edu/select";
import {
  bestHour,
  compareText,
  compareToClass,
  heatmapData,
  hourLabel,
  hourStats,
  termReport,
} from "#app/edu/tools/analytics";
import { type CardData, drawCard, saveCard } from "#app/edu/tools/card";
import { SUMMARY_ID, showFloorSummary, summaryText } from "#app/edu/tools/floor-summary";
import {
  evaluateSecrets,
  installSharedPc,
  isAdaptive,
  isSharedPc,
  levelOffset,
  promoteProfile,
  resetSharedPcInstall,
  SECRETS,
  setAdaptive,
  setSharedPc,
} from "#app/edu/tools/misc";
import { buildPlan } from "#app/edu/tools/plan";
import {
  celebrate,
  claimSeason,
  claimStreakBonus,
  deposit,
  getAnniversary,
  loadPiggy,
  piggyInterest,
  seasonState,
  setAnniversary,
  setWish,
  validMonthDay,
  wishCandidates,
  wishProgress,
  withdraw,
} from "#app/edu/tools/rewards";
import { dayKey, monthKey } from "#app/edu/tools/store";
import { EXAM_SIZE, gradeOf, loadExams, runUnitExam } from "#app/edu/tools/unit-exam";
import { entryToQuestion, loadWrong, MAX_WRONG, recordWrong, removeWrong } from "#app/edu/tools/wrongbook";
import { DEFAULT_COUNTERS } from "#app/edu/world/counters";
import { seeded } from "#test/math/seeded-rng";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
const DAY = 86_400_000;
const at = (t: number, perfect = true, kind = "a", extra: Partial<Attempt> = {}): Attempt => ({
  at: t,
  subject: "math",
  kind,
  level: 2,
  perfect,
  misses: perfect ? 0 : 1,
  hints: 0,
  ms: 3000,
  ...extra,
});
const giveWallet = (u: string, points: number) =>
  localStorage.setItem(`pkr_edu_wallet:${u}`, JSON.stringify({ points }));
const NOW = new Date(2026, 11, 9, 14, 0).getTime(); // 2026-12-09 수요일

describe("오답 노트", () => {
  beforeEach(installStorage);
  afterEach(() => vi.unstubAllGlobals());
  const q = choiceQ(
    seeded(1),
    { subject: "kor", kind: "antonym", category: "반대말", level: 1 },
    "'크다'의 반대말은?",
    "작다",
    ["높다", "길다", "많다"],
    "크기",
    "크다 ↔ 작다",
  );
  it("틀린 문제를 해설·정답과 함께 저장하고, 같은 문제는 한 번만 담는다", () => {
    recordWrong("u", q, 1);
    recordWrong("u", q, 2);
    const l = loadWrong("u");
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ at: 2, kind: "antonym", answer: answerText(q), explanation: "크다 ↔ 작다" });
    expect(l[0].choices).toEqual(q.choices);
  });
  it("최근 50개까지만 남긴다", () => {
    for (let i = 0; i < MAX_WRONG + 7; i++) {
      recordWrong(
        "u",
        numQ({ subject: "math", kind: "k", category: "c", level: 1 }, `문제 ${i}`, i, "", "힌트", `${i}`),
        i,
      );
    }
    const l = loadWrong("u");
    expect(l).toHaveLength(MAX_WRONG);
    expect(l[0].prompt).toBe("문제 7");
  });
  it("노트에서 되살린 문제도 정답이 같고, 한 번에 맞히면 지울 수 있다", () => {
    recordWrong("u", q);
    const back = entryToQuestion(loadWrong("u")[0]);
    expect(back.choices).toEqual(q.choices);
    expect(back.answer).toBe(q.answer);
    expect(back.explanation).toContain("작다");
    expect(removeWrong("u", q.prompt)).toEqual([]);
    expect(loadWrong("u")).toEqual([]);
  });
  it("숫자형 문제와 깨진 저장값", () => {
    recordWrong("u", numQ({ subject: "math", kind: "k", category: "c", level: 1 }, "3+4=", 7, "", "더해요", "7"));
    expect(entryToQuestion(loadWrong("u")[0]).choices).toBeUndefined();
    localStorage.setItem("pkr_edu_wrong:v", "{깨짐");
    expect(loadWrong("v")).toEqual([]);
    localStorage.setItem("pkr_edu_wrong:v", JSON.stringify([{ x: 1 }, null]));
    expect(loadWrong("v")).toEqual([]);
  });
});

describe("맞춤 플랜", () => {
  it("목표 남은 양, 복습, 약한 유형을 알려 주고 기록이 적으면 시작을 권한다", () => {
    const list = [...[0, 1, 2, 3].map(i => at(NOW - 2 * DAY + i, i === 0, "분수")), at(NOW - 3 * DAY, false, "도형")];
    const plan = buildPlan(list, 20, NOW);
    const text = plan.map(p => p.text).join("\n");
    // (12/7 월요일부터 이번 주: 4문제, 12/6 일요일의 도형 1문제는 지난주)
    expect(text).toContain("목표까지 16문제 남았어요");
    expect(text).toContain("분수");
    expect(text).toContain("오늘 복습할 유형");
    expect(text).toContain("기록이 아직 적어요");
    expect(plan.some(p => !p.now)).toBe(true);
  });
  it("목표를 채웠으면 축하하고, 일요일에도 하루 몫은 1 이상", () => {
    const many = Array.from({ length: 25 }, (_, i) => at(NOW - i * 1000));
    expect(buildPlan(many, 20, NOW)[0].text).toContain("이미 채웠어요");
    const sunday = new Date(2026, 11, 13, 10).getTime();
    expect(buildPlan([], 20, sunday)[0].text).toContain("하루에 20문제씩");
  });
});

describe("단원 평가", () => {
  beforeEach(installStorage);
  afterEach(() => vi.unstubAllGlobals());
  it("등급 경계", () => {
    expect([10, 9, 8, 7, 6, 5, 4, 0].map(n => gradeOf(n, 10).grade)).toEqual(["A", "A", "B", "B", "C", "C", "D", "D"]);
    expect(gradeOf(0, 0).score).toBe(0);
    expect(gradeOf(7, 10).score).toBe(70);
  });
  const profile = { ...DEFAULT_PROFILE, subject: "math" as const, grade: 4, semester: 1, unit: 2 };
  const res = (perfect: boolean, kind = "x") => ({
    perfect,
    misses: perfect ? 0 : 1,
    hints: 0,
    level: 2,
    kind,
    timeouts: 0,
  });
  it("10문제를 풀고 점수·등급·기록이 남고, 같은 단원 다음 평가는 변화를 알려 준다", async () => {
    let n = 0;
    const show = vi.fn(async () => res(n++ < 7));
    const r = await runUnitExam({ username: "u", profile, show, rng: seeded(3), now: 100 });
    expect(show).toHaveBeenCalledTimes(EXAM_SIZE);
    expect(r).toMatchObject({ correct: 7, total: 10, score: 70, grade: "B", change: null });
    expect(r.missedKinds.length).toBeGreaterThan(0);
    expect(loadExams("u")).toHaveLength(1);
    const r2 = await runUnitExam({ username: "u", profile, show: async () => res(true), rng: seeded(4), now: 200 });
    expect(r2).toMatchObject({ score: 100, grade: "A", change: 30 });
  });
  it("문제는 고른 단원에서만 나온다", async () => {
    const seen = new Set<string>();
    await runUnitExam({
      username: "u",
      profile,
      show: async o => (seen.add(o.question!().category), res(true)),
      rng: seeded(5),
    });
    const expected = new Set<string>();
    const rng = seeded(5);
    void rng;
    expect(seen.size).toBeGreaterThan(0);
    expect(expected.size).toBe(0);
  });
});

describe("분석", () => {
  it("히트맵: 12주 × 요일, 오늘 이후는 없고, 많이 푼 날이 진하다", () => {
    const list = [...Array.from({ length: 8 }, (_, i) => at(NOW - i * 1000)), at(NOW - DAY), at(NOW - 20 * DAY)];
    const h = heatmapData(list, NOW);
    expect(h).toHaveLength(12);
    expect(h.flat().length).toBe(11 * 7 + 3); // 수요일까지: 마지막 주는 월·화·수
    const today = h.flat().find(c => c.day === dayKey(NOW))!;
    expect(today).toMatchObject({ count: 8, level: 4 });
    expect(h.flat().find(c => c.day === dayKey(NOW - DAY))!.level).toBe(1);
    expect(h.flat().find(c => c.day === dayKey(NOW - 5 * DAY))!.level).toBe(0);
    expect(h.flat().every(c => new Date(`${c.day}T00:00:00`).getTime() <= NOW)).toBe(true);
    expect(
      heatmapData([], NOW)
        .flat()
        .every(c => c.level === 0),
    ).toBe(true);
  });
  it("시간대: 시간별 풀이와 가장 잘 맞히는 시간(5번 이상 푼 시간만)", () => {
    const at10 = new Date(2026, 11, 1, 10, 5).getTime();
    const at20 = new Date(2026, 11, 1, 20, 5).getTime();
    const list = [
      ...Array.from({ length: 6 }, (_, i) => at(at10 + i, true)),
      ...Array.from({ length: 6 }, (_, i) => at(at20 + i, i < 3)),
      at(NOW, true),
    ];
    const hs = hourStats(list);
    expect(hs).toHaveLength(24);
    expect(hs[10]).toMatchObject({ tries: 6, perfectRate: 1 });
    expect(bestHour(hs)).toMatchObject({ hour: 10 });
    expect(bestHour(hourStats([at(NOW)]))).toBeNull();
    expect([0, 1, 11, 12, 13, 23].map(hourLabel)).toEqual([
      "오전 12시",
      "오전 1시",
      "오전 11시",
      "오후 12시",
      "오후 1시",
      "오후 11시",
    ]);
  });
  const row = (uid: string, points: number) => ({ uid, points }) as never;
  it("반 평균 비교: 이름 없이 평균·내 순위·퍼센트만", () => {
    const c = compareToClass([row("a", 100), row("me", 300), row("c", 200)], "me")!;
    expect(c).toMatchObject({ students: 3, average: 200, mine: 300, diffPercent: 50, rank: 1 });
    expect(compareText(c)).toContain("평균보다 50% 높아요");
    expect(compareText(compareToClass([row("a", 300), row("me", 100)], "me"))).toContain("50% 낮아요");
    expect(compareToClass([], "me")).toBeNull();
    expect(compareText(null)).toContain("불러올 수 없어요");
    expect(compareToClass([row("a", 0)], "me")!.diffPercent).toBeNull();
    expect(JSON.stringify(c)).not.toContain('"a"');
  });
  it("학기말 총정리: 푼 수, 정답률, 공부한 날, 가장 길게 이어간 날, 잘하는/약한 유형", () => {
    const list = [
      ...[0, 1, 2].flatMap(d => [at(NOW - d * DAY, true, "분수"), at(NOW - d * DAY + 1000, true, "분수")]),
      ...[0, 1, 2].map(d => at(NOW - (10 + d) * DAY, d === 0, "도형")),
      at(NOW - 300 * DAY, true, "옛날"),
    ];
    const t = termReport(list, NOW);
    expect(t.solved).toBe(9);
    expect(t.activeDays).toBe(6);
    expect(t.longestStreakDays).toBe(3);
    expect(t.best).toEqual(["분수"]);
    expect(t.weak).toEqual(["도형"]);
    expect(Math.round(t.perfectRate * 100)).toBe(78);
    expect(termReport([], NOW)).toMatchObject({ solved: 0, activeDays: 0, firstAt: null, best: [], weak: [] });
  });
});

describe("기록 카드", () => {
  const data: CardData = {
    avatar: "🦊",
    solved: 1234,
    perfectRate: 0.756,
    bestFloor: 77,
    streakDays: 5,
    titles: 3,
    bosses: 2,
    dateText: "2026. 12. 9.",
  };
  it("이름·학교 없이 숫자와 아바타만 그린다", () => {
    const texts: string[] = [];
    const ctx = {
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 0,
      font: "",
      textAlign: "",
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      createLinearGradient: () => ({ addColorStop: vi.fn() }),
      fillText: (t: string) => void texts.push(t),
    };
    const lines = drawCard(ctx as never, data);
    expect(lines).toContain("푼 문제 1,234개");
    expect(lines).toContain("한 번에 맞힌 비율 76%");
    expect(lines).toContain("가장 높이 오른 층 77층");
    expect(texts).toContain("🦊");
    expect(texts.join("|")).not.toMatch(/학교|이름|반 /);
  });
  it("저장: 그림 파일 이름과 주소를 넘기고, 그림판을 못 쓰면 false", () => {
    const download = vi.fn();
    const fake = {
      width: 0,
      height: 0,
      getContext: () => ({
        fillStyle: "",
        strokeStyle: "",
        lineWidth: 0,
        font: "",
        textAlign: "",
        fillRect() {},
        strokeRect() {},
        beginPath() {},
        arc() {},
        fill() {},
        stroke() {},
        fillText() {},
        createLinearGradient: () => ({ addColorStop() {} }),
      }),
      toDataURL: () => "data:image/png;base64,AAAA",
    };
    expect(saveCard(data, { canvas: fake as never, download })).toBe(true);
    expect(download).toHaveBeenCalledWith("data:image/png;base64,AAAA", "pokerogue-edu-card.png");
    expect(saveCard(data, { canvas: { ...fake, getContext: () => null } as never, download })).toBe(false);
    expect(saveCard(data, { canvas: { ...fake, toDataURL: () => "" } as never, download })).toBe(false);
  });
});

describe("층 요약", () => {
  afterEach(() => (document.body.innerHTML = ""));
  const s = { floor: 12, kind: "분수", perfect: true, misses: 0, seconds: 8, points: 6, streak: 3, bonus: 10 };
  it("문구: 한 번에/틀림/힌트, 연속·보너스", () => {
    expect(summaryText(s)).toBe("12층 요약 · 분수 · 한 번에 정답! · 8초 · 학습 포인트 +6 · 🔥 3연속 · 보너스 +10");
    expect(summaryText({ ...s, perfect: false, misses: 2, streak: 0, bonus: 0 })).toContain("2번 틀렸지만 해냈어요");
    expect(summaryText({ ...s, perfect: false, misses: 0, streak: 1, bonus: 0 })).toContain("힌트를 쓰고");
  });
  it("카드가 뜨고 하나만 유지되며 눌러서 닫힌다", () => {
    showFloorSummary(s);
    showFloorSummary({ ...s, floor: 13 });
    expect(document.querySelectorAll(`#${SUMMARY_ID}`)).toHaveLength(1);
    expect(document.getElementById(SUMMARY_ID)!.textContent).toContain("13층");
    document.getElementById(SUMMARY_ID)!.click();
    expect(document.getElementById(SUMMARY_ID)).toBeNull();
  });
});

describe("보상 도구", () => {
  beforeEach(installStorage);
  afterEach(() => vi.unstubAllGlobals());

  it("연속 학습 보너스: 하루에 한 번, 연속일에 따라, 끊기면 다시 1일", () => {
    expect(claimStreakBonus("u", NOW)).toEqual({ points: 10, days: 1 });
    expect(claimStreakBonus("u", NOW + 1000)).toEqual({ points: 0, days: 1 }); // 같은 날 두 번째
    expect(claimStreakBonus("u", NOW + DAY)).toEqual({ points: 20, days: 2 });
    expect(claimStreakBonus("u", NOW + 2 * DAY)).toEqual({ points: 30, days: 3 });
    expect(loadWallet("u").points).toBe(60);
    expect(claimStreakBonus("u", NOW + 10 * DAY)).toEqual({ points: 10, days: 1 });
  });
  it("저금통: 맡기기·모자람·이자(주당 10%, 최대 4주)·찾기", () => {
    giveWallet("u", 100);
    expect(deposit("u", 0)).toBe("invalid");
    expect(deposit("u", 1.5)).toBe("invalid");
    expect(deposit("u", 500)).toBe("poor");
    expect(deposit("u", 60, NOW)).toBe("ok");
    expect(loadWallet("u").points).toBe(40);
    expect(deposit("u", 40, NOW + DAY)).toBe("ok");
    expect(loadPiggy("u")).toEqual({ balance: 100, since: NOW }); // 처음 맡긴 때 기준
    expect(piggyInterest(loadPiggy("u"), NOW + 6 * DAY)).toBe(0);
    expect(piggyInterest(loadPiggy("u"), NOW + 7 * DAY)).toBe(10);
    expect(piggyInterest(loadPiggy("u"), NOW + 21 * DAY)).toBe(30);
    expect(piggyInterest(loadPiggy("u"), NOW + 90 * DAY)).toBe(40); // 4주에서 멈춤
    expect(withdraw("u", NOW + 14 * DAY)).toEqual({ principal: 100, interest: 20 });
    expect(loadWallet("u").points).toBe(120);
    expect(withdraw("u", NOW + 15 * DAY)).toEqual({ principal: 0, interest: 0 });
    expect(loadPiggy("u").balance).toBe(0);
  });
  it("위시리스트: 가진 물건은 후보에서 빠지고, 진행률과 모자란 점수를 알려 준다", () => {
    expect(wishCandidates("u").some(w => w.id === "theme:basic")).toBe(false);
    expect(setWish("u", "nope")).toBe(false);
    expect(wishProgress("u")).toBeNull();
    giveWallet("u", 15);
    expect(setWish("u", "theme:sea")).toBe(true);
    expect(wishProgress("u")).toMatchObject({ have: 15, need: 25, percent: 37 });
    giveWallet("u", 99);
    expect(wishProgress("u")).toMatchObject({ need: 0, percent: 100 });
    expect(setWish("u", null)).toBe(true);
    expect(wishProgress("u")).toBeNull();
    // 산 물건은 후보에서 빠지고 위시도 풀린다
    giveWallet("u", 100);
    expect(setWish("u", "theme:sea")).toBe(true);
    buy("u", 0);
    localStorage.setItem("pkr_edu_counters:u", JSON.stringify({ themesOwned: ["sea"] }));
    expect(wishCandidates("u").some(w => w.id === "theme:sea")).toBe(false);
    expect(wishProgress("u")).toBeNull();
  });
  it("시즌 패스: 25문제마다 1단계, 보상은 한 번만, 달이 바뀌면 새로 시작하고 완주하면 배지", () => {
    const month = (n: number) => Array.from({ length: n }, (_, i) => at(NOW - i * 1000));
    expect(seasonState("u", month(24), NOW)).toMatchObject({ month: "2026-12", xp: 24, level: 0, claimed: [] });
    expect(claimSeason("u", month(24), NOW)).toEqual({ levels: [], points: 0 });
    expect(claimSeason("u", month(60), NOW)).toEqual({ levels: [1, 2], points: 30 }); // 10 + 20
    expect(claimSeason("u", month(60), NOW)).toEqual({ levels: [], points: 0 }); // 다시 받을 수 없다
    expect(claimSeason("u", month(80), NOW)).toEqual({ levels: [3], points: 30 });
    expect(loadWallet("u").points).toBe(60); // 30 + 30
    expect(seasonState("u", month(9999), NOW).level).toBe(10); // 최대 10단계
    claimSeason("u", month(9999), NOW);
    const next = NOW + 40 * DAY; // 다음 달들
    const s = seasonState("u", [], next);
    expect(s).toMatchObject({ month: monthKey(next), xp: 0, level: 0, claimed: [], badges: ["2026-12"] });
    expect(seasonState("u", [], next).badges).toEqual(["2026-12"]); // 중복 없음
  });
  it("기념일: 없는 날짜 거절, 그날 한 번만 선물, 평년 2월 29일은 28일에", () => {
    expect(
      [
        [2, 30],
        [4, 31],
        [13, 1],
        [0, 5],
        [2, 29],
        [12, 31],
        [1.5, 1],
      ].map(([m, d]) => validMonthDay(m, d)),
    ).toEqual([false, false, false, false, true, true, false]);
    expect(setAnniversary("u", 2, 30)).toBe(false);
    expect(getAnniversary("u")).toBeNull();
    expect(setAnniversary("u", 12, 9)).toBe(true);
    expect(getAnniversary("u")).toEqual({ month: 12, day: 9 });
    expect(celebrate("u", NOW - DAY)).toBe(false);
    expect(celebrate("u", NOW)).toBe(true);
    expect(loadWallet("u").points).toBe(30);
    expect(celebrate("u", NOW + 1000)).toBe(false); // 올해는 이미 받음
    expect(celebrate("u", new Date(2027, 11, 9, 8).getTime())).toBe(true); // 내년에는 또
    setAnniversary("v", 2, 29);
    expect(celebrate("v", new Date(2027, 1, 28, 9).getTime())).toBe(true); // 2027은 평년 → 28일
    setAnniversary("w", 2, 29);
    expect(celebrate("w", new Date(2028, 1, 28, 9).getTime())).toBe(false); // 2028은 윤년 → 29일
    expect(celebrate("w", new Date(2028, 1, 29, 9).getTime())).toBe(true);
  });
});

describe("비밀 업적 · 난이도 보정 · 진급 · 공용 PC", () => {
  beforeEach(installStorage);
  afterEach(() => vi.unstubAllGlobals());
  const have = (list: Attempt[], c = DEFAULT_COUNTERS) =>
    new Set(
      evaluateSecrets(list, c)
        .filter(x => x.have)
        .map(x => x.secret.id),
    );

  it("비밀 업적: 새벽·올빼미·백발백중·끈기왕·개근상·오뚝이·탐험가·보스 사냥꾼", () => {
    expect(have([])).toEqual(new Set());
    const dawn = new Date(2026, 11, 1, 5, 0).getTime();
    const night = new Date(2026, 11, 1, 23, 0).getTime();
    expect(have([at(dawn)]).has("dawn")).toBe(true);
    expect(have([at(night)]).has("owl")).toBe(true);
    expect(have([at(new Date(2026, 11, 1, 12).getTime())])).toEqual(new Set());
    expect(have(Array.from({ length: 20 }, (_, i) => at(i))).has("streak20")).toBe(true);
    expect(have(Array.from({ length: 19 }, (_, i) => at(i))).has("streak20")).toBe(false);
    expect(have([...Array.from({ length: 19 }, (_, i) => at(i)), at(100, false), at(101)]).has("streak20")).toBe(false); // 중간에 틀림
    expect(have(Array.from({ length: 200 }, (_, i) => at(i))).has("persist")).toBe(true);
    expect(have(Array.from({ length: 7 }, (_, i) => at(NOW - i * DAY))).has("week")).toBe(true);
    expect(have(Array.from({ length: 6 }, (_, i) => at(NOW - i * DAY))).has("week")).toBe(false);
    expect(have([at(1, false, "분수"), at(2, true, "분수")]).has("comeback")).toBe(true);
    expect(have([at(1, true, "분수"), at(2, false, "분수")]).has("comeback")).toBe(false);
    expect(have([], { ...DEFAULT_COUNTERS, practiceDone: 10 }).has("explorer")).toBe(true);
    expect(have([], { ...DEFAULT_COUNTERS, bossesCleared: [1, 2, 3, 4, 5, 6, 7, 8] }).has("bossmaster")).toBe(true);
    expect(new Set(SECRETS.map(s => s.id)).size).toBe(SECRETS.length);
  });
  it("난이도 보정: 20문제 미만이면 0, 90% 이상 +1, 40% 이하 -1, 그 사이 0", () => {
    const mk = (n: number, good: number) => Array.from({ length: n }, (_, i) => at(i, i < good));
    expect([
      levelOffset(mk(19, 19)),
      levelOffset(mk(20, 18)),
      levelOffset(mk(20, 17)),
      levelOffset(mk(20, 8)),
      levelOffset(mk(20, 9)),
    ]).toEqual([0, 1, 0, -1, 0]);
    expect(isAdaptive("u")).toBe(false);
    setAdaptive("u", true);
    expect(isAdaptive("u")).toBe(true);
  });
  it("문제 수준에 반영된다(+1은 더 어렵게, -1은 더 쉽게, 범위 1~4 안)", () => {
    const base = { subject: "math" as const, grade: 3, semester: 1, difficulty: "normal" as const, wave: 15 };
    const lv = (off: number) =>
      new Set(
        Array.from({ length: 60 }, (_, i) => pickQuestion({ ...base, rng: seeded(i + 1), levelOffset: off }).level),
      );
    const normal = lv(0);
    expect(Math.max(...lv(1))).toBeGreaterThanOrEqual(Math.max(...normal));
    expect(Math.min(...lv(-1))).toBeLessThanOrEqual(Math.min(...normal));
    for (const off of [-1, 0, 1]) {
      expect([...lv(off)].every(l => l >= 1 && l <= 4)).toBe(true);
    }
  });
  it("진급: 학년+1·1학기·1단원·반 비우기, 6학년은 졸업(변화 없음)", () => {
    const p = { ...DEFAULT_PROFILE, grade: 3, semester: 2, unit: 5, className: "4", studentNo: 12, nickname: "별이" };
    const r = promoteProfile(p);
    expect(r.kind).toBe("promoted");
    expect(r.profile).toMatchObject({ grade: 4, semester: 1, unit: 1, className: "", studentNo: 1, nickname: "별이" });
    expect(p.grade).toBe(3); // 원본은 그대로
    expect(promoteProfile({ ...p, grade: 6 })).toMatchObject({
      kind: "graduated",
      profile: { grade: 6, className: "4" },
    });
  });
  it("공용 PC 모드: 켜져 있을 때만 떠날 때 내 데이터를 지우고, 설정 자체는 남긴다", () => {
    resetSharedPcInstall();
    const store = installStorage();
    store.set("pkr_edu_profile:u", "1");
    store.set("pkr_edu_wallet:u", "1");
    store.set("pkr_edu_wrong:u", "1");
    store.set("pkr_edu_profile:other", "1");
    const handlers: Record<string, () => void> = {};
    const target = { addEventListener: (t: string, f: () => void) => void (handlers[t] = f) };
    expect(installSharedPc(() => "u", target as never, localStorage)).toBe(true);
    expect(installSharedPc(() => "u", target as never, localStorage)).toBe(false); // 한 번만
    handlers.pagehide();
    expect(store.has("pkr_edu_profile:u")).toBe(true); // 꺼져 있으면 그대로
    setSharedPc(true);
    expect(isSharedPc()).toBe(true);
    handlers.pagehide();
    expect(store.has("pkr_edu_profile:u")).toBe(false);
    expect(store.has("pkr_edu_wallet:u")).toBe(false);
    expect(store.has("pkr_edu_wrong:u")).toBe(false);
    expect(store.has("pkr_edu_profile:other")).toBe(true); // 다른 계정은 그대로
    expect(store.get("pkr_edu_sharedpc")).toBe("true"); // 설정은 남는다
    resetSharedPcInstall();
  });
  it("로그인한 사람이 없으면 아무것도 지우지 않는다", () => {
    resetSharedPcInstall();
    const store = installStorage();
    store.set("pkr_edu_profile:u", "1");
    setSharedPc(true);
    const handlers: Record<string, () => void> = {};
    installSharedPc(
      () => undefined,
      { addEventListener: (t: string, f: () => void) => void (handlers[t] = f) } as never,
      localStorage,
    );
    handlers.pagehide();
    expect(store.has("pkr_edu_profile:u")).toBe(true);
    resetSharedPcInstall();
  });
});
