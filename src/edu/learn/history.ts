/** 풀이 기록 (#1, #2, #10): 층마다 어떤 유형을 어떻게 풀었는지 이 기기에 최근 500개까지 저장한다. */
import type { Subject } from "#app/edu/question";

export interface Attempt {
  at: number;
  subject: Subject;
  kind: string;
  level: number;
  /** 한 번에, 힌트 없이 맞혔는지 */
  perfect: boolean;
  misses: number;
  hints: number;
  /** 푸는 데 걸린 시간(ms). 모르면 0 */
  ms: number;
}

export const MAX_ATTEMPTS = 500;
const KEY = "pkr_edu_attempts:";

function storage(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return;
  }
}

export function loadAttempts(username: string): Attempt[] {
  try {
    const raw = storage()?.getItem(KEY + username);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter(a => a && typeof a.kind === "string" && typeof a.at === "number") : [];
  } catch {
    return [];
  }
}

export function recordAttempt(username: string, a: Attempt): Attempt[] {
  const list = [...loadAttempts(username), a].slice(-MAX_ATTEMPTS);
  try {
    storage()?.setItem(KEY + username, JSON.stringify(list));
  } catch {
    // 저장 못 하면 이번 접속 동안만
  }
  return list;
}
