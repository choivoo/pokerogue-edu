/** 약점 분석 (#2, #158): 유형별 정답률·평균 시간으로 약한 유형을 찾는다. */
import type { Attempt } from "#app/edu/learn/history";

export interface KindStat {
  subject: string;
  kind: string;
  tries: number;
  perfectRate: number;
  avgMisses: number;
  avgMs: number;
}

export function byKind(list: readonly Attempt[]): KindStat[] {
  const map = new Map<string, Attempt[]>();
  for (const a of list) {
    const k = `${a.subject}|${a.kind}`;
    map.set(k, [...(map.get(k) ?? []), a]);
  }
  return [...map.values()].map(rows => {
    const timed = rows.filter(r => r.ms > 0);
    return {
      subject: rows[0].subject,
      kind: rows[0].kind,
      tries: rows.length,
      perfectRate: rows.filter(r => r.perfect).length / rows.length,
      avgMisses: rows.reduce((s, r) => s + r.misses, 0) / rows.length,
      avgMs: timed.length > 0 ? timed.reduce((s, r) => s + r.ms, 0) / timed.length : 0,
    };
  });
}

/** 최소 `minTries` 번 푼 유형 중 한 번에 맞힌 비율이 낮은 순서 */
export function weakest(list: readonly Attempt[], limit = 3, minTries = 3): KindStat[] {
  return byKind(list)
    .filter(s => s.tries >= minTries && s.perfectRate < 0.7)
    .sort((a, b) => a.perfectRate - b.perfectRate || b.avgMisses - a.avgMisses)
    .slice(0, limit);
}

/** 속도와 정확도를 따로 (#158) */
export function speedAndAccuracy(list: readonly Attempt[]): { accuracy: number; avgMs: number } {
  if (list.length === 0) {
    return { accuracy: 0, avgMs: 0 };
  }
  const timed = list.filter(a => a.ms > 0);
  return {
    accuracy: list.filter(a => a.perfect).length / list.length,
    avgMs: timed.length > 0 ? timed.reduce((s, a) => s + a.ms, 0) / timed.length : 0,
  };
}
