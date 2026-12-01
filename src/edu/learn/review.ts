/** 오답 복습 (#1, #3): 틀린 유형을 1·3·7일 뒤에 다시 내기 위한 계산. */
import type { Attempt } from "#app/edu/learn/history";

const DAY = 86_400_000;
export const REVIEW_DAYS = [1, 3, 7] as const;

export interface ReviewItem {
  subject: string;
  kind: string;
  /** 지금까지 복습 단계를 몇 번 통과했는지 (0~3) */
  stage: number;
  dueAt: number;
}

/**
 * 기록을 시간 순서로 훑으며 유형별 복습 일정을 만든다.
 * - 틀리면(한 번에 못 맞히면) 단계가 0으로 돌아가고 1일 뒤가 복습일
 * - 복습일 이후에 한 번에 맞히면 다음 단계(3일, 7일)로, 7일까지 통과하면 졸업
 */
export function buildReviewQueue(list: readonly Attempt[]): ReviewItem[] {
  const state = new Map<string, ReviewItem>();
  for (const a of [...list].sort((x, y) => x.at - y.at)) {
    const key = `${a.subject}|${a.kind}`;
    const cur = state.get(key);
    if (!a.perfect) {
      state.set(key, { subject: a.subject, kind: a.kind, stage: 0, dueAt: a.at + REVIEW_DAYS[0] * DAY });
    } else if (cur && a.at >= cur.dueAt) {
      const stage = cur.stage + 1;
      if (stage >= REVIEW_DAYS.length) {
        state.delete(key);
      } else {
        state.set(key, { ...cur, stage, dueAt: a.at + REVIEW_DAYS[stage] * DAY });
      }
    }
  }
  return [...state.values()];
}

export function dueNow(queue: readonly ReviewItem[], now = Date.now()): ReviewItem[] {
  return queue.filter(q => q.dueAt <= now).sort((a, b) => a.dueAt - b.dueAt);
}
