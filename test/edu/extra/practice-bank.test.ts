import type { BattleScene } from "#app/battle-scene";
import { WORDS } from "#app/edu/bank-english";
import { drawFigure, figureLabel } from "#app/edu/extra/figure";
import {
  brainQuestion,
  codingQuestion,
  DICTATION,
  dictationQuestion,
  FIELD,
  fieldQuestion,
  figureQuestion,
  HANJA,
  HISTORY,
  hanjaQuestion,
  historyQuestion,
  makePracticeQuestion,
  PASSAGES,
  PRACTICE_SETS,
  readingQuestion,
  simulate,
  spellingQuestion,
  TYPE_NAMES,
  typeQuestion,
} from "#app/edu/extra/practice-bank";
import { checkQuestionAnswer, type Question } from "#app/edu/question";
import { globalScene, initGlobalScene } from "#app/globals/global-scene";
import { PokemonType } from "#enums/pokemon-type";
import { seeded } from "#test/math/seeded-rng";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const valid = (q: Question) => {
  const ctx = JSON.stringify(q).slice(0, 200);
  expect(q.prompt.trim().length, ctx).toBeGreaterThan(3);
  expect(q.hint.trim().length, ctx).toBeGreaterThan(3);
  expect(q.explanation.trim().length, ctx).toBeGreaterThan(2);
  expect(`${q.prompt}${q.hint}${q.explanation}${(q.choices ?? []).join("")}`, ctx).not.toMatch(
    /undefined|NaN|\[object|null/,
  );
  if (q.choices) {
    const n = q.choices.length;
    expect(n === 3 || n === 4, ctx).toBe(true); // 받아쓰기는 3지선다
    expect(new Set(q.choices).size, ctx).toBe(n);
    expect(checkQuestionAnswer(q, String(q.answer + 1)), ctx).toBe(true);
    expect(checkQuestionAnswer(q, String(((q.answer + 1) % n) + 1)), ctx).toBe(false);
  } else {
    expect(Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 999999, ctx).toBe(true);
    expect(q.explanation, ctx).toContain(String(q.answer));
    expect(checkQuestionAnswer(q, String(q.answer)), ctx).toBe(true);
    expect(checkQuestionAnswer(q, String(q.answer + 1)), ctx).toBe(false);
  }
};

describe("문제 자료 검사", () => {
  it("한국사: 24문제, 정답이 오답과 겹치지 않고 같은 문제가 없다", () => {
    expect(HISTORY.length).toBeGreaterThanOrEqual(24);
    expect(new Set(HISTORY.map(h => h[0])).size).toBe(HISTORY.length);
    for (const [q, a, w] of HISTORY) {
      expect(new Set([a, ...w]).size, q).toBe(4);
    }
    for (let i = 0; i < 300; i++) {
      valid(historyQuestion(seeded(i + 1)));
    }
  });
  it("한자: 훈음이 서로 다르고 문제마다 오답 3개", () => {
    expect(HANJA.length).toBeGreaterThanOrEqual(30);
    expect(new Set(HANJA.map(h => h[0])).size).toBe(HANJA.length);
    expect(new Set(HANJA.map(h => h[1])).size).toBe(HANJA.length);
    for (let i = 0; i < 300; i++) {
      const q = hanjaQuestion(seeded(i + 1));
      valid(q);
      const ch = q.prompt.match(/'(.)'/)![1];
      expect(q.choices![q.answer]).toBe(HANJA.find(h => h[0] === ch)![1]);
    }
  });
  it("독서: 모든 글에 질문이 있고, 정답은 선택지 중 하나, 오답과 겹치지 않는다", () => {
    expect(PASSAGES.length).toBeGreaterThanOrEqual(8);
    for (const p of PASSAGES) {
      expect(p.text.length).toBeGreaterThan(30);
      for (const it of p.qs) {
        expect(new Set([it.a, ...it.wrong]).size, it.q).toBe(4);
      }
    }
    for (let i = 0; i < 200; i++) {
      const q = readingQuestion(seeded(i + 1));
      valid(q);
      expect(q.prompt).toContain("[글을 읽어요]");
    }
  });
  it("받아쓰기: 낱말을 소리로만 알려 주고(화면에 숨김), 바른 표기가 정답이다", () => {
    for (const d of DICTATION) {
      expect(d.wrong).not.toContain(d.right);
      expect(new Set([d.right, ...d.wrong]).size).toBe(3);
    }
    for (let i = 0; i < 200; i++) {
      const q = dictationQuestion(seeded(i + 1));
      valid(q);
      expect(q.speak).toBeTruthy();
      expect(q.prompt).not.toContain(q.speak!);
      expect(q.choices![q.answer]).toBe(q.speak);
      expect(q.choices).toHaveLength(3);
    }
  });
  it("영어 철자: 오답은 진짜 낱말이 아니고 정답과 다르다", () => {
    const real = new Set(WORDS.map(w => w.en.toLowerCase()));
    for (let i = 0; i < 400; i++) {
      const q = spellingQuestion(seeded(i + 1));
      valid(q);
      const correct = q.choices![q.answer];
      expect(real.has(correct)).toBe(true);
      q.choices!.forEach((c, j) => {
        if (j !== q.answer) {
          expect(real.has(c), `${c} 은(는) 진짜 낱말`).toBe(false);
          expect(c).not.toBe(correct);
        }
      });
      expect(WORDS.some(w => w.en === correct && q.prompt.includes(w.ko))).toBe(true);
    }
  });
  it("날씨·필드: 8문제, 정답이 겹치지 않는다", () => {
    expect(FIELD.length).toBeGreaterThanOrEqual(8);
    for (let i = 0; i < 200; i++) {
      valid(fieldQuestion(seeded(i + 1)));
    }
  });
});

describe("계산으로 만든 문제는 정답을 따로 다시 계산해서 비교", () => {
  it("사고력 수학 3000번: 형식과 정답", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      const q = brainQuestion(seeded(i + 1));
      valid(q);
      const nums = (q.prompt.match(/\d+/g) ?? []).map(Number);
      if (q.prompt.startsWith("규칙을 찾아")) {
        seen.add("seq");
        const s = nums.slice(0, 4);
        const d = s[1] - s[0];
        const arith = s[2] - s[1] === d && s[3] - s[2] === d && q.answer === s[3] + d;
        const ratio = s[1] / s[0];
        const geom = s[1] % s[0] === 0 && s[2] === s[1] * ratio && s[3] === s[2] * ratio && q.answer === s[3] * ratio;
        const square = Math.sqrt(s[0]) % 1 === 0 && q.answer === (Math.sqrt(s[3]) + 1) ** 2;
        seen.add(arith ? "arith" : geom ? "geom" : "square");
        const fits = arith || geom || square;
        expect(fits, q.prompt).toBe(true);
      } else if (q.prompt.includes("아버지는")) {
        seen.add("age");
        expect(q.answer).toBe(nums[0] + nums[1] + nums[2] * 2);
      } else if (q.prompt.includes("악수")) {
        seen.add("hand");
        expect(q.answer).toBe((nums[0] * (nums[0] - 1)) / 2);
      } else if (q.prompt.includes("계단")) {
        seen.add("stairs");
        const f = [1, 1];
        for (let k = 2; k <= nums[0]; k++) {
          f.push(f[k - 1] + f[k - 2]);
        }
        expect(q.answer).toBe(f[nums[0]]);
      } else if (q.prompt.includes("합은")) {
        seen.add("sumdiff");
        const [sum, diff] = nums;
        expect(sum % 2).toBe(diff % 2);
        expect(q.answer).toBe((sum + diff) / 2);
        expect(q.answer - (sum - q.answer)).toBe(diff);
      }
    }
    expect(seen).toEqual(new Set(["seq", "arith", "geom", "square", "age", "hand", "stairs", "sumdiff"])); // 모든 종류가 나온다
  });
  it("코딩: 로봇 좌표를 따로 시뮬레이션해서 정답과 같고, 판 밖으로 나가지 않는다 (1500번)", () => {
    let loops = 0;
    for (let i = 0; i < 1500; i++) {
      const q = codingQuestion(seeded(i + 1));
      valid(q);
      if (!q.choices) {
        const [a, c] = q.prompt.match(/\d+/g)!.slice(0, 2).map(Number);
        expect(q.answer).toBe(a + c);
        continue;
      }
      const m = q.prompt.match(/명령: (.*)\n/)![1];
      const rep = m.match(/^\((.*)\) 를 2번 반복$/);
      loops += rep ? 1 : 0;
      const cmds = rep ? rep[1].replace(/\s/g, "").repeat(2) : m.replace(/\s/g, "");
      const end = simulate(cmds);
      expect(end[0]).toBeGreaterThanOrEqual(0);
      expect(end[0]).toBeLessThanOrEqual(4);
      expect(end[1]).toBeGreaterThanOrEqual(0);
      expect(end[1]).toBeLessThanOrEqual(4);
      expect(q.choices[q.answer]).toBe(`(${end[0]}, ${end[1]})`);
    }
    expect(loops).toBeGreaterThan(50); // 반복 문제도 나온다
  });
  it("시뮬레이터: →↑←↓ 한 바퀴는 제자리", () => {
    expect(simulate("→↑←↓")).toEqual([2, 2]);
    expect(simulate("→→↑")).toEqual([4, 3]);
    expect(simulate("")).toEqual([2, 2]);
  });
  it("그림·그래프 1500번: 그림 데이터에서 정답을 다시 계산해서 비교", () => {
    const kinds = new Set<string>();
    for (let i = 0; i < 1500; i++) {
      const q = figureQuestion(seeded(i + 1));
      valid(q);
      const f = q.figure!;
      kinds.add(f.kind);
      if (f.kind === "bar") {
        if (q.choices) {
          expect(q.choices[q.answer]).toBe(f.labels[f.values.indexOf(Math.max(...f.values))]);
        } else {
          const label = f.labels.find(l => q.prompt.includes(`${l}은(는)`))!;
          expect(q.answer).toBe(f.values[f.labels.indexOf(label)]);
        }
        expect(Math.max(...f.values)).toBeLessThanOrEqual(f.max);
      } else if (f.kind === "shapes") {
        const name = q.prompt.match(/그림에서 (.+)은\(는\)/)![1];
        const target = new Map([
          ["원", "circle"],
          ["사각형", "square"],
          ["삼각형", "triangle"],
        ]).get(name);
        expect(q.answer).toBe(f.items.filter(s => s === target).length);
      } else {
        const text = `${f.hour}시${f.minute ? ` ${f.minute}분` : ""}`;
        expect(q.choices![q.answer]).toBe(text);
      }
    }
    expect(kinds).toEqual(new Set(["bar", "shapes", "clock"]));
  });
  it("그림 그리기: 막대·도형·시계가 SVG 로 그려지고 접근성 이름이 있다", () => {
    const bar = drawFigure({ kind: "bar", labels: ["가", "나", "다", "라"], values: [1, 5, 9, 3], max: 10 });
    expect(bar.getAttribute("role")).toBe("img");
    expect(bar.querySelectorAll("rect")).toHaveLength(4);
    expect(bar.getAttribute("aria-label")).toContain("나 5");
    const shapes = drawFigure({ kind: "shapes", items: ["circle", "square", "triangle", "circle"] });
    expect(shapes.querySelectorAll("circle")).toHaveLength(2);
    expect(shapes.querySelectorAll("rect")).toHaveLength(1);
    expect(shapes.querySelectorAll("polygon")).toHaveLength(1);
    const clock = drawFigure({ kind: "clock", hour: 3, minute: 15 });
    expect(clock.querySelectorAll("line")).toHaveLength(2);
    expect(clock.querySelectorAll("text")).toHaveLength(12);
    // 3시 정각의 짧은바늘은 오른쪽(3시 방향)을 가리킨다
    const h = drawFigure({ kind: "clock", hour: 3, minute: 0 }).querySelectorAll("line")[0];
    expect(Number(h.getAttribute("x2"))).toBeGreaterThan(130);
    expect(Math.abs(Number(h.getAttribute("y2")) - 100)).toBeLessThan(1);
    expect(figureLabel({ kind: "clock", hour: 3, minute: 15 })).toBe("시계 3시 15분");
  });
  it("그림에 글자를 넣어도 태그로 해석되지 않는다", () => {
    const svg = drawFigure({
      kind: "bar",
      labels: ["<img src=x onerror=1>", "b", "c", "d"],
      values: [1, 2, 3, 4],
      max: 10,
    });
    expect(svg.querySelector("img")).toBeNull();
    expect(svg.textContent).toContain("<img");
  });
});

describe("타입 상성: 게임의 실제 타입표", () => {
  // 게임 장면이 필요한 '챌린지 적용'만 통과시키기 위해, 챌린지가 없는 최소한의 장면을 잠깐 넣었다가 되돌린다
  const saved = globalScene;
  beforeAll(() => initGlobalScene({ gameMode: { challenges: [] } } as unknown as BattleScene));
  afterAll(() => initGlobalScene(saved));
  it("이름 목록이 게임의 타입 번호와 같은 순서다", () => {
    expect(TYPE_NAMES).toHaveLength(18);
    expect(TYPE_NAMES[PokemonType.FIRE]).toBe("불꽃");
    expect(TYPE_NAMES[PokemonType.WATER]).toBe("물");
    expect(TYPE_NAMES[PokemonType.GRASS]).toBe("풀");
    expect(TYPE_NAMES[PokemonType.ELECTRIC]).toBe("전기");
    expect(TYPE_NAMES[PokemonType.GHOST]).toBe("고스트");
    expect(TYPE_NAMES[PokemonType.FAIRY]).toBe("페어리");
    expect(TYPE_NAMES[PokemonType.NORMAL]).toBe("노말");
    expect(TYPE_NAMES[PokemonType.DRAGON]).toBe("드래곤");
  });
  it("실제 표로 만든 문제의 정답이 표와 같다 (1500번), 효과 있는 짝이 더 자주 나온다", async () => {
    const { getTypeDamageMultiplier } = await import("#data/type");
    const mult = (a: number, d: number) => getTypeDamageMultiplier(a, d);
    expect(mult(PokemonType.WATER, PokemonType.FIRE)).toBe(2);
    expect(mult(PokemonType.FIRE, PokemonType.WATER)).toBe(0.5);
    expect(mult(PokemonType.NORMAL, PokemonType.GHOST)).toBe(0);
    expect(mult(PokemonType.GROUND, PokemonType.FLYING)).toBe(0);
    expect(mult(PokemonType.ELECTRIC, PokemonType.GROUND)).toBe(0);
    expect(mult(PokemonType.DRAGON, PokemonType.FAIRY)).toBe(0);
    let special = 0;
    for (let i = 0; i < 1500; i++) {
      const q = typeQuestion(seeded(i + 1), mult);
      valid(q);
      const [, a, d] = q.prompt.match(/^(\S+) 타입 기술을 (\S+) 타입/)!;
      const m = mult(TYPE_NAMES.indexOf(a as never), TYPE_NAMES.indexOf(d as never));
      expect(q.choices![q.answer]).toContain(`×${m}`);
      special += m === 1 ? 0 : 1;
    }
    expect(special).toBeGreaterThan(1000);
  });
});

describe("연습 세트 목록", () => {
  it("모든 세트가 문제를 만들고, 알 수 없는 세트는 오류", () => {
    expect(PRACTICE_SETS).toHaveLength(13);
    expect(new Set(PRACTICE_SETS.map(s => s.id)).size).toBe(13);
    for (const s of PRACTICE_SETS) {
      valid(makePracticeQuestion(s.id, seeded(7), () => 2));
    }
    expect(() => makePracticeQuestion("nope", seeded(1))).toThrow("알 수 없는");
  });
});
