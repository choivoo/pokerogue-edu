/** 학습 포인트 상점 (#141, #50): 지금은 물건 2종. 모두 이 기기에서만 쓰인다. */
import { buy, loadWallet } from "#app/edu/game/wallet";

export interface ShopItem {
  id: "retry" | "skipReview";
  name: string;
  cost: number;
  desc: string;
}

export const SHOP: readonly ShopItem[] = [
  { id: "retry", name: "다시 도전권", cost: 30, desc: "오늘의 도전을 한 번 더 해요." },
  { id: "skipReview", name: "복습 쉬는 날", cost: 20, desc: "오늘 하루는 복습 문제를 내지 않아요." },
];

const SKIP_KEY = "pkr_edu_skipreview:";

const dayKey = (now: number): string => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function isReviewSkipped(username: string, now = Date.now()): boolean {
  try {
    return localStorage.getItem(SKIP_KEY + username) === dayKey(now);
  } catch {
    return false;
  }
}

/** 복습 쉬는 날을 산다. 이미 오늘 샀으면 포인트를 쓰지 않는다. */
export function buySkipReview(username: string, now = Date.now()): "ok" | "already" | "poor" {
  if (isReviewSkipped(username, now)) {
    return "already";
  }
  const cost = SHOP.find(i => i.id === "skipReview")!.cost;
  if (loadWallet(username).points < cost || !buy(username, cost)) {
    return "poor";
  }
  try {
    localStorage.setItem(SKIP_KEY + username, dayKey(now));
  } catch {
    // 저장 못 하면 이번 접속 동안만
  }
  return "ok";
}
