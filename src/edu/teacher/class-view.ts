/**
 * 교사용 반 현황 (#55): 같은 학교·학년·반의 랭킹 기록(과목별)을 학생 한 줄로 묶어 보여 주고 CSV 로 내보낸다.
 * 랭킹에 이미 공개된 값만 쓰며(랭킹에 동의한 학생만 나온다), 새로운 개인정보를 모으지 않는다.
 */
import { toCsv } from "#app/edu/care/care";
import type { RankRow } from "#app/edu/ranking";

export interface StudentLine {
  studentNo: number;
  nickname: string;
  points: number;
  solved: number;
  perfect: number;
  perfectRate: number;
  bestWave: number;
  bySubject: Record<string, number>;
}

export interface ClassSummary {
  students: StudentLine[];
  totalPoints: number;
  totalSolved: number;
  /** 풀이 기록이 있는 학생 수 */
  active: number;
}

export function summarizeClass(rows: readonly RankRow[]): ClassSummary {
  const map = new Map<string, StudentLine>();
  for (const r of rows) {
    const cur = map.get(r.uid) ?? {
      studentNo: r.student_no,
      nickname: r.nickname,
      points: 0,
      solved: 0,
      perfect: 0,
      perfectRate: 0,
      bestWave: 0,
      bySubject: {},
    };
    cur.points += r.points;
    cur.solved += r.solved;
    cur.perfect += r.perfect ?? 0;
    cur.bestWave = Math.max(cur.bestWave, r.best_wave);
    cur.bySubject[r.subject] = (cur.bySubject[r.subject] ?? 0) + r.points;
    map.set(r.uid, cur);
  }
  const students = [...map.values()]
    .map(s => ({ ...s, perfectRate: s.solved ? s.perfect / s.solved : 0 }))
    .sort((a, b) => a.studentNo - b.studentNo);
  return {
    students,
    totalPoints: students.reduce((n, s) => n + s.points, 0),
    totalSolved: students.reduce((n, s) => n + s.solved, 0),
    active: students.filter(s => s.solved > 0).length,
  };
}

export function classCsv(sum: ClassSummary): string {
  return toCsv(
    ["번호", "별명", "점수", "푼 문제", "한 번에 맞힌 비율(%)", "최고 층", "국어", "영어", "수학"],
    sum.students.map(s => [
      s.studentNo,
      s.nickname,
      s.points,
      s.solved,
      Math.round(s.perfectRate * 100),
      s.bestWave,
      s.bySubject.kor ?? 0,
      s.bySubject.eng ?? 0,
      s.bySubject.math ?? 0,
    ]),
  );
}
