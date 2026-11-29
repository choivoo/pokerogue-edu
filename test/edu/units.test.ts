import { DEFAULT_PROFILE, validateProfile } from "#app/edu/profile";
import { type Subject, termIndex } from "#app/edu/question";
import { pickQuestion, termCategories } from "#app/edu/select";
import { clampUnit, unitByNo, unitLabel, unitsFor } from "#app/edu/units";
import { describe, expect, it } from "vitest";

const seeded = (seed: number) => {
  let s = seed;
  return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
};
const SUBJECTS: Subject[] = ["math", "kor", "eng"];

describe("단원 목록 (1~6단원)", () => {
  it("학기마다 5~6개 단원이 있고(1학년 1학기만 5개) 번호는 1부터 차례로", () => {
    for (const s of SUBJECTS) {
      for (let t = 0; t < 12; t++) {
        const list = unitsFor(s, t);
        expect(list.length, `${s} ${t}`).toBeGreaterThanOrEqual(5);
        expect(list.length, `${s} ${t}`).toBeLessThanOrEqual(6);
        expect(list.map(u => u.no)).toEqual(list.map((_, i) => i + 1));
        for (const u of list) {
          expect(u.name.length).toBeGreaterThan(0);
        }
      }
    }
    expect(unitsFor("math", 0)).toHaveLength(5);
    expect(unitsFor("math", 11)).toHaveLength(6);
  });

  it("화면에 보이는 이름은 '1단원 (대표 이름)' 모양", () => {
    expect(unitLabel(unitsFor("math", 10)[0])).toBe("1단원 (분수의 나눗셈)");
    expect(unitLabel(unitsFor("math", 11)[3])).toBe("4단원 (비례식과 비례배분)");
    expect(unitLabel(unitsFor("math", 11)[1])).toBe("2단원 (소수의 나눗셈)");
  });

  it("단원에 연결된 문제 유형이 모두 실제로 있는 유형이다 (오타 방지)", () => {
    for (const s of SUBJECTS) {
      for (let t = 0; t < 12; t++) {
        for (const u of unitsFor(s, t)) {
          for (const pick of u.picks) {
            const available = termCategories(s, pick.term);
            const some = pick.categories.filter(c => available.includes(c));
            expect(
              some.length,
              `${s} ${t}학기 ${unitLabel(u)} → ${pick.categories.join(",")} (학기 ${pick.term}에는 ${available.join(",")})`,
            ).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it("모든 과목 · 학기 · 단원에서 문제가 그 단원의 유형으로 나온다", () => {
    const rng = seeded(2026);
    for (const s of SUBJECTS) {
      for (let t = 0; t < 12; t++) {
        const grade = Math.floor(t / 2) + 1;
        const semester = (t % 2) + 1;
        expect(termIndex(grade, semester)).toBe(t);
        for (const u of unitsFor(s, t)) {
          const allowed = new Set(u.picks.flatMap(p => p.categories));
          for (let i = 0; i < 12; i++) {
            const q = pickQuestion({ subject: s, grade, semester, difficulty: "normal", wave: 15, rng, unit: u.no });
            expect(allowed.has(q.category), `${s} ${grade}-${semester} ${unitLabel(u)}: ${q.category}`).toBe(true);
          }
        }
      }
    }
  });

  it("번호 찾기: 없는 번호는 첫 단원, 비어 있으면 1", () => {
    expect(unitByNo("math", 11, 4)?.name).toBe("비례식과 비례배분");
    expect(unitByNo("math", 0, 6)?.no).toBe(1);
    expect(clampUnit("math", 0, 6)).toBe(1);
    expect(clampUnit("math", 11, undefined)).toBe(1);
    expect(clampUnit("kor", 11, 5)).toBe(5);
  });

  it("프로필 검사: 단원은 1~6", () => {
    const base = {
      ...DEFAULT_PROFILE,
      school: { code: "x", name: "연습초등학교", region: "" },
      className: "3",
      studentNo: 1,
    };
    expect(validateProfile({ ...base, unit: 4 }).unit).toBeUndefined();
    expect(validateProfile({ ...base, unit: 0 }).unit).toBeTruthy();
    expect(validateProfile({ ...base, unit: 7 }).unit).toBeTruthy();
    expect(validateProfile({ ...base, unit: 2.5 }).unit).toBeTruthy();
  });
});
