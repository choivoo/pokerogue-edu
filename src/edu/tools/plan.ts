/** 맞춤 학습 플랜 (#154): 약한 유형 · 오늘 복습 · 주간 목표를 보고 이번 주에 할 일을 정해 준다. */
import { weakest } from "#app/edu/learn/analysis";
import type { Attempt } from "#app/edu/learn/history";
import { buildReviewQueue, dueNow } from "#app/edu/learn/review";
import { weekProgress } from "#app/edu/learn/tuning";

export interface PlanItem {
  text: string;
  /** 지금 하면 좋은 일인지 */
  now: boolean;
}

export function buildPlan(attempts: readonly Attempt[], perWeek: number, now: number): PlanItem[] {
  const out: PlanItem[] = [];
  const week = weekProgress(attempts, { perWeek }, now);
  if (week.reached) {
    out.push({ text: `이번 주 목표 ${perWeek}문제를 이미 채웠어요! 하고 싶은 만큼 더 해 봐요.`, now: false });
  } else {
    const left = perWeek - week.done;
    const dow = (new Date(now).getDay() + 6) % 7; // 월 0 … 일 6
    const daysLeft = Math.max(1, 7 - dow);
    out.push({
      text: `이번 주 목표까지 ${left}문제 남았어요. 하루에 ${Math.ceil(left / daysLeft)}문제씩 풀면 돼요.`,
      now: true,
    });
  }
  const due = dueNow(buildReviewQueue(attempts), now);
  if (due.length > 0) {
    out.push({
      text: `오늘 복습할 유형 ${due.length}개: ${due
        .slice(0, 3)
        .map(d => d.kind)
        .join(", ")}`,
      now: true,
    });
  }
  for (const w of weakest(attempts, 2)) {
    out.push({
      text: `${w.kind}: 한 번에 맞힌 비율이 ${Math.round(w.perfectRate * 100)}%예요. 이번 주에 이 유형을 5문제 더 풀어 봐요.`,
      now: true,
    });
  }
  if (attempts.length < 10) {
    out.push({ text: "기록이 아직 적어요. 먼저 오늘의 도전이나 도서관 연습으로 10문제를 풀어 보세요.", now: true });
  }
  out.push({ text: "하루에 한 번 오늘의 도전을 해 보세요. 매일 하면 연속 학습 보너스가 쌓여요.", now: false });
  return out;
}
