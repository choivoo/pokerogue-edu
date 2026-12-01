import { buildDailySet, buyRetry, isDoneToday, loadDaily, runDaily, todayKey } from "#app/edu/extra/daily";
import { loadWallet } from "#app/edu/game/wallet";
import { loadAttempts } from "#app/edu/learn/history";
import { DEFAULT_PROFILE } from "#app/edu/profile";
import type { Question } from "#app/edu/question";
import type { MathGateOptions, MathGateResult } from "#app/math/math-gate-ui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

const profile = { ...DEFAULT_PROFILE, subject: "math" as const, grade: 4, semester: 1 };
const NOW = new Date(2026, 11, 3, 10).getTime();

/** 모든 문제를 한 번에 맞히는 가짜 관문 (본 문제들을 기록한다) */
function fakeShow(perfect = true) {
  const asked: Question[] = [];
  const show = vi.fn(async (o: MathGateOptions): Promise<MathGateResult> => {
    const q = o.question!(undefined);
    asked.push(q);
    return { perfect, misses: perfect ? 0 : 1, hints: 0, level: q.level, kind: q.kind, timeouts: 0 };
  });
  return { show, asked };
}

describe("오늘의 도전", () => {
  beforeEach(installStorage);
  afterEach(() => vi.unstubAllGlobals());

  it("같은 날·같은 학년이면 모두 같은 문제, 날짜가 바뀌면 다른 문제", () => {
    const a = buildDailySet(profile, "2026-12-03").map(x => x.q.prompt);
    const b = buildDailySet(profile, "2026-12-03").map(x => x.q.prompt);
    const c = buildDailySet(profile, "2026-12-04").map(x => x.q.prompt);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(a).toHaveLength(7);
  });
  it("구성: 일반 2 + 과학 + 사회 + 영어 듣기 + 서술형 2단계, 일반만 풀이 기록 대상", () => {
    const set = buildDailySet(profile, "2026-12-03");
    expect(set.map(x => x.regular)).toEqual([true, true, false, false, false, false, false]);
    expect(set[2].q.category).toBe("과학");
    expect(set[3].q.category).toBe("사회");
    expect(set[4].q.category).toBe("듣기");
    expect(set[4].q.speak).toBeTruthy();
    expect(set[5].q.category).toBe("서술형");
    expect(set[6].q.prompt).toContain("[2단계]");
  });
  it("끝까지 풀면 기록·학습 포인트·완료 표시가 남고, 같은 날 다시 하면 막힌다", async () => {
    const { show, asked } = fakeShow(true);
    const r = await runDaily({ username: "u", profile, show, now: NOW });
    expect(r).toEqual({ status: "done", total: 7, correct: 7 });
    expect(asked).toHaveLength(7);
    expect(loadDaily("u")).toEqual({ date: todayKey(NOW), total: 7, correct: 7 });
    expect(loadAttempts("u")).toHaveLength(2); // 일반 문제 2개만
    expect(loadWallet("u").points).toBeGreaterThan(0);
    const again = fakeShow();
    expect(await runDaily({ username: "u", profile, show: again.show, now: NOW })).toEqual({ status: "already" });
    expect(again.show).not.toHaveBeenCalled();
    // 다음 날은 다시 할 수 있다
    expect(isDoneToday("u", NOW + 86_400_000)).toBe(false);
  });
  it("틀리면 한 번에 맞힌 수에 반영된다", async () => {
    const r = await runDaily({ username: "u", profile, show: fakeShow(false).show, now: NOW });
    expect(r).toMatchObject({ status: "done", correct: 0 });
  });
  it("다시 도전권: 포인트가 모자라면 못 사고, 충분하면 30점이 빠지고 다시 할 수 있다", async () => {
    expect(buyRetry("u", NOW)).toBe(false); // 아직 안 했음
    await runDaily({ username: "u", profile, show: fakeShow().show, now: NOW });
    localStorage.setItem("pkr_edu_wallet:u", JSON.stringify({ points: 29 }));
    expect(buyRetry("u", NOW)).toBe(false);
    expect(isDoneToday("u", NOW)).toBe(true);
    localStorage.setItem("pkr_edu_wallet:u", JSON.stringify({ points: 100 }));
    expect(buyRetry("u", NOW)).toBe(true);
    expect(loadWallet("u").points).toBe(70);
    expect(isDoneToday("u", NOW)).toBe(false);
    expect((await runDaily({ username: "u", profile, show: fakeShow().show, now: NOW })).status).toBe("done");
  });
});
