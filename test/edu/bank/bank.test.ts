import { BANK_TEMPLATE, MAX_BANK, parseBank, parseCsv } from "#app/edu/bank/csv";
import { runTeacherQuiz, toQuestion } from "#app/edu/bank/play";
import { loadWallet } from "#app/edu/game/wallet";
import { checkQuestionAnswer } from "#app/edu/question";
import type { MathGateOptions } from "#app/math/math-gate-ui";
import { seeded } from "#test/math/seeded-rng";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("CSV 나누기", () => {
  it('큰따옴표 안의 쉼표·줄바꿈·"" 와 CRLF, BOM 을 처리한다', () => {
    expect(parseCsv('﻿a,"b,c","d""e"\r\n"x\ny",z\r\n')).toEqual([
      ["a", "b,c", 'd"e'],
      ["x\ny", "z"],
    ]);
  });
  it("마지막 줄에 줄바꿈이 없어도 읽고, 빈 입력은 빈 목록", () => {
    expect(parseCsv("a,b")).toEqual([["a", "b"]]);
    expect(parseCsv("")).toEqual([]);
  });
});

describe("문제 은행 CSV 검사", () => {
  it("내려받는 양식 그대로 올릴 수 있다(선택형 + 숫자형)", () => {
    const r = parseBank(BANK_TEMPLATE);
    expect(r.errors).toEqual([]);
    expect(r.items).toHaveLength(2);
    expect(r.items[0]).toMatchObject({ prompt: "우리 반 이름은?", choices: ["해님", "달님", "별님"], answer: 0 });
    expect(r.items[1]).toMatchObject({ prompt: "3 + 4 = □", choices: null, answer: 7 });
  });
  it("머리글이 없어도 되고, 줄 번호가 들어간 쉬운 오류 문구를 준다", () => {
    expect(parseBank("1+1=,2").items).toHaveLength(1);
    const e = (t: string) => parseBank(`문제,정답\n${t}`).errors[0];
    expect(e(",3")).toContain("2번째 줄");
    expect(e("문제만")).toContain("정답을 적어 주세요");
    expect(e("질문,abc")).toContain("숫자");
    expect(e("질문,-3")).toContain("숫자");
    expect(e("질문,1234567")).toContain("숫자");
    expect(e(`${"가".repeat(201)},1`)).toContain("1~200글자");
    expect(e("질문,가,가")).toContain("서로 달라야");
    expect(e(`질문,${"가".repeat(41)},나`)).toContain("40글자");
    expect(e(`질문,1,,,,${"가".repeat(201)}`)).toContain("200글자 이하");
  });
  it("같은 문제 중복과 200개 초과를 막는다", () => {
    expect(parseBank("같은,1\n같은,2").errors[0]).toContain("같은 문제");
    const many = Array.from({ length: MAX_BANK + 1 }, (_, i) => `문제${i},${i}`).join("\n");
    expect(parseBank(many).errors.join()).toContain("200개까지");
    expect(parseBank(Array.from({ length: MAX_BANK }, (_, i) => `문제${i},${i}`).join("\n")).errors).toEqual([]);
  });
  it("빈 파일은 안내, 수식처럼 보이는 글은 그냥 글자로 둔다", () => {
    expect(parseBank("").errors).toEqual(["문제가 하나도 없어요."]);
    expect(parseBank("문제,정답\n").errors).toEqual(["문제가 하나도 없어요."]);
    expect(parseBank("=SUM(1+1),2").items[0].prompt).toBe("=SUM(1+1)");
  });
  it("오류가 있는 줄은 건너뛰고 나머지는 읽되 오류가 있으면 올리지 않을 수 있게 알려 준다", () => {
    const r = parseBank("좋음,1\n나쁨,abc\n또좋음,2");
    expect(r.items).toHaveLength(2);
    expect(r.errors).toHaveLength(1);
  });
});

describe("선생님 문제 풀기", () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  const item = {
    prompt: "해는 어디서 뜰까?",
    choices: ["동쪽", "서쪽", "남쪽", "북쪽"],
    answer: 0,
    hint: "",
    explanation: "",
  };

  it("선택형: 정답을 섞어도 정답 번호가 맞고, 힌트·해설이 비어 있으면 기본 문구", () => {
    for (let s = 1; s < 40; s++) {
      const q = toQuestion(item, seeded(s));
      expect([...q.choices!].sort()).toEqual(["동쪽", "북쪽", "서쪽", "남쪽"].sort());
      expect(q.choices![q.answer]).toBe("동쪽");
      expect(checkQuestionAnswer(q, String(q.answer + 1))).toBe(true);
      expect(q.hint.length).toBeGreaterThan(3);
      expect(q.explanation).toContain("동쪽");
    }
  });
  it("숫자형: 정답이 그대로", () => {
    const q = toQuestion({ prompt: "3+4=", choices: null, answer: 7, hint: "더해요", explanation: "7" }, seeded(1));
    expect(q.choices).toBeUndefined();
    expect(checkQuestionAnswer(q, "7")).toBe(true);
    expect(q.hint).toBe("더해요");
  });
  it("문제가 없으면 empty, 있으면 최대 5문제를 풀고 학습 포인트가 쌓인다", async () => {
    expect(await runTeacherQuiz({ username: "u", items: [] })).toEqual({ status: "empty" });
    const items = Array.from({ length: 8 }, (_, i) => ({ ...item, prompt: `문제 ${i}` }));
    const show = vi.fn(async () => ({
      perfect: true,
      misses: 0,
      hints: 0,
      level: 2,
      kind: "teacher-bank",
      timeouts: 0,
    }));
    const out = await runTeacherQuiz({ username: "u", items, rng: seeded(3), show });
    expect(out).toEqual({ status: "done", total: 5, correct: 5 });
    expect(show).toHaveBeenCalledTimes(5);
    expect(loadWallet("u").points).toBeGreaterThan(10);
    const asked = (show.mock.calls as unknown as [MathGateOptions][]).map(c => c[0].question!().prompt);
    expect(new Set(asked).size).toBe(5); // 같은 문제가 겹치지 않는다
  });
  it("틀리면 한 번에 맞힌 수에 반영된다", async () => {
    const show = vi.fn(async () => ({
      perfect: false,
      misses: 1,
      hints: 0,
      level: 2,
      kind: "teacher-bank",
      timeouts: 0,
    }));
    expect(await runTeacherQuiz({ username: "u", items: [item, { ...item, prompt: "둘" }], count: 2, show })).toEqual({
      status: "done",
      total: 2,
      correct: 0,
    });
  });
});
