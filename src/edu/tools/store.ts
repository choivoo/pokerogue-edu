/** 학습 도구들이 쓰는 작은 저장소 도우미 (이 기기의 localStorage, 실패해도 게임은 계속된다) */
export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 저장 공간이 없으면 이번 접속 동안만 쓴다
  }
}

/** 'YYYY-MM-DD' (이 기기의 날짜) */
export function dayKey(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const monthKey = (t: number): string => dayKey(t).slice(0, 7);
