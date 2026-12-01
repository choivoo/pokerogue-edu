/** 선생님 문제 풀기: 우리 반 문제 은행에서 최대 5문제를 골라 푼다. 랭킹 점수와는 무관하고 학습 포인트만 쌓인다. */

import type { BankItem } from "#app/edu/bank/csv";
import { DIFFICULTY_RULES } from "#app/edu/difficulty";
import { rewardSolve } from "#app/edu/game/wallet";
import { choiceQ, numQ, type Question, shuffle } from "#app/edu/question";
import { type MathGateOptions, type MathGateResult, showMathGate } from "#app/math/math-gate-ui";

const BASE = { subject: "kor", kind: "teacher-bank", category: "선생님 문제", level: 2 } as const;

/** 서버가 준 문제를 화면용 문제로. 선택형은 정답을 섞어서 낸다. */
export function toQuestion(item: BankItem, rng: () => number): Question {
  const hint = item.hint || "차근차근 생각해 봐요.";
  if (item.choices && item.choices.length >= 2) {
    const correct = item.choices[item.answer] ?? item.choices[0];
    const wrong = item.choices.filter((_, i) => i !== item.answer);
    return choiceQ(rng, BASE, item.prompt, correct, wrong, hint, item.explanation || `정답은 ${correct}`);
  }
  return numQ(BASE, item.prompt, item.answer, "", hint, item.explanation || `정답은 ${item.answer}`);
}

export type TeacherQuizOutcome = { status: "empty" } | { status: "done"; total: number; correct: number };

export async function runTeacherQuiz(opts: {
  username: string;
  items: readonly BankItem[];
  count?: number;
  rng?: () => number;
  show?: (o: MathGateOptions) => Promise<MathGateResult>;
}): Promise<TeacherQuizOutcome> {
  if (opts.items.length === 0) {
    return { status: "empty" };
  }
  const rng = opts.rng ?? Math.random;
  const show = opts.show ?? showMathGate;
  const picked = shuffle(rng, opts.items).slice(0, opts.count ?? 5);
  let correct = 0;
  let streak = 0;
  for (const item of picked) {
    const q = toQuestion(item, rng);
    const started = Date.now();
    const r = await show({
      wave: 9,
      lang: "ko",
      names: [],
      streak,
      bonus: 0,
      rule: DIFFICULTY_RULES.easy,
      question: () => q,
    });
    streak = r.perfect ? streak + 1 : 0;
    correct += r.perfect ? 1 : 0;
    rewardSolve(opts.username, r.perfect, 2, streak, Date.now() - started);
  }
  return { status: "done", total: picked.length, correct };
}
