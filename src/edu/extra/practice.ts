/** 도서관 연습: 세트 하나에서 문제를 5개 뽑아 풀고 학습 포인트를 받는다. 랭킹 점수와는 무관하다. */

import { DIFFICULTY_RULES } from "#app/edu/difficulty";
import { multiStep } from "#app/edu/extra/bank";
import { makePracticeQuestion, PRACTICE_SETS, type TypeMultiplier } from "#app/edu/extra/practice-bank";
import { rewardSolve } from "#app/edu/game/wallet";
import type { Question } from "#app/edu/question";
import { claimStreakBonus } from "#app/edu/tools/rewards";
import { updateCounters } from "#app/edu/world/counters";
import { type MathGateOptions, type MathGateResult, showMathGate } from "#app/math/math-gate-ui";

/** 같은 문제가 겹치지 않게 최대 `n`개 뽑는다 */
export function buildPractice(id: string, rng: () => number, n = 5, typeMult?: TypeMultiplier): Question[] {
  if (!PRACTICE_SETS.some(s => s.id === id)) {
    throw new Error(`알 수 없는 연습 세트: ${id}`);
  }
  if (id === "steps") {
    // 서술형은 2단계가 한 묶음이다: 묶음 단위로 뽑아서 1단계 → 2단계 순서를 지킨다 (3묶음 = 6단계)
    const chains: Question[] = [];
    const seenChain = new Set<string>();
    for (let i = 0; i < 100 && chains.length < Math.ceil(n / 2) * 2; i++) {
      const chain = multiStep(rng);
      if (!seenChain.has(chain[0].prompt)) {
        seenChain.add(chain[0].prompt);
        chains.push(...chain);
      }
    }
    return chains;
  }
  const out: Question[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < n * 30 && out.length < n; i++) {
    const q = makePracticeQuestion(id, rng, typeMult);
    const key = `${q.prompt}|${q.speak ?? ""}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(q);
    }
  }
  return out;
}

export interface PracticeOutcome {
  total: number;
  correct: number;
}

export async function runPractice(opts: {
  username: string;
  setId: string;
  rng?: () => number;
  count?: number;
  typeMult?: TypeMultiplier;
  show?: (o: MathGateOptions) => Promise<MathGateResult>;
}): Promise<PracticeOutcome> {
  const show = opts.show ?? showMathGate;
  const qs = buildPractice(opts.setId, opts.rng ?? Math.random, opts.count ?? 5, opts.typeMult);
  let correct = 0;
  let streak = 0;
  for (const q of qs) {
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
    rewardSolve(opts.username, r.perfect, q.level, streak, Date.now() - started);
  }
  claimStreakBonus(opts.username);
  updateCounters(opts.username, c => ({ ...c, practiceDone: c.practiceDone + 1 }));
  return { total: qs.length, correct };
}

/** 게임의 실제 타입표(실패하면 undefined → 상성 문제는 모두 보통으로 처리되지 않도록 세트를 숨긴다) */
export async function gameTypeChart(): Promise<TypeMultiplier | undefined> {
  try {
    const { getTypeDamageMultiplier } = await import("#data/type");
    const t = getTypeDamageMultiplier(0, 1); // 게임 장면이 없으면 여기서 예외
    void t;
    return (a, d) => getTypeDamageMultiplier(a, d);
  } catch {
    return;
  }
}
