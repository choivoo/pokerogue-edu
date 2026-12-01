/**
 * 오늘의 도전 (#35, #4): 날짜마다 정해진 문제 세트(일반 2 + 과학 1 + 사회 1 + 영어 듣기 1 + 서술형 2단계).
 * 같은 날·같은 학년·과목이면 누구나 같은 문제를 푼다. 하루에 한 번이고, 학습 포인트로 다시 도전권을 살 수 있다.
 */
import { DIFFICULTY_RULES } from "#app/edu/difficulty";
import { listeningQuestion, multiStep, scienceQuestion, socialQuestion } from "#app/edu/extra/bank";
import { dailySeed } from "#app/edu/game/rules";
import { buy, RETRY_COST, rewardSolve } from "#app/edu/game/wallet";
import { recordAttempt } from "#app/edu/learn/history";
import type { LearnerProfile } from "#app/edu/profile";
import type { Question } from "#app/edu/question";
import { pickQuestion } from "#app/edu/select";
import { claimStreakBonus } from "#app/edu/tools/rewards";
import { updateCounters } from "#app/edu/world/counters";
import { type MathGateOptions, type MathGateResult, showMathGate } from "#app/math/math-gate-ui";

const KEY = "pkr_edu_daily:";

export interface DailyState {
  date: string;
  total: number;
  correct: number;
}

/** 'YYYY-MM-DD' (이 기기의 날짜) */
export function todayKey(now = Date.now()): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** 시험·재현용 난수 (mulberry32) */
export function rngFromSeed(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function loadDaily(username: string): DailyState | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY + username) ?? "null");
    return s && typeof s.date === "string"
      ? { date: s.date, total: Number(s.total) || 0, correct: Number(s.correct) || 0 }
      : null;
  } catch {
    return null;
  }
}

function saveDaily(username: string, s: DailyState | null): void {
  try {
    if (s) {
      localStorage.setItem(KEY + username, JSON.stringify(s));
    } else {
      localStorage.removeItem(KEY + username);
    }
  } catch {
    // 저장 못 하면 이번 접속 동안만
  }
}

export const isDoneToday = (username: string, now = Date.now()): boolean => loadDaily(username)?.date === todayKey(now);

/** 오늘의 문제 세트. `regular` 가 true 인 것만 풀이 기록(복습·약점 분석)에 남는다. */
export function buildDailySet(
  p: Pick<LearnerProfile, "subject" | "grade" | "semester">,
  date: string,
): { q: Question; regular: boolean }[] {
  const rng = rngFromSeed(dailySeed(`${date}:${p.subject}:${p.grade}:${p.semester}`));
  const regular = (): Question =>
    pickQuestion({ subject: p.subject, grade: p.grade, semester: p.semester, difficulty: "normal", wave: 10, rng });
  return [
    { q: regular(), regular: true },
    { q: regular(), regular: true },
    { q: scienceQuestion(rng), regular: false },
    { q: socialQuestion(rng), regular: false },
    { q: listeningQuestion(rng), regular: false },
    ...multiStep(rng).map(q => ({ q, regular: false })),
  ];
}

type Show = (opts: MathGateOptions) => Promise<MathGateResult>;

export type DailyOutcome = { status: "already" } | { status: "done"; total: number; correct: number };

/** 오늘의 도전을 진행한다. 이미 했으면 아무것도 하지 않는다. */
export async function runDaily(opts: {
  username: string;
  profile: LearnerProfile;
  show?: Show;
  now?: number;
}): Promise<DailyOutcome> {
  const { username, profile } = opts;
  const now = opts.now ?? Date.now();
  if (isDoneToday(username, now)) {
    return { status: "already" };
  }
  const show = opts.show ?? showMathGate;
  const set = buildDailySet(profile, todayKey(now));
  let correct = 0;
  let streak = 0;
  for (const { q, regular } of set) {
    const started = Date.now();
    const r = await show({
      wave: 9,
      lang: "ko",
      names: [],
      streak,
      bonus: 0,
      rule: DIFFICULTY_RULES.normal,
      question: () => q,
    });
    streak = r.perfect ? streak + 1 : 0;
    correct += r.perfect ? 1 : 0;
    rewardSolve(username, r.perfect, q.level, streak, Date.now() - started);
    if (regular) {
      recordAttempt(username, {
        at: Date.now(),
        subject: profile.subject,
        kind: r.kind,
        level: r.level,
        perfect: r.perfect,
        misses: r.misses,
        hints: r.hints,
        ms: Date.now() - started,
      });
    }
  }
  claimStreakBonus(username, now);
  saveDaily(username, { date: todayKey(now), total: set.length, correct });
  updateCounters(username, c => ({ ...c, dailyDone: c.dailyDone + 1 }));
  return { status: "done", total: set.length, correct };
}

/** 다시 도전권: 학습 포인트를 내면 오늘의 도전을 한 번 더 할 수 있다 */
export function buyRetry(username: string, now = Date.now()): boolean {
  if (!isDoneToday(username, now)) {
    return false;
  }
  if (!buy(username, RETRY_COST)) {
    return false;
  }
  saveDaily(username, null);
  return true;
}
