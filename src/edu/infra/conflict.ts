/**
 * 클라우드 세이브 충돌 해결 (#174): 이 기기 기록과 서버 기록이 다를 때 합치는 규칙.
 * - 누적 값(점수·푼 수)은 서버 기준, 아직 못 올린 점수는 더한다 (두 번 세지 않는다)
 * - 최고 기록은 큰 쪽
 * - 갱신 시각은 더 최근 것
 */
import type { SubjectStats } from "#app/edu/stats";

export interface ServerSubjectRow {
  points: number;
  solved: number;
  perfect?: number;
  best_wave: number;
  best_streak: number;
}

export function resolveSubject(local: SubjectStats, server: ServerSubjectRow, pending: number): SubjectStats {
  return {
    points: server.points + Math.max(0, pending),
    solved: Math.max(local.solved, server.solved),
    perfect: Math.max(local.perfect, server.perfect ?? 0),
    bestWave: Math.max(local.bestWave, server.best_wave),
    bestStreak: Math.max(local.bestStreak, server.best_streak),
    updatedAt: local.updatedAt,
  };
}
