/** 힌트 값(#9), 속도 보너스(#10), 학년 추천(#11), 개인 목표(#153) */
import type { Attempt } from "#app/edu/learn/history";

/** 힌트 한 번의 코인 값 (층이 높을수록 조금 비싸다, 최대 200) */
export function hintCost(wave: number): number {
  return Math.min(200, 20 + Math.floor(Math.max(0, wave) / 10) * 10);
}

/** 빨리 맞히면 +보너스. 기준 시간의 절반 이하 +3, 기준 이하 +1, 그 외 0 (틀렸거나 힌트를 썼으면 0) */
export function speedBonus(ms: number, perfect: boolean, baseMs = 15_000): number {
  if (!perfect || ms <= 0) {
    return 0;
  }
  return ms <= baseMs / 2 ? 3 : ms <= baseMs ? 1 : 0;
}

export type GradeAdvice = "up" | "down" | "keep";

/** 최근 `window` 번 풀이로 난이도(학년)를 올릴지 내릴지 제안한다. 기록이 모자라면 그대로. */
export function recommendGrade(list: readonly Attempt[], window = 20): GradeAdvice {
  const recent = list.slice(-window);
  if (recent.length < window) {
    return "keep";
  }
  const rate = recent.filter(a => a.perfect).length / recent.length;
  return rate >= 0.9 ? "up" : rate <= 0.4 ? "down" : "keep";
}

export interface Goal {
  /** 일주일에 풀 문제 수 */
  perWeek: number;
}

/** 이번 주(월요일 0시부터)에 푼 문제 수와 목표 달성 여부 */
export function weekProgress(
  list: readonly Attempt[],
  goal: Goal,
  now = Date.now(),
): { done: number; reached: boolean } {
  const d = new Date(now);
  const sinceMonday = (d.getDay() + 6) % 7;
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - sinceMonday).getTime();
  const done = list.filter(a => a.at >= start).length;
  return { done, reached: done >= goal.perWeek };
}
