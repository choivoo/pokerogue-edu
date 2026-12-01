/** 보스 퀴즈: 지역 마지막 층에서 몇 문제를 연달아 푼다. 이기면 학습 포인트와 박물관 기록, 져도 게임 진행에는 영향이 없다. */
import { effectiveRule } from "#app/edu/care/a11y-store";
import { DIFFICULTY_RULES, type Difficulty } from "#app/edu/difficulty";
import { scienceQuestion } from "#app/edu/extra/bank";
import { makePracticeQuestion } from "#app/edu/extra/practice-bank";
import { rewardSolve } from "#app/edu/game/wallet";
import type { LearnerProfile } from "#app/edu/profile";
import { choiceQ, type Question } from "#app/edu/question";
import { pickQuestion } from "#app/edu/select";
import { updateCounters } from "#app/edu/world/counters";
import { bossPassCount, bossQuestionCount, bossReward, isBossFloor, type Zone, zoneFor } from "#app/edu/world/zones";
import { type MathGateOptions, type MathGateResult, showMathGate } from "#app/math/math-gate-ui";

export interface BossOutcome {
  zone: number;
  total: number;
  correct: number;
  won: boolean;
  reward: number;
}

/** 지역 테마 문제 (#113): 지역마다 정해진 종류의 연습 문제 */
export function themeQuestion(zone: Zone, rng: () => number): Question {
  return zone.theme.id === "science" ? scienceQuestion(rng) : makePracticeQuestion(zone.theme.id, rng);
}

/** 보스의 수수께끼 (#115): 보스 퀴즈의 첫 문제 */
export function riddleQuestion(zone: Zone, rng: () => number): Question {
  const r = zone.riddle;
  return choiceQ(
    rng,
    { subject: "kor", kind: "boss-riddle", category: "수수께끼", level: 2 },
    `${zone.boss.emoji} ${zone.boss.name}: "${r.q}"`,
    r.a,
    r.wrong,
    "그림을 머릿속에 떠올려 봐요.",
    `정답은 '${r.a}'예요.`,
  );
}

export async function runBoss(opts: {
  username: string;
  profile: LearnerProfile;
  floor: number;
  names?: string[];
  show?: (o: MathGateOptions) => Promise<MathGateResult>;
  rng?: () => number;
}): Promise<BossOutcome | null> {
  if (!isBossFloor(opts.floor)) {
    return null;
  }
  const zone = zoneFor(opts.floor);
  const total = bossQuestionCount(zone);
  const show = opts.show ?? showMathGate;
  const { profile } = opts;
  // 난이도 규칙은 평소와 같고, 층이 높아서 문제 수준이 알맞게 올라간다
  const difficulty: Difficulty = profile.difficulty;
  let correct = 0;
  let last: string | undefined;
  const rng = opts.rng ?? Math.random;
  for (let i = 0; i < total; i++) {
    // 보스 퀴즈 구성: 1번 수수께끼, 2번 지역 테마 문제, 나머지는 내 학습 설정의 문제
    const q =
      i === 0
        ? riddleQuestion(zone, rng)
        : i === 1
          ? themeQuestion(zone, rng)
          : pickQuestion({
              subject: profile.subject,
              grade: profile.grade,
              semester: profile.semester,
              difficulty,
              wave: opts.floor,
              exclude: last,
              ...(opts.names ? { names: opts.names } : {}),
              unit: profile.unit,
              units: profile.units,
              ...(opts.rng ? { rng: opts.rng } : {}),
            });
    last = q.kind;
    const r = await show({
      wave: opts.floor - 1,
      lang: "ko",
      names: opts.names ?? [],
      streak: correct,
      bonus: 0,
      rule: effectiveRule(DIFFICULTY_RULES[difficulty]),
      question: () => q,
    });
    correct += r.perfect ? 1 : 0;
  }
  const won = correct >= bossPassCount(total);
  const reward = won ? bossReward(zone) : 0;
  if (won) {
    updateCounters(opts.username, c => ({
      ...c,
      bossesCleared: [...new Set([...c.bossesCleared, zone.no])].sort((a, b) => a - b),
    }));
    // 보스 보상: 학습 포인트 (랭킹 점수와 별개)
    rewardSolve(opts.username, true, Math.max(1, Math.round(reward / 2)), 0);
  }
  return { zone: zone.no, total, correct, won, reward };
}

/** 보스 결과를 알려 주는 짧은 카드 (눌러서 닫기) */
export function showBossResult(o: BossOutcome): void {
  const zone = zoneFor((o.zone - 1) * 25 + 1);
  const box = document.createElement("div");
  box.id = "edu-boss-result";
  box.setAttribute("role", "status");
  box.textContent = o.won
    ? `${zone.boss.emoji} ${zone.boss.name}를 물리쳤어요! (${o.correct}/${o.total}) 학습 포인트 +${o.reward}`
    : `${zone.boss.emoji} ${zone.boss.name}에게 아쉽게 졌어요 (${o.correct}/${o.total}). 괜찮아요, 계속 올라가요!`;
  box.style.cssText =
    "position:fixed;left:50%;top:3vh;transform:translateX(-50%);z-index:2147483060;max-width:min(92vw,640px);padding:14px 20px;border-radius:12px;"
    + "background:#283048;color:#f8f8f8;border:4px solid #f8d030;font:600 20px/1.4 'Noto Sans KR','Malgun Gothic',sans-serif;cursor:pointer";
  box.addEventListener("click", () => box.remove());
  setTimeout(() => box.remove(), 10_000);
  document.getElementById("edu-boss-result")?.remove();
  document.body.appendChild(box);
}
