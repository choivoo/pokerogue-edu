/** 학습 포인트 지갑 (#50): 문제를 풀 때 쌓고, 상점에서 쓴다. 이 기기에만 저장되며 랭킹 점수와는 별개다. */
import { comboMultiplier, earnPoints, spend, type Wallet } from "#app/edu/game/rules";

const KEY = "pkr_edu_wallet:";

export function loadWallet(username: string): Wallet {
  try {
    const n = Number(JSON.parse(localStorage.getItem(KEY + username) ?? "{}").points);
    return { points: Number.isFinite(n) && n > 0 ? Math.floor(n) : 0 };
  } catch {
    return { points: 0 };
  }
}

function save(username: string, w: Wallet): void {
  try {
    localStorage.setItem(KEY + username, JSON.stringify(w));
  } catch {
    // 저장 못 하면 이번 접속 동안만
  }
}

/** 풀이 하나의 보상. 연속 정답 콤보가 붙는다. */
export function rewardSolve(username: string, perfect: boolean, level: number, streak: number): Wallet {
  const base = earnPoints({ points: 0 }, perfect, level).points;
  const gained = Math.round(base * comboMultiplier(streak));
  const next = { points: loadWallet(username).points + gained };
  save(username, next);
  return next;
}

export function buy(username: string, cost: number): boolean {
  const r = spend(loadWallet(username), cost);
  if (r.ok) {
    save(username, r.wallet);
  }
  return r.ok;
}

export const RETRY_COST = 30;
