import {
  attendanceStreak,
  comboMultiplier,
  dailySeed,
  earnPoints,
  guaranteedReward,
  infiniteLevelBonus,
  previewOdds,
  spend,
  streakDayBonus,
  titleFor,
} from "#app/edu/game/rules";
import { describe, expect, it, vi } from "vitest";

describe("3단계 규칙", () => {
  it("콤보 배율", () => {
    expect([0, 2, 3, 5, 12, 99].map(comboMultiplier)).toEqual([1, 1, 1.1, 1.3, 2, 2]);
  });
  it("연속 학습일 보너스", () => {
    expect([0, 1, 7, 100].map(streakDayBonus)).toEqual([0, 10, 120, 300]);
  });
  it("연속 출석: 오늘부터 거꾸로 끊기기 전까지", () => {
    expect(attendanceStreak(["2026-12-01", "2026-11-30", "2026-11-28"], "2026-12-01")).toBe(2);
    expect(attendanceStreak(["2026-11-30"], "2026-12-01")).toBe(0);
    expect(attendanceStreak(["2026-12-01", "2026-12-01"], "2026-12-01")).toBe(1);
    expect(attendanceStreak(["2026-03-01", "2026-02-28"], "2026-03-01")).toBe(2);
  });
  it("일일 씨앗: 같은 날 같고 다른 날 다르다", () => {
    expect(dailySeed("2026-12-01")).toBe(dailySeed("2026-12-01"));
    expect(dailySeed("2026-12-01")).not.toBe(dailySeed("2026-12-02"));
  });
  it("무한 모드 보정", () => {
    expect([200, 201, 220, 221, 420].map(infiniteLevelBonus)).toEqual([0, 1, 2, 2, 12]);
  });
  it("학습 포인트 지갑", () => {
    expect(earnPoints({ points: 0 }, true, 3).points).toBe(6);
    expect(earnPoints({ points: 1 }, false, 0).points).toBe(2);
    expect(spend({ points: 5 }, 6).ok).toBe(false);
    expect(spend({ points: 5 }, 5)).toEqual({ ok: true, wallet: { points: 0 } });
    expect(spend({ points: 5 }, -1).ok).toBe(false);
  });
  it("칭호", () => {
    expect([9, 10, 50, 200].map(n => titleFor("분수", n))).toEqual([null, "분수 초보", "분수 달인", "분수 마스터"]);
  });
  it("확정 보상과 확률 미리보기", () => {
    expect([0, 4, 5, 10].map(n => guaranteedReward(n, 5))).toEqual([false, false, true, true]);
    expect(guaranteedReward(5, 0)).toBe(false);
    expect(previewOdds({ a: 1, b: 3 })).toEqual({ a: 25, b: 75 });
    expect(previewOdds({ a: 0 })).toEqual({ a: 0 });
  });
});

import { loadWallet, rewardSolve } from "#app/edu/game/wallet";

describe("학습 포인트 보상 (콤보 + 속도)", () => {
  it("빨리 맞히면 보너스, 느리거나 틀리면 없다", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
    try {
      expect(rewardSolve("u", true, 2, 1, 5000).points).toBe(4 + 3); // 2×수준2 + 속도 3
      expect(rewardSolve("u", true, 2, 1, 40_000).points).toBe(7 + 4); // 느림: 보너스 없음
      expect(rewardSolve("u", false, 2, 1, 1000).points).toBe(11 + 2); // 틀림: 속도 보너스 없음
      expect(rewardSolve("u", true, 2, 5, 0).points).toBe(13 + Math.round(4 * 1.3)); // 5연속 콤보 ×1.3
      expect(loadWallet("u").points).toBe(13 + 5);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
