/** 모음 기록 (박물관·꾸미기용): 오늘의 도전 횟수, 격파한 보스, 꾸미기 보유 목록. 이 기기에만 저장된다. */
export interface Counters {
  dailyDone: number;
  /** 도서관 연습 세트를 끝낸 횟수 */
  practiceDone: number;
  /** 격파한 지역 번호(1~) */
  bossesCleared: number[];
  themesOwned: string[];
  avatarsOwned: string[];
  theme: string;
  avatar: string;
}

export const DEFAULT_COUNTERS: Counters = {
  dailyDone: 0,
  practiceDone: 0,
  bossesCleared: [],
  themesOwned: ["basic"],
  avatarsOwned: ["🙂"],
  theme: "basic",
  avatar: "🙂",
};

const KEY = "pkr_edu_counters:";

const uniq = <T>(a: unknown, ok: (v: unknown) => v is T): T[] => [...new Set(Array.isArray(a) ? a.filter(ok) : [])];
const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 16;
const isZone = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 99;

export function loadCounters(username: string): Counters {
  try {
    const r = JSON.parse(localStorage.getItem(KEY + username) ?? "{}");
    const themesOwned = [...new Set(["basic", ...uniq(r.themesOwned, isStr)])];
    const avatarsOwned = [...new Set(["🙂", ...uniq(r.avatarsOwned, isStr)])];
    return {
      dailyDone: Number.isInteger(r.dailyDone) && r.dailyDone > 0 ? r.dailyDone : 0,
      practiceDone: Number.isInteger(r.practiceDone) && r.practiceDone > 0 ? r.practiceDone : 0,
      bossesCleared: uniq(r.bossesCleared, isZone).sort((a, b) => a - b),
      themesOwned,
      avatarsOwned,
      theme: themesOwned.includes(r.theme) ? r.theme : "basic",
      avatar: avatarsOwned.includes(r.avatar) ? r.avatar : "🙂",
    };
  } catch {
    return { ...DEFAULT_COUNTERS };
  }
}

export function updateCounters(username: string, f: (c: Counters) => Counters): Counters {
  const next = f(loadCounters(username));
  try {
    localStorage.setItem(KEY + username, JSON.stringify(next));
  } catch {
    // 저장 못 하면 이번 접속 동안만
  }
  return next;
}
