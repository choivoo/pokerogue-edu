/** 3단계 게임성·보상 규칙 모음 (순수 계산). 화면·게임 진행 연결은 아직이다. */

/** 연속 정답 콤보 배율 (#53): 3연속부터 +0.1씩, 최대 ×2.0 */
export function comboMultiplier(streak: number): number {
  if (streak < 3) {
    return 1;
  }
  return Math.min(2, Math.round((1 + (streak - 2) * 0.1) * 10) / 10);
}

/** 연속 학습일 보너스 (#147, #49): 하루 +10, 7일마다 +50 추가, 최대 300 */
export function streakDayBonus(days: number): number {
  if (days <= 0) {
    return 0;
  }
  return Math.min(300, days * 10 + Math.floor(days / 7) * 50);
}

/** 날짜 문자열(YYYY-MM-DD) 기준 연속 출석 계산. dates 는 접속한 날들(순서·중복 무관) */
export function attendanceStreak(dates: readonly string[], today: string): number {
  const set = new Set(dates);
  let n = 0;
  const d = new Date(`${today}T00:00:00Z`);
  while (set.has(d.toISOString().slice(0, 10))) {
    n++;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return n;
}

/** 일일 도전 씨앗 (#35): 같은 날은 누구나 같은 씨앗 */
export function dailySeed(dateStr: string): number {
  let h = 2166136261;
  for (const c of `pkr-daily:${dateStr}`) {
    h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  }
  return h;
}

/** 무한 모드 (#36): 200층 이후 적 레벨 보정 — 20층마다 한 단계씩 강해진다 */
export function infiniteLevelBonus(wave: number): number {
  return wave <= 200 ? 0 : Math.floor((wave - 200) / 20) + 1;
}

/** 학습 포인트 (#50): 문제를 풀 때 쌓고, 상점에서 쓴다 */
export interface Wallet {
  points: number;
}

export function earnPoints(w: Wallet, perfect: boolean, level: number): Wallet {
  return { points: w.points + (perfect ? 2 : 1) * Math.max(1, level) };
}

export function spend(w: Wallet, cost: number): { ok: boolean; wallet: Wallet } {
  return w.points >= cost && cost >= 0 ? { ok: true, wallet: { points: w.points - cost } } : { ok: false, wallet: w };
}

/** 칭호 (#48): 유형별 한 번에 맞힌 횟수로 얻는다 */
export const TITLE_STEPS = [10, 50, 200] as const;
export function titleFor(kindName: string, perfectCount: number): string | null {
  const step = TITLE_STEPS.filter(s => perfectCount >= s).length;
  return step === 0 ? null : `${kindName} ${["초보", "달인", "마스터"][step - 1]}`;
}

/** 확정 보상 (#144): 확률 뽑기 없이 N번째마다 정해진 보상이 나온다 */
export function guaranteedReward(count: number, every: number): boolean {
  return every > 0 && count > 0 && count % every === 0;
}

/** 보상 미리보기 (#45): 가중치 목록을 확률(%)로 */
export function previewOdds(weights: Record<string, number>): Record<string, number> {
  const total = Object.values(weights).reduce((a, b) => a + Math.max(0, b), 0);
  return Object.fromEntries(
    Object.entries(weights).map(([k, v]) => [k, total ? Math.round((Math.max(0, v) / total) * 1000) / 10 : 0]),
  );
}
