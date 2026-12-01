import {
  allowedFeatures,
  csvCell,
  DEFAULT_A11Y,
  guardianReport,
  homeworkDone,
  isClassCode,
  makeClassCode,
  normalizeA11y,
  timeState,
  toCsv,
} from "#app/edu/care/care";
import { describe, expect, it } from "vitest";

describe("5단계 교사·보호자·접근성", () => {
  it("CSV: 따옴표 이스케이프와 수식 시작 글자 무력화", () => {
    expect(csvCell('a"b')).toBe('"a""b"');
    expect(csvCell("=1+1")).toBe(`"'=1+1"`);
    expect(csvCell("-5")).toBe(`"'-5"`);
    expect(csvCell(7)).toBe('"7"');
    expect(toCsv(["이름", "점수"], [["가", 1]])).toBe('"이름","점수"\r\n"가","1"');
  });
  it("보호자 리포트: 숫자만, 이름 없음, 풀이가 없어도 오류 없음", () => {
    const t = guardianReport({ solved: 20, perfect: 15, days: 3, weakKinds: ["분수", "도형"] });
    expect(t).toContain("3일 동안 20문제");
    expect(t).toContain("75%");
    expect(t).toContain("분수, 도형");
    expect(guardianReport({ solved: 0, perfect: 0, days: 0, weakKinds: [] })).toContain("0%");
  });
  it("시간 제한", () => {
    expect([0, 24, 25, 30].map(m => timeState(m, 30))).toEqual(["ok", "ok", "rest-soon", "rest-now"]);
    expect(timeState(999, 0)).toBe("ok");
  });
  it("접근성 설정: 범위 보정, 모르는 값 무시, 저학년 모드는 크게", () => {
    expect(normalizeA11y(null)).toEqual(DEFAULT_A11Y);
    expect(normalizeA11y({ fontScale: 9, touchScale: 0, colorBlind: "x", highContrast: "yes" })).toEqual({
      ...DEFAULT_A11Y,
      fontScale: 2,
    });
    expect(normalizeA11y({ juniorMode: true })).toMatchObject({ fontScale: 1.25, touchScale: 1.5, juniorMode: true });
    expect(normalizeA11y({ fontScale: Number.NaN }).fontScale).toBe(1);
  });
  it("교사 안전 설정", () => {
    expect(allowedFeatures({ hideRanking: true, disableChat: false, disableStickers: true })).toEqual({
      ranking: false,
      chat: true,
      stickers: false,
    });
  });
  it("숙제 진행", () => {
    expect(homeworkDone(3, 10)).toEqual({ done: 3, remaining: 7, complete: false });
    expect(homeworkDone(12, 10)).toEqual({ done: 10, remaining: 0, complete: true });
  });
  it("학급 코드", () => {
    for (let i = 0; i < 100; i++) {
      expect(isClassCode(makeClassCode())).toBe(true);
    }
    expect(isClassCode("ABCDEFG1")).toBe(false);
  });
});
