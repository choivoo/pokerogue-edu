/** 보상 도구: 연속 학습 보너스(#147), 저금통(#143), 위시리스트(#145), 시즌 패스(#195), 기념일(#198) */
import { attendanceStreak, streakDayBonus } from "#app/edu/game/rules";
import { SHOP } from "#app/edu/game/shop";
import { buy, loadWallet } from "#app/edu/game/wallet";
import type { Attempt } from "#app/edu/learn/history";
import { dayKey, monthKey, readJson, writeJson } from "#app/edu/tools/store";
import { AVATARS, THEMES } from "#app/edu/world/cosmetics";
import { loadCounters } from "#app/edu/world/counters";

const setWallet = (u: string, points: number): void =>
  writeJson(`pkr_edu_wallet:${u}`, { points: Math.max(0, Math.floor(points)) });

// #region 연속 학습 보너스 (#147): 하루에 한 번, 연속 학습일에 따라 학습 포인트를 준다
const DAYS_KEY = "pkr_edu_days:";
const BONUS_KEY = "pkr_edu_daybonus:";

/** 오늘 처음 푼 순간에 부른다. 오늘 이미 받았으면 0. 받은 포인트를 돌려준다. */
export function claimStreakBonus(u: string, now = Date.now()): { points: number; days: number } {
  const today = dayKey(now);
  const days = [...new Set([...readJson<string[]>(DAYS_KEY + u, []), today])].sort().slice(-400);
  writeJson(DAYS_KEY + u, days);
  const streak = attendanceStreak(days, today);
  if (readJson<string>(BONUS_KEY + u, "") === today) {
    return { points: 0, days: streak };
  }
  writeJson(BONUS_KEY + u, today);
  const points = streakDayBonus(streak);
  setWallet(u, loadWallet(u).points + points);
  return { points, days: streak };
}
// #endregion

// #region 저금통 (#143): 포인트를 맡기면 일주일마다 10%(최대 4주, 40%)가 붙는다
const PIGGY_KEY = "pkr_edu_piggy:";
export interface Piggy {
  balance: number;
  /** 맡기기 시작한 시각(잔액이 0에서 처음 맡긴 때) */
  since: number;
}
export const PIGGY_WEEK_RATE = 0.1;
export const PIGGY_MAX_WEEKS = 4;

export const loadPiggy = (u: string): Piggy => {
  const p = readJson<Partial<Piggy>>(PIGGY_KEY + u, {});
  return {
    balance: Number.isInteger(p.balance) && (p.balance ?? 0) > 0 ? (p.balance as number) : 0,
    since: Number(p.since) || 0,
  };
};

export function piggyInterest(p: Piggy, now: number): number {
  if (p.balance <= 0) {
    return 0;
  }
  const weeks = Math.min(PIGGY_MAX_WEEKS, Math.floor((now - p.since) / (7 * 86_400_000)));
  return Math.floor(p.balance * PIGGY_WEEK_RATE * Math.max(0, weeks));
}

export function deposit(u: string, amount: number, now = Date.now()): "ok" | "poor" | "invalid" {
  if (!Number.isInteger(amount) || amount <= 0) {
    return "invalid";
  }
  if (!buy(u, amount)) {
    return "poor";
  }
  const p = loadPiggy(u);
  writeJson(PIGGY_KEY + u, { balance: p.balance + amount, since: p.balance > 0 ? p.since : now });
  return "ok";
}

/** 전부 찾는다. 원금 + 이자를 지갑에 넣고 받은 포인트를 돌려준다. */
export function withdraw(u: string, now = Date.now()): { principal: number; interest: number } {
  const p = loadPiggy(u);
  const interest = piggyInterest(p, now);
  if (p.balance > 0) {
    setWallet(u, loadWallet(u).points + p.balance + interest);
    writeJson(PIGGY_KEY + u, { balance: 0, since: 0 });
  }
  return { principal: p.balance, interest };
}
// #endregion

// #region 위시리스트 (#145): 갖고 싶은 것 하나를 골라 두고 진행 막대를 본다
const WISH_KEY = "pkr_edu_wish:";
export interface WishItem {
  id: string;
  name: string;
  cost: number;
}

/** 아직 갖지 않은, 살 수 있는 물건 */
export function wishCandidates(u: string): WishItem[] {
  const c = loadCounters(u);
  return [
    ...THEMES.filter(t => t.cost > 0 && !c.themesOwned.includes(t.id)).map(t => ({
      id: `theme:${t.id}`,
      name: `테마 ${t.name}`,
      cost: t.cost,
    })),
    ...AVATARS.filter(a => a.cost > 0 && !c.avatarsOwned.includes(a.id)).map(a => ({
      id: `avatar:${a.id}`,
      name: `아바타 ${a.id} ${a.name}`,
      cost: a.cost,
    })),
    ...SHOP.map(s => ({ id: `shop:${s.id}`, name: s.name, cost: s.cost })),
  ];
}

export function setWish(u: string, id: string | null): boolean {
  if (id === null) {
    writeJson(WISH_KEY + u, "");
    return true;
  }
  if (!wishCandidates(u).some(w => w.id === id)) {
    return false;
  }
  writeJson(WISH_KEY + u, id);
  return true;
}

export function wishProgress(u: string): { item: WishItem; have: number; need: number; percent: number } | null {
  const id = readJson<string>(WISH_KEY + u, "");
  const item = wishCandidates(u).find(w => w.id === id);
  if (!item) {
    return null;
  }
  const have = loadWallet(u).points;
  return {
    item,
    have,
    need: Math.max(0, item.cost - have),
    percent: Math.min(100, Math.floor((have / item.cost) * 100)),
  };
}
// #endregion

// #region 시즌 패스 (#195): 달마다 새로 시작하는 무료 보상 길. 그 달에 푼 문제 25개마다 1단계(최대 10단계)
const SEASON_KEY = "pkr_edu_season:";
export const SEASON_STEP = 25;
export const SEASON_MAX = 10;

export interface SeasonState {
  month: string;
  xp: number;
  level: number;
  claimed: number[];
  /** 지난 시즌에서 끝까지 채운 달들(박물관 배지) */
  badges: string[];
}

export const seasonReward = (level: number): number => 10 * level;

export function seasonState(u: string, attempts: readonly Attempt[], now = Date.now()): SeasonState {
  const month = monthKey(now);
  const saved = readJson<{ month?: string; claimed?: number[]; badges?: string[] }>(SEASON_KEY + u, {});
  const xp = attempts.filter(a => monthKey(a.at) === month).length;
  const claimed = saved.month === month ? (saved.claimed ?? []) : [];
  let badges = saved.badges ?? [];
  // 달이 바뀌었으면, 지난 달에 10단계를 모두 받았는지로 배지를 남긴다
  if (
    saved.month
    && saved.month !== month
    && (saved.claimed ?? []).length >= SEASON_MAX
    && !badges.includes(saved.month)
  ) {
    badges = [...badges, saved.month];
    writeJson(SEASON_KEY + u, { month, claimed: [], badges });
  } else if (saved.month !== month) {
    writeJson(SEASON_KEY + u, { month, claimed: [], badges });
  }
  return {
    month,
    xp,
    level: Math.min(SEASON_MAX, Math.floor(xp / SEASON_STEP)),
    claimed: claimed.filter(n => Number.isInteger(n)),
    badges,
  };
}

/** 도달한 단계 중 아직 안 받은 것을 모두 받는다. 받은 포인트를 돌려준다. */
export function claimSeason(
  u: string,
  attempts: readonly Attempt[],
  now = Date.now(),
): { levels: number[]; points: number } {
  const s = seasonState(u, attempts, now);
  const fresh = Array.from({ length: s.level }, (_, i) => i + 1).filter(l => !s.claimed.includes(l));
  const points = fresh.reduce((n, l) => n + seasonReward(l), 0);
  if (fresh.length > 0) {
    setWallet(u, loadWallet(u).points + points);
    writeJson(SEASON_KEY + u, {
      month: s.month,
      claimed: [...s.claimed, ...fresh].sort((a, b) => a - b),
      badges: s.badges,
    });
  }
  return { levels: fresh, points };
}
// #endregion

// #region 기념일 (#198): 내가 정한 날짜(월/일)만 이 기기에 저장하고, 그날 한 번 축하와 선물을 준다
const ANNIV_KEY = "pkr_edu_anniv:";
export const ANNIV_GIFT = 30;
interface Anniv {
  month: number;
  day: number;
  lastYear: number;
}

/** 실제로 있는 날짜인지 (2월 29일은 허용) */
export function validMonthDay(month: number, day: number): boolean {
  if (!Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1) {
    return false;
  }
  return day <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

export function setAnniversary(u: string, month: number, day: number): boolean {
  if (!validMonthDay(month, day)) {
    return false;
  }
  writeJson(ANNIV_KEY + u, { month, day, lastYear: 0 } satisfies Anniv);
  return true;
}

export const clearAnniversary = (u: string): void => writeJson(ANNIV_KEY + u, null);
export const getAnniversary = (u: string): { month: number; day: number } | null => {
  const a = readJson<Anniv | null>(ANNIV_KEY + u, null);
  return a && validMonthDay(a.month, a.day) ? { month: a.month, day: a.day } : null;
};

/** 오늘이 기념일이고 올해 아직 안 받았으면 선물을 주고 true. 2월 29일은 평년에 2월 28일에 축하한다. */
export function celebrate(u: string, now = Date.now()): boolean {
  const a = readJson<Anniv | null>(ANNIV_KEY + u, null);
  if (!a || !validMonthDay(a.month, a.day)) {
    return false;
  }
  const d = new Date(now);
  const leap = new Date(d.getFullYear(), 1, 29).getMonth() === 1;
  const day = a.month === 2 && a.day === 29 && !leap ? 28 : a.day;
  if (d.getMonth() + 1 !== a.month || d.getDate() !== day || a.lastYear === d.getFullYear()) {
    return false;
  }
  writeJson(ANNIV_KEY + u, { ...a, lastYear: d.getFullYear() });
  setWallet(u, loadWallet(u).points + ANNIV_GIFT);
  return true;
}
// #endregion
