/**
 * 부정행위 의심 감지 (#97): 풀이 시간이 사람답지 않으면 표시만 한다(벌점·차단 없음).
 * 읽는 시간이 필요하므로 글자 수에 따라 "최소 시간"을 정하고, 그보다 빠르게 계속 맞히면 의심한다.
 */
export interface SolveTiming {
  promptLength: number;
  ms: number;
  correct: boolean;
}

/** 이 길이의 문제를 읽고 답하는 데 걸리는 최소 시간(ms) */
export function minHumanMs(promptLength: number): number {
  return 600 + promptLength * 25;
}

export interface CheatVerdict {
  suspicious: boolean;
  reason: string;
}

/** 최근 풀이들을 보고 판단한다. 한두 번 빠른 건 괜찮고, 정답을 빠르게 연달아 맞히면 의심. */
export function assessRecent(recent: readonly SolveTiming[], streakLimit = 5): CheatVerdict {
  let run = 0;
  let worst = 0;
  for (const s of recent) {
    if (s.correct && s.ms < minHumanMs(s.promptLength)) {
      run++;
      worst = Math.max(worst, run);
    } else {
      run = 0;
    }
  }
  return worst >= streakLimit
    ? { suspicious: true, reason: `너무 빠른 정답이 ${worst}번 연속이에요.` }
    : { suspicious: false, reason: "" };
}
