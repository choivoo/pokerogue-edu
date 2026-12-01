import { byKind, speedAndAccuracy, weakest } from "#app/edu/learn/analysis";
import { type Attempt, loadAttempts, MAX_ATTEMPTS, recordAttempt } from "#app/edu/learn/history";
import { buildReviewQueue, dueNow } from "#app/edu/learn/review";
import { hintCost, recommendGrade, speedBonus, weekProgress } from "#app/edu/learn/tuning";
import { beforeEach, describe, expect, it } from "vitest";

const DAY = 86_400_000;
const at = (kind: string, perfect: boolean, t: number, extra: Partial<Attempt> = {}): Attempt => ({
  at: t,
  subject: "math",
  kind,
  level: 2,
  perfect,
  misses: perfect ? 0 : 1,
  hints: 0,
  ms: 0,
  ...extra,
});

describe("풀이 기록", () => {
  beforeEach(() => localStorage.clear());
  it("저장하고 500개까지만 남긴다", () => {
    for (let i = 0; i < MAX_ATTEMPTS + 5; i++) {
      recordAttempt("u", at("a", true, i));
    }
    const list = loadAttempts("u");
    expect(list).toHaveLength(MAX_ATTEMPTS);
    expect(list[0].at).toBe(5);
  });
  it("깨진 저장값은 빈 목록", () => {
    localStorage.setItem("pkr_edu_attempts:u", "{깨짐");
    expect(loadAttempts("u")).toEqual([]);
    localStorage.setItem("pkr_edu_attempts:u", JSON.stringify([{ x: 1 }, at("a", true, 1)]));
    expect(loadAttempts("u")).toHaveLength(1);
  });
});

describe("약점 분석", () => {
  const list = [
    ...[0, 1, 2, 3].map(i => at("분수", i === 0, i)),
    ...[0, 1, 2, 3].map(i => at("덧셈", true, 10 + i)),
    at("도형", false, 20),
  ];
  it("유형별 한 번에 맞힌 비율", () => {
    const m = Object.fromEntries(byKind(list).map(s => [s.kind, s]));
    expect(m["분수"].perfectRate).toBe(0.25);
    expect(m["덧셈"].perfectRate).toBe(1);
  });
  it("약한 유형만, 3번 이상 푼 것만 뽑는다", () => {
    expect(weakest(list).map(s => s.kind)).toEqual(["분수"]);
  });
  it("속도와 정확도를 따로 계산한다", () => {
    expect(speedAndAccuracy([])).toEqual({ accuracy: 0, avgMs: 0 });
    expect(speedAndAccuracy([at("a", true, 1, { ms: 1000 }), at("a", false, 2, { ms: 3000 })])).toEqual({
      accuracy: 0.5,
      avgMs: 2000,
    });
  });
});

describe("간격 반복 복습 (1·3·7일)", () => {
  it("틀리면 1일 뒤가 복습일", () => {
    const q = buildReviewQueue([at("분수", false, 0)]);
    expect(q).toEqual([{ subject: "math", kind: "분수", stage: 0, dueAt: DAY }]);
    expect(dueNow(q, DAY - 1)).toEqual([]);
    expect(dueNow(q, DAY)).toHaveLength(1);
  });
  it("복습일 이후 맞히면 3일, 7일로 넘어가고 끝나면 졸업한다", () => {
    const l = [at("분수", false, 0), at("분수", true, DAY), at("분수", true, 4 * DAY), at("분수", true, 11 * DAY)];
    expect(buildReviewQueue(l.slice(0, 2))[0]).toMatchObject({ stage: 1, dueAt: 4 * DAY });
    expect(buildReviewQueue(l.slice(0, 3))[0]).toMatchObject({ stage: 2, dueAt: 11 * DAY });
    expect(buildReviewQueue(l)).toEqual([]);
  });
  it("복습일 전에 맞힌 건 단계를 올리지 않고, 다시 틀리면 처음부터", () => {
    expect(buildReviewQueue([at("a", false, 0), at("a", true, 100)])[0].stage).toBe(0);
    expect(buildReviewQueue([at("a", false, 0), at("a", true, DAY), at("a", false, 2 * DAY)])[0]).toMatchObject({
      stage: 0,
      dueAt: 3 * DAY,
    });
  });
  it("틀린 적 없는 유형은 큐에 없다", () => {
    expect(buildReviewQueue([at("a", true, 0)])).toEqual([]);
  });
});

describe("힌트·속도·학년 추천·목표", () => {
  it("힌트 값은 층에 따라 늘고 200에서 멈춘다", () => {
    expect(hintCost(0)).toBe(20);
    expect(hintCost(50)).toBe(70);
    expect(hintCost(9999)).toBe(200);
  });
  it("속도 보너스: 빠르고 완벽할 때만", () => {
    expect(speedBonus(5000, true)).toBe(3);
    expect(speedBonus(12000, true)).toBe(1);
    expect(speedBonus(20000, true)).toBe(0);
    expect(speedBonus(1000, false)).toBe(0);
    expect(speedBonus(0, true)).toBe(0);
  });
  it("학년 추천: 기록이 모자라면 유지, 잘하면 올리고 못하면 내린다", () => {
    const mk = (n: number, good: number) => Array.from({ length: n }, (_, i) => at("a", i < good, i));
    expect(recommendGrade(mk(10, 10))).toBe("keep");
    expect(recommendGrade(mk(20, 19))).toBe("up");
    expect(recommendGrade(mk(20, 6))).toBe("down");
    expect(recommendGrade(mk(20, 14))).toBe("keep");
  });
  it("주간 목표: 이번 주 월요일부터 센다", () => {
    const wed = new Date(2026, 11, 2, 12).getTime(); // 2026-12-02 수요일
    const mon = new Date(2026, 10, 30, 1).getTime();
    const lastSun = new Date(2026, 10, 29, 23).getTime();
    const list = [at("a", true, lastSun), at("a", true, mon), at("a", true, wed)];
    expect(weekProgress(list, { perWeek: 2 }, wed)).toEqual({ done: 2, reached: true });
    expect(weekProgress(list, { perWeek: 3 }, wed).reached).toBe(false);
  });
});
