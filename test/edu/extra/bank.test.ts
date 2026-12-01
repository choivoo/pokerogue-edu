import { EXTRA_COUNTS, listeningQuestion, multiStep, scienceQuestion, socialQuestion } from "#app/edu/extra/bank";
import { checkQuestionAnswer } from "#app/edu/question";
import { seeded } from "#test/math/seeded-rng";
import { describe, expect, it } from "vitest";

describe("교양 퀴즈(사회·과학)", () => {
  it("문제 수가 충분하다", () => {
    expect(EXTRA_COUNTS.science).toBeGreaterThanOrEqual(20);
    expect(EXTRA_COUNTS.social).toBeGreaterThanOrEqual(20);
  });
  for (const [name, make, category] of [
    ["과학", scienceQuestion, "과학"],
    ["사회", socialQuestion, "사회"],
  ] as const) {
    it(`${name}: 모든 문제가 4지선다이고 정답이 판정된다 (500번 뽑기)`, () => {
      const rng = seeded(42);
      const seen = new Set<string>();
      for (let i = 0; i < 500; i++) {
        const q = make(rng);
        seen.add(q.prompt);
        expect(q.category).toBe(category);
        expect(q.choices).toHaveLength(4);
        expect(new Set(q.choices).size).toBe(4);
        expect(q.hint.length).toBeGreaterThan(3);
        expect(q.explanation.length).toBeGreaterThan(3);
        expect(checkQuestionAnswer(q, String(q.answer + 1))).toBe(true);
        expect(checkQuestionAnswer(q, String(((q.answer + 1) % 4) + 1))).toBe(false);
      }
      expect(seen.size).toBeGreaterThanOrEqual(15); // 여러 문제가 고루 나온다
    });
  }
});

describe("서술형(단계 풀이)", () => {
  it("모든 단계가 숫자 답이고 해설에 답이 들어 있으며, 2단계 문제는 1단계 답을 알려 준다 (1000번)", () => {
    const rng = seeded(7);
    for (let i = 0; i < 1000; i++) {
      const steps = multiStep(rng);
      expect(steps.length).toBeGreaterThanOrEqual(2);
      steps.forEach((q, idx) => {
        expect(q.choices).toBeUndefined();
        expect(Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 999999).toBe(true);
        expect(q.explanation).toContain(String(q.answer));
        expect(q.prompt).toContain(`[${idx + 1}단계]`);
        expect(checkQuestionAnswer(q, String(q.answer))).toBe(true);
      });
      expect(steps[1].prompt).toContain(String(steps[0].answer));
    }
  });
});

describe("영어 듣기", () => {
  it("영어 단어를 소리로만 알려 주고(화면에는 숨김), 뜻 4지선다이며 정답이 맞다 (300번)", () => {
    const rng = seeded(9);
    for (let i = 0; i < 300; i++) {
      const q = listeningQuestion(rng);
      expect(q.speak).toMatch(/^[A-Za-z]/);
      expect(q.prompt).not.toContain(q.speak!);
      expect(q.choices).toHaveLength(4);
      expect(new Set(q.choices).size).toBe(4);
      expect(q.explanation).toContain(q.speak!);
      expect(q.explanation).toContain(q.choices![q.answer]);
      expect(checkQuestionAnswer(q, String(q.answer + 1))).toBe(true);
    }
  });
});

describe("서술형 템플릿 6종: 정답을 문제의 숫자에서 다시 계산해서 비교 (3000번)", () => {
  it("모든 템플릿이 나오고 두 단계 답이 정확하다", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      const [a, b] = multiStep(seeded(i + 1));
      const n1 = (a.prompt.match(/\d+/g) ?? []).map(Number).slice(1); // [1단계] 의 1 제외
      const n2 = (b.prompt.match(/\d+/g) ?? []).map(Number);
      if (a.prompt.includes("사과")) {
        seen.add("apple");
        expect(a.answer).toBe(n1[0] * n1[1]);
        expect(b.answer).toBe(a.answer + n2[1]);
      } else if (a.prompt.includes("구슬")) {
        seen.add("marble");
        expect(a.answer).toBe(n1[2] * n1[1]);
        expect(b.answer).toBe(n1[0] - a.answer);
        expect(b.answer).toBeGreaterThanOrEqual(0);
      } else if (a.prompt.includes("빵")) {
        seen.add("bread");
        expect(a.answer).toBe(n1[0] * n1[1]);
        expect(b.answer).toBe(n2[1] - a.answer);
        expect(b.answer).toBeGreaterThan(0);
      } else if (a.prompt.includes("사탕")) {
        seen.add("candy");
        expect(a.answer).toBe(n1[0] * n1[1]);
        expect(b.answer).toBe(a.answer - n2[1]);
        expect(b.answer).toBeGreaterThan(0);
      } else if (a.prompt.includes("직사각형")) {
        seen.add("rect");
        expect(a.answer).toBe(n1[0] + n1[1]);
        expect(b.answer).toBe(a.answer * 2);
      } else if (a.prompt.includes("영화")) {
        seen.add("movie");
        expect(a.answer).toBe(n1[0] * 60 + n1[1]);
        expect(b.answer).toBe(a.answer + n2[1]);
      }
    }
    expect(seen).toEqual(new Set(["apple", "marble", "bread", "candy", "rect", "movie"]));
  });
});
