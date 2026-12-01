/** 문제 은행 품질 검수 (#99): 낱말·문장 자료의 빈칸·중복·모순을 자동으로 찾는다. */
import { SENTENCES, WORDS } from "#app/edu/bank-english";
import { describe, expect, it } from "vitest";

describe("문제 은행 품질 검수 (#99)", () => {
  it("영어 낱말: 비어 있지 않고, 같은 영어에 뜻이 모순되지 않는다", () => {
    expect(WORDS.length).toBeGreaterThan(100);
    const seen = new Map<string, Set<string>>();
    for (const w of WORDS) {
      expect(w.en.trim(), JSON.stringify(w)).toMatch(/^[A-Za-z][A-Za-z' .-]*$/);
      expect(w.ko.trim().length, JSON.stringify(w)).toBeGreaterThan(0);
      expect(w.from).toBeGreaterThanOrEqual(0);
      expect(w.from).toBeLessThanOrEqual(11);
      const key = `${w.cat}|${w.en.toLowerCase()}`;
      const set = seen.get(key) ?? new Set<string>();
      set.add(w.ko);
      seen.set(key, set);
    }
    for (const [key, set] of seen) {
      expect(set.size, `${key} 의 뜻이 여러 가지: ${[...set]}`).toBe(1);
    }
  });

  it("영어 문장: 정답이 오답과 겹치지 않고, 학기 범위가 올바르다", () => {
    expect(SENTENCES.length).toBeGreaterThan(50);
    for (const s of SENTENCES) {
      const ctx = JSON.stringify(s);
      expect(s.q.trim().length, ctx).toBeGreaterThan(3);
      expect(s.a.trim().length, ctx).toBeGreaterThan(0);
      expect(s.wrong.length, ctx).toBeGreaterThanOrEqual(2);
      expect(s.wrong, ctx).not.toContain(s.a);
      expect(new Set(s.wrong).size, ctx).toBe(s.wrong.length);
      expect(s.hint.trim().length, ctx).toBeGreaterThan(2);
      expect(s.from, ctx).toBeLessThanOrEqual(s.to);
      expect(s.from).toBeGreaterThanOrEqual(0);
      expect(s.to).toBeLessThanOrEqual(11);
    }
  });

  it("영어 문장: 같은 문제 본문이 겹치지 않는다", () => {
    const seen = new Set<string>();
    const dup: string[] = [];
    for (const s of SENTENCES) {
      const k = `${s.q}|${s.a}`;
      if (seen.has(k)) {
        dup.push(k);
      }
      seen.add(k);
    }
    expect(dup).toEqual([]);
  });
});
