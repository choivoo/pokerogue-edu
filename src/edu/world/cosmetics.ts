/**
 * 꾸미기 (#47): 트레이너 그림을 바꾸는 대신, 학습 포인트로 안내 창의 **테마 색**과 **아바타 이모지**를 사서 꾸민다.
 * 모두 이 기기에서만 쓰이고 랭킹과는 무관하다.
 */
import { buy } from "#app/edu/game/wallet";
import { loadCounters, updateCounters } from "#app/edu/world/counters";

export interface Theme {
  id: string;
  name: string;
  cost: number;
  accent: string;
  border: string;
}
export interface Avatar {
  id: string;
  name: string;
  cost: number;
}

export const THEMES: readonly Theme[] = [
  { id: "basic", name: "기본", cost: 0, accent: "#f8d030", border: "#707890" },
  { id: "sea", name: "바다", cost: 40, accent: "#78d8f8", border: "#3878a0" },
  { id: "forest", name: "숲", cost: 40, accent: "#a8f878", border: "#40a060" },
  { id: "sunset", name: "노을", cost: 60, accent: "#f8a878", border: "#a05040" },
  { id: "night", name: "밤하늘", cost: 60, accent: "#c8a8f8", border: "#6048a0" },
];

export const AVATARS: readonly Avatar[] = [
  { id: "🙂", name: "웃는 얼굴", cost: 0 },
  { id: "🦊", name: "여우", cost: 15 },
  { id: "🐱", name: "고양이", cost: 15 },
  { id: "🐶", name: "강아지", cost: 15 },
  { id: "🐼", name: "판다", cost: 25 },
  { id: "🦄", name: "유니콘", cost: 40 },
  { id: "🐲", name: "용", cost: 60 },
];

export type BuyResult = "ok" | "owned" | "poor" | "unknown";

export function buyTheme(username: string, id: string): BuyResult {
  const t = THEMES.find(x => x.id === id);
  if (!t) {
    return "unknown";
  }
  if (loadCounters(username).themesOwned.includes(id)) {
    return "owned";
  }
  if (!buy(username, t.cost)) {
    return "poor";
  }
  updateCounters(username, c => ({ ...c, themesOwned: [...c.themesOwned, id] }));
  return "ok";
}

export function buyAvatar(username: string, id: string): BuyResult {
  const a = AVATARS.find(x => x.id === id);
  if (!a) {
    return "unknown";
  }
  if (loadCounters(username).avatarsOwned.includes(id)) {
    return "owned";
  }
  if (!buy(username, a.cost)) {
    return "poor";
  }
  updateCounters(username, c => ({ ...c, avatarsOwned: [...c.avatarsOwned, id] }));
  return "ok";
}

/** 가진 것만 쓸 수 있다. 성공하면 true */
export function equipTheme(username: string, id: string): boolean {
  if (!loadCounters(username).themesOwned.includes(id)) {
    return false;
  }
  updateCounters(username, c => ({ ...c, theme: id }));
  applyTheme(id);
  return true;
}

export function equipAvatar(username: string, id: string): boolean {
  if (!loadCounters(username).avatarsOwned.includes(id)) {
    return false;
  }
  updateCounters(username, c => ({ ...c, avatar: id }));
  return true;
}

/** 안내 창들의 색을 바꾼다 (`edu-theme-*` 클래스와 CSS 변수) */
export function applyTheme(id: string, root: HTMLElement = document.documentElement): void {
  const t = THEMES.find(x => x.id === id) ?? THEMES[0];
  root.style.setProperty("--edu-accent", t.accent);
  root.style.setProperty("--edu-border", t.border);
  for (const x of THEMES) {
    root.classList.toggle(`edu-theme-${x.id}`, x.id === t.id);
  }
}
