/** 단원 평가 / 시험 대비 (#155): 고른 단원에서 10문제를 연달아 풀고 점수와 약한 유형을 알려 준다. */
import { effectiveRule } from "#app/edu/care/a11y-store";
import { DIFFICULTY_RULES } from "#app/edu/difficulty";
import type { LearnerProfile } from "#app/edu/profile";
import type { Question } from "#app/edu/question";
import { pickQuestion } from "#app/edu/select";
import { readJson, writeJson } from "#app/edu/tools/store";
import { type MathGateOptions, type MathGateResult, showMathGate } from "#app/math/math-gate-ui";

export interface ExamRecord {
  at: number;
  subject: string;
  grade: number;
  semester: number;
  unit: number;
  correct: number;
  total: number;
}

const KEY = "pkr_edu_exams:";
export const EXAM_SIZE = 10;

export const loadExams = (u: string): ExamRecord[] => {
  const l = readJson<unknown>(KEY + u, []);
  return Array.isArray(l) ? (l as ExamRecord[]).filter(e => typeof e?.correct === "number") : [];
};

/** 점수(0~100)와 등급 */
export function gradeOf(
  correct: number,
  total: number,
): { score: number; grade: "A" | "B" | "C" | "D"; comment: string } {
  const score = total === 0 ? 0 : Math.round((correct / total) * 100);
  const grade = score >= 90 ? "A" : score >= 70 ? "B" : score >= 50 ? "C" : "D";
  const comment = {
    A: "아주 잘했어요!",
    B: "잘했어요. 조금만 더!",
    C: "틀린 문제를 복습해 봐요.",
    D: "차근차근 다시 연습해 봐요.",
  }[grade];
  return { score, grade, comment };
}

export interface ExamOutcome {
  correct: number;
  total: number;
  score: number;
  grade: "A" | "B" | "C" | "D";
  comment: string;
  /** 한 번에 못 맞힌 유형 */
  missedKinds: string[];
  /** 지난 평가보다 오른 점수(첫 평가면 null) */
  change: number | null;
}

export async function runUnitExam(opts: {
  username: string;
  profile: LearnerProfile;
  rng?: () => number;
  show?: (o: MathGateOptions) => Promise<MathGateResult>;
  now?: number;
  onMiss?: (q: Question) => void;
}): Promise<ExamOutcome> {
  const show = opts.show ?? showMathGate;
  const { profile } = opts;
  let last: string | undefined;
  let correct = 0;
  const missed = new Set<string>();
  const before = loadExams(opts.username)
    .filter(
      e =>
        e.unit === profile.unit
        && e.subject === profile.subject
        && e.grade === profile.grade
        && e.semester === profile.semester,
    )
    .at(-1);
  for (let i = 0; i < EXAM_SIZE; i++) {
    const q = pickQuestion({
      subject: profile.subject,
      grade: profile.grade,
      semester: profile.semester,
      difficulty: profile.difficulty,
      wave: 12,
      exclude: last,
      unit: profile.unit,
      ...(opts.rng ? { rng: opts.rng } : {}),
    });
    last = q.kind;
    const r = await show({
      wave: 11,
      lang: "ko",
      names: [],
      streak: 0,
      bonus: 0,
      rule: effectiveRule(DIFFICULTY_RULES[profile.difficulty]),
      question: () => q,
      ...(opts.onMiss ? { onMiss: opts.onMiss } : {}),
    });
    if (r.perfect) {
      correct++;
    } else {
      missed.add(q.kind);
    }
  }
  const g = gradeOf(correct, EXAM_SIZE);
  const rec: ExamRecord = {
    at: opts.now ?? Date.now(),
    subject: profile.subject,
    grade: profile.grade,
    semester: profile.semester,
    unit: profile.unit,
    correct,
    total: EXAM_SIZE,
  };
  writeJson(KEY + opts.username, [...loadExams(opts.username), rec].slice(-30));
  return {
    correct,
    total: EXAM_SIZE,
    ...g,
    missedKinds: [...missed],
    change: before ? g.score - gradeOf(before.correct, before.total).score : null,
  };
}
