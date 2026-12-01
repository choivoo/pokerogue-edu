/** 비밀 업적(#196), 난이도 자동 보정(#109), 진급(#32), 공용 PC 모드(#82) */

import { attendanceStreak } from "#app/edu/game/rules";
import { eraseLocalData } from "#app/edu/infra/erase";
import type { Attempt } from "#app/edu/learn/history";
import type { LearnerProfile } from "#app/edu/profile";
import { dayKey, readJson, writeJson } from "#app/edu/tools/store";
import type { Counters } from "#app/edu/world/counters";

// #region 비밀 업적 (#196): 얻기 전에는 이름이 ???로 보인다
export interface Secret {
  id: string;
  name: string;
  hint: string;
  test: (a: readonly Attempt[], c: Counters) => boolean;
}

const hourOf = (t: number): number => new Date(t).getHours();

export const SECRETS: readonly Secret[] = [
  {
    id: "dawn",
    name: "🌅 새벽 학습자",
    hint: "아주 이른 시간에 문제를 풀어 보세요.",
    test: a => a.some(x => hourOf(x.at) >= 4 && hourOf(x.at) < 6),
  },
  { id: "owl", name: "🦉 올빼미", hint: "밤늦게 문제를 풀어 보세요.", test: a => a.some(x => hourOf(x.at) >= 22) },
  {
    id: "streak20",
    name: "🎯 백발백중",
    hint: "한 번에 맞히는 것을 이어 가 보세요.",
    test: a => {
      let run = 0;
      for (const x of [...a].sort((p, q) => p.at - q.at)) {
        run = x.perfect ? run + 1 : 0;
        if (run >= 20) {
          return true;
        }
      }
      return false;
    },
  },
  { id: "persist", name: "💪 끈기왕", hint: "문제를 아주 많이 풀어 보세요.", test: a => a.length >= 200 },
  {
    id: "week",
    name: "📅 개근상",
    hint: "매일 이어서 공부해 보세요.",
    test: a => {
      const days = a.map(x => dayKey(x.at));
      return days.some(d => attendanceStreak(days, d) >= 7);
    },
  },
  {
    id: "comeback",
    name: "🔁 오뚝이",
    hint: "틀린 유형을 다시 맞혀 보세요.",
    test: a => {
      const sorted = [...a].sort((p, q) => p.at - q.at);
      const missed = new Set<string>();
      for (const x of sorted) {
        if (!x.perfect) {
          missed.add(x.kind);
        } else if (missed.has(x.kind)) {
          return true;
        }
      }
      return false;
    },
  },
  { id: "explorer", name: "🗺️ 탐험가", hint: "도서관 연습을 여러 번 해 보세요.", test: (_a, c) => c.practiceDone >= 10 },
  {
    id: "bossmaster",
    name: "👑 보스 사냥꾼",
    hint: "보스를 모두 물리쳐 보세요.",
    test: (_a, c) => c.bossesCleared.length >= 8,
  },
];

export function evaluateSecrets(a: readonly Attempt[], c: Counters): { secret: Secret; have: boolean }[] {
  return SECRETS.map(secret => ({ secret, have: secret.test(a, c) }));
}
// #endregion

// #region 난이도 자동 보정 (#109): 최근 20문제 기록으로 문제 수준을 ±1 조절한다(끄고 켤 수 있다)
const ADAPT_KEY = "pkr_edu_adapt:";
export const isAdaptive = (u: string): boolean => readJson<boolean>(ADAPT_KEY + u, false) === true;
export const setAdaptive = (u: string, on: boolean): void => writeJson(ADAPT_KEY + u, on);

/** 잘하면 +1, 힘들어하면 -1, 기록이 모자라면 0 */
export function levelOffset(list: readonly Attempt[], window = 20): -1 | 0 | 1 {
  const recent = list.slice(-window);
  if (recent.length < window) {
    return 0;
  }
  const rate = recent.filter(a => a.perfect).length / recent.length;
  return rate >= 0.9 ? 1 : rate <= 0.4 ? -1 : 0;
}
// #endregion

// #region 진급 (#32): 한 학년 올리고 기록은 그대로 이어 간다. 반은 해마다 바뀌므로 비워서 다시 적게 한다.
export interface PromoteResult {
  kind: "promoted" | "graduated";
  profile: LearnerProfile;
}

export function promoteProfile(p: LearnerProfile): PromoteResult {
  if (p.grade >= 6) {
    return { kind: "graduated", profile: p };
  }
  return {
    kind: "promoted",
    profile: { ...p, grade: p.grade + 1, semester: 1, unit: 1, units: [], className: "", studentNo: 1 },
  };
}
// #endregion

// #region 공용 PC 모드 (#82): 켜 두면 창을 닫거나 떠날 때 이 기기의 내 학습 데이터를 지운다
const SHARED_KEY = "pkr_edu_sharedpc";
export const isSharedPc = (): boolean => readJson<boolean>(SHARED_KEY, false) === true;
export const setSharedPc = (on: boolean): void => writeJson(SHARED_KEY, on);

let installed = false;
/** 페이지를 떠날 때(pagehide) 켜져 있으면 지운다. 한 번만 설치된다. */
export function installSharedPc(
  getUser: () => string | undefined,
  target: Pick<Window, "addEventListener"> | undefined = globalThis.window,
  store: Pick<Storage, "key" | "removeItem" | "length"> | undefined = globalThis.localStorage,
): boolean {
  if (installed || !target || !store) {
    return false;
  }
  installed = true;
  target.addEventListener("pagehide", () => {
    const u = getUser();
    if (isSharedPc() && u) {
      eraseLocalData(store, u);
    }
  });
  return true;
}
export const resetSharedPcInstall = (): void => {
  installed = false;
};
// #endregion
