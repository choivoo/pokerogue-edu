import {
  addSticker,
  canSendSticker,
  classContest,
  goalProgress,
  isFriendCode,
  isSafePhrase,
  makeFriendCode,
  rankTeams,
  seasonKey,
  weekKey,
  withoutBlocked,
} from "#app/edu/social/social";
import { describe, expect, it } from "vitest";

describe("4단계 소셜 규칙", () => {
  it("안전 문구만 허용", () => {
    expect(isSafePhrase("힘내!")).toBe(true);
    expect(isSafePhrase("전화번호 알려줘")).toBe(false);
  });
  it("스티커 한도: 한 사람 3개, 하루 10개, 자기 자신 불가, 날이 바뀌면 초기화", () => {
    let log = { day: "d1", sent: {} as Record<string, number> };
    for (let i = 0; i < 3; i++) {
      expect(canSendSticker(log, "d1", "a", "me")).toBe(true);
      log = addSticker(log, "d1", "a");
    }
    expect(canSendSticker(log, "d1", "a", "me")).toBe(false);
    expect(canSendSticker(log, "d1", "me", "me")).toBe(false);
    expect(canSendSticker(log, "d2", "a", "me")).toBe(true);
    for (const t of ["b", "c", "d", "e"]) {
      for (let i = 0; i < 2; i++) {
        log = addSticker(log, "d1", t);
      }
    }
    expect(canSendSticker(log, "d1", "z", "me")).toBe(false); // 3+8=11
    expect(addSticker(log, "d2", "a").sent).toEqual({ a: 1 });
  });
  it("협동 랭킹: 팀별 최고, 높은 층 → 먼저 도달", () => {
    const r = rankTeams([
      { team: "A", wave: 10, at: 5 },
      { team: "A", wave: 30, at: 9 },
      { team: "B", wave: 30, at: 3 },
      { team: "C", wave: 5, at: 1 },
    ]);
    expect(r.map(x => x.team)).toEqual(["B", "A", "C"]);
    expect(r[1].wave).toBe(30);
    expect(
      rankTeams(
        [
          { team: "A", wave: 1, at: 1 },
          { team: "B", wave: 1, at: 2 },
        ],
        1,
      ),
    ).toHaveLength(1);
  });
  it("주차·시즌 키", () => {
    expect(weekKey(new Date(2026, 11, 1))).toBe("2026-W49");
    expect(weekKey(new Date(2026, 0, 1))).toBe("2026-W01");
    expect(weekKey(new Date(2027, 0, 1))).toBe("2026-W53");
    expect(seasonKey(new Date(2026, 0, 15))).toBe("2026-01");
  });
  it("반 대항전은 1인당 평균으로 공평하게", () => {
    const r = classContest([
      { cls: "1반", points: 1000, students: 10 },
      { cls: "2반", points: 1500, students: 30 },
      { cls: "3반", points: 0, students: 0 },
    ]);
    expect(r.map(x => x.cls)).toEqual(["1반", "2반", "3반"]);
    expect(r[0].average).toBe(100);
  });
  it("공동 목표 진행률", () => {
    expect([goalProgress(5000, 10000), goalProgress(20000, 10000), goalProgress(1, 0)]).toEqual([50, 100, 0]);
  });
  it("친구 코드는 헷갈리는 글자가 없다", () => {
    for (let i = 0; i < 200; i++) {
      expect(isFriendCode(makeFriendCode())).toBe(true);
    }
    expect(isFriendCode("ABC0EF")).toBe(false);
    expect(isFriendCode("ABCDE")).toBe(false);
  });
  it("차단한 사람은 걸러낸다", () => {
    expect(withoutBlocked([{ id: "a" }, { id: "b" }], new Set(["b"]))).toEqual([{ id: "a" }]);
  });
});
