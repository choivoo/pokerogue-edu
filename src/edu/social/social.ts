/** 4단계 협동·소셜 규칙 (순수 계산). 서버·화면 연결은 아직이다. */

/** 안전 템플릿 채팅 (#19, #132, #140): 정해진 문구만 보낼 수 있다 */
export const SAFE_PHRASES = [
  "힘내!",
  "잘했어!",
  "고마워!",
  "같이 해 보자!",
  "조금만 더!",
  "괜찮아, 다시 하면 돼!",
  "나이스!",
  "잠깐 기다려 줘!",
] as const;
export type SafePhrase = (typeof SAFE_PHRASES)[number];

export function isSafePhrase(text: string): text is SafePhrase {
  return (SAFE_PHRASES as readonly string[]).includes(text);
}

/** 칭찬 스티커 (#25): 하루에 한 사람에게 최대 3개, 하루 전체 10개 */
export interface StickerLog {
  day: string;
  sent: Record<string, number>;
}

export function canSendSticker(log: StickerLog, today: string, to: string, self: string): boolean {
  if (to === self) {
    return false;
  }
  if (log.day !== today) {
    return true;
  }
  const total = Object.values(log.sent).reduce((a, b) => a + b, 0);
  return (log.sent[to] ?? 0) < 3 && total < 10;
}

export function addSticker(log: StickerLog, today: string, to: string): StickerLog {
  const base = log.day === today ? log : { day: today, sent: {} };
  return { day: today, sent: { ...base.sent, [to]: (base.sent[to] ?? 0) + 1 } };
}

/** 협동 랭킹 (#13): 팀의 도달 층이 높은 순, 같으면 먼저 도달한 팀 */
export interface TeamRecord {
  team: string;
  wave: number;
  at: number;
}

export function rankTeams(list: readonly TeamRecord[], limit = 20): TeamRecord[] {
  const best = new Map<string, TeamRecord>();
  for (const r of list) {
    const cur = best.get(r.team);
    if (!cur || r.wave > cur.wave || (r.wave === cur.wave && r.at < cur.at)) {
      best.set(r.team, r);
    }
  }
  return [...best.values()].sort((a, b) => b.wave - a.wave || a.at - b.at).slice(0, limit);
}

/** 주차 키 (#23, #22, #27): 월요일 시작, 예 2026-W49. 반 대항전·주간 챌린지의 묶음 단위 */
export function weekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const firstThu = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const week =
    1 + Math.round(((d.getTime() - firstThu.getTime()) / 86_400_000 - 3 + ((firstThu.getUTCDay() + 6) % 7)) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** 월간 시즌 키 (#27) */
export const seasonKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

/** 반 대항전 (#23, #26): 반별 점수 합산. 학생 수가 달라도 공평하게 1인당 평균으로도 낸다 */
export interface ClassScore {
  cls: string;
  points: number;
  students: number;
}

export function classContest(rows: readonly ClassScore[]): (ClassScore & { average: number })[] {
  return rows
    .map(r => ({ ...r, average: r.students > 0 ? Math.round(r.points / r.students) : 0 }))
    .sort((a, b) => b.average - a.average || b.points - a.points);
}

/** 반 공동 목표 진행률 (#26) 0~100 */
export function goalProgress(total: number, goal: number): number {
  return goal <= 0 ? 0 : Math.min(100, Math.floor((total / goal) * 100));
}

/** 친구 추가 코드 (#133): 헷갈리는 글자(0 O 1 I)를 뺀 6글자 */
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function makeFriendCode(rand: () => number = Math.random): string {
  return Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)]).join("");
}
export const isFriendCode = (s: string): boolean => /^[A-HJ-NP-Z2-9]{6}$/.test(s);

/** 신고·차단 (#96): 차단한 사람은 목록에서 걸러낸다 */
export function withoutBlocked<T extends { id: string }>(rows: readonly T[], blocked: ReadonlySet<string>): T[] {
  return rows.filter(r => !blocked.has(r.id));
}
