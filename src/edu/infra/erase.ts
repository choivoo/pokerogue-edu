/**
 * 개인정보 삭제 (#60): 이 기기에 저장된 내 학습 설정·기록·백업 기록을 지운다.
 * (서버에 올라간 계정 삭제는 서버 함수가 필요해서 아직 포함하지 않았다.)
 */
export const ERASE_PREFIXES = [
  "pkr_edu_profile:",
  "pkr_edu_stats:",
  "pkr_edu_queue:",
  "pkr_edu_attempts:",
  "pkr_edu_wallet:",
  "pkr_edu_counters:",
  "pkr_edu_daily:",
  "pkr_edu_gugu:",
  "pkr_edu_memory:",
  "pkr_edu_skipreview:",
  "pkr_edu_wrong:",
  "pkr_edu_exams:",
  "pkr_edu_piggy:",
  "pkr_edu_wish:",
  "pkr_edu_season:",
  "pkr_edu_adapt:",
  "pkr_edu_anniv:",
  "pkr_edu_days:",
  "pkr_edu_daybonus:",
] as const;

/** 지운 항목 수를 돌려준다. 이름이 주어지면 그 계정 것만 지운다. */
export function eraseLocalData(store: Pick<Storage, "key" | "removeItem" | "length">, username?: string): number {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k && ERASE_PREFIXES.some(p => k.startsWith(p) && (username === undefined || k === p + username))) {
      keys.push(k);
    }
  }
  for (const k of keys) {
    store.removeItem(k);
  }
  return keys.length;
}
