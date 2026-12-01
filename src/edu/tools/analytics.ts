/** 학습 분석: 히트맵(#151), 시간대(#160), 반 평균 비교(#157), 학기말 총정리(#156) */
import { byKind, weakest } from "#app/edu/learn/analysis";
import type { Attempt } from "#app/edu/learn/history";
import type { RankRow } from "#app/edu/ranking";
import { dayKey } from "#app/edu/tools/store";

export interface HeatCell {
  day: string;
  count: number;
  /** 0~4 단계 */
  level: 0 | 1 | 2 | 3 | 4;
}

/** 최근 `weeks` 주(월요일 시작) × 7일. 오래된 주부터, 오늘 이후 칸은 만들지 않는다. */
export function heatmapData(list: readonly Attempt[], now: number, weeks = 12): HeatCell[][] {
  const counts = new Map<string, number>();
  for (const a of list) {
    const k = dayKey(a.at);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const dow = (today.getDay() + 6) % 7;
  const start = new Date(today);
  start.setDate(start.getDate() - dow - (weeks - 1) * 7);
  const max = Math.max(1, ...[...counts.values()]);
  const out: HeatCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: HeatCell[] = [];
    for (let d = 0; d < 7; d++) {
      const day = new Date(start);
      day.setDate(start.getDate() + w * 7 + d);
      if (day.getTime() > today.getTime()) {
        continue;
      }
      const key = dayKey(day.getTime());
      const count = counts.get(key) ?? 0;
      const level = count === 0 ? 0 : (Math.min(4, Math.max(1, Math.ceil((count / max) * 4))) as 1 | 2 | 3 | 4);
      col.push({ day: key, count, level });
    }
    out.push(col);
  }
  return out;
}

export interface HourStat {
  hour: number;
  tries: number;
  perfectRate: number;
}

export function hourStats(list: readonly Attempt[]): HourStat[] {
  const rows = Array.from({ length: 24 }, (_, hour) => ({ hour, tries: 0, perfect: 0 }));
  for (const a of list) {
    const r = rows[new Date(a.at).getHours()];
    r.tries++;
    r.perfect += a.perfect ? 1 : 0;
  }
  return rows.map(r => ({ hour: r.hour, tries: r.tries, perfectRate: r.tries ? r.perfect / r.tries : 0 }));
}

/** 가장 잘 맞히는 시간대(최소 `minTries` 번 푼 시간 중 정답률이 가장 높은 것) */
export function bestHour(stats: readonly HourStat[], minTries = 5): HourStat | null {
  const ok = stats.filter(s => s.tries >= minTries);
  return ok.length > 0
    ? ok.reduce((a, b) =>
        b.perfectRate > a.perfectRate || (b.perfectRate === a.perfectRate && b.tries > a.tries) ? b : a,
      )
    : null;
}

export const hourLabel = (h: number): string =>
  h < 12 ? `오전 ${h === 0 ? 12 : h}시` : `오후 ${h === 12 ? 12 : h - 12}시`;

export interface ClassCompare {
  /** 같은 반 학생 수(나 포함) */
  students: number;
  average: number;
  mine: number;
  /** 평균 대비 % (평균이 0이면 null) */
  diffPercent: number | null;
  /** 내 점수보다 높은 학생 수 + 1 */
  rank: number;
}

/** 이름 없이 평균과 내 위치만 알려 준다 (#157) */
export function compareToClass(rows: readonly RankRow[], myUid: string): ClassCompare | null {
  if (rows.length === 0) {
    return null;
  }
  const mine = rows.find(r => r.uid === myUid)?.points ?? 0;
  const average = Math.round(rows.reduce((n, r) => n + r.points, 0) / rows.length);
  return {
    students: rows.length,
    average,
    mine,
    diffPercent: average === 0 ? null : Math.round(((mine - average) / average) * 100),
    rank: rows.filter(r => r.points > mine).length + 1,
  };
}

export function compareText(c: ClassCompare | null): string {
  if (!c) {
    return "우리 반 기록을 아직 불러올 수 없어요.";
  }
  const where =
    c.diffPercent === null
      ? "아직 비교할 점수가 없어요."
      : c.diffPercent >= 0
        ? `우리 반 평균보다 ${c.diffPercent}% 높아요!`
        : `우리 반 평균보다 ${-c.diffPercent}% 낮아요. 조금만 더 힘내요!`;
  return `우리 반 ${c.students}명 평균 ${c.average.toLocaleString()}점, 내 점수 ${c.mine.toLocaleString()}점. ${where}`;
}

export interface TermReport {
  solved: number;
  perfectRate: number;
  activeDays: number;
  longestStreakDays: number;
  best: string[];
  weak: string[];
  firstAt: number | null;
}

/** 학기말 총정리 (#156): 최근 `days` 일(기본 120일)의 기록을 한눈에 */
export function termReport(list: readonly Attempt[], now: number, days = 120): TermReport {
  const from = now - days * 86_400_000;
  const rows = list.filter(a => a.at >= from);
  const dates = [...new Set(rows.map(a => dayKey(a.at)))].sort();
  let longest = 0;
  let run = 0;
  let prev: number | null = null;
  for (const d of dates) {
    const t = new Date(`${d}T00:00:00Z`).getTime();
    run = prev !== null && t - prev === 86_400_000 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = t;
  }
  const kinds = byKind(rows).filter(k => k.tries >= 3);
  return {
    solved: rows.length,
    perfectRate: rows.length > 0 ? rows.filter(a => a.perfect).length / rows.length : 0,
    activeDays: dates.length,
    longestStreakDays: longest,
    best: [...kinds]
      .sort((a, b) => b.perfectRate - a.perfectRate)
      .filter(k => k.perfectRate >= 0.7)
      .slice(0, 3)
      .map(k => k.kind),
    weak: weakest(rows, 3).map(k => k.kind),
    firstAt: rows.length > 0 ? Math.min(...rows.map(a => a.at)) : null,
  };
}
