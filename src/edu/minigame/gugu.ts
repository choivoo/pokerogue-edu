/** 구구단 스피드 레이스 (#107, #191): 10문제를 얼마나 빨리, 틀리지 않고 푸는지 겨룬다. 기록은 이 기기에만 저장. */
import { DIFFICULTY_RULES } from "#app/edu/difficulty";
import { numQ, type Question } from "#app/edu/question";
import { type MathGateOptions, type MathGateResult, showMathGate } from "#app/math/math-gate-ui";
import { randInt } from "#app/math/math-problems";

const KEY = "pkr_edu_gugu:";

export interface GuguBest {
  /** 틀린 횟수를 더한 점수 시간(초): 걸린 시간 + 틀린 횟수 × 5 */
  score: number;
  seconds: number;
  misses: number;
}

export function buildRace(rng: () => number, n = 10): Question[] {
  const out: Question[] = [];
  let lastKey = "";
  while (out.length < n) {
    const a = randInt(rng, 2, 9);
    const b = randInt(rng, 2, 9);
    const key = `${Math.min(a, b)}x${Math.max(a, b)}`;
    if (key === lastKey) {
      continue;
    }
    lastKey = key;
    out.push(
      numQ(
        { subject: "math", kind: "gugu-race", category: "구구단", level: 1 },
        `${a} × ${b} = □`,
        a * b,
        "",
        `${a}단을 외워 봐요.`,
        `${a} × ${b} = ${a * b}`,
      ),
    );
  }
  return out;
}

export const raceScore = (seconds: number, misses: number): number => Math.round((seconds + misses * 5) * 10) / 10;

export function loadBest(username: string): GuguBest | null {
  try {
    const b = JSON.parse(localStorage.getItem(KEY + username) ?? "null");
    return b && Number.isFinite(b.score) ? b : null;
  } catch {
    return null;
  }
}

export interface RaceResult extends GuguBest {
  newRecord: boolean;
}

export async function runRace(opts: {
  username: string;
  rng?: () => number;
  show?: (o: MathGateOptions) => Promise<MathGateResult>;
  now?: () => number;
}): Promise<RaceResult> {
  const show = opts.show ?? showMathGate;
  const now = opts.now ?? Date.now;
  const questions = buildRace(opts.rng ?? Math.random);
  const started = now();
  let misses = 0;
  for (const q of questions) {
    const r = await show({
      wave: 0,
      lang: "ko",
      names: [],
      streak: 0,
      bonus: 0,
      rule: DIFFICULTY_RULES.easy,
      question: () => q,
    });
    misses += r.misses;
  }
  const seconds = Math.round((now() - started) / 100) / 10;
  const score = raceScore(seconds, misses);
  const best = loadBest(opts.username);
  const newRecord = !best || score < best.score;
  if (newRecord) {
    try {
      localStorage.setItem(KEY + opts.username, JSON.stringify({ score, seconds, misses }));
    } catch {
      // 저장 못 하면 이번 접속 동안만
    }
  }
  return { score, seconds, misses, newRecord };
}
