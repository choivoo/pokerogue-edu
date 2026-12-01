import { loggedInUser } from "#app/account";
import { effectiveRule } from "#app/edu/care/a11y-store";
import { type CoopState, coopApi } from "#app/edu/coop/coop-api";
import { getCoopBattle } from "#app/edu/coop/coop-battle";
import { advanceCoopFloor, CoopGateAborted, runCoopGate } from "#app/edu/coop/coop-gate";
import { seededRng } from "#app/edu/coop/coop-rules";
import { coopSession, isCoopActive } from "#app/edu/coop/coop-session";
import { showCoopChoice, showCoopWait } from "#app/edu/coop/coop-ui";
import { DIFFICULTY_RULES, pointsFor } from "#app/edu/difficulty";
import { isReviewSkipped } from "#app/edu/game/shop";
import { loadWallet, rewardSolve } from "#app/edu/game/wallet";
import { getLang } from "#app/edu/i18n/lang";
import { loadAttempts, recordAttempt } from "#app/edu/learn/history";
import { buildReviewQueue, dueNow } from "#app/edu/learn/review";
import { getActiveProfile, type LearnerProfile, setActiveProfile } from "#app/edu/profile";
import { submitSolve } from "#app/edu/ranking";
import { pickQuestion } from "#app/edu/select";
import { showSetup } from "#app/edu/setup-ui";
import { recordSolve } from "#app/edu/stats";
import { showStory } from "#app/edu/story/story";
import { showFloorSummary } from "#app/edu/tools/floor-summary";
import { isAdaptive, levelOffset } from "#app/edu/tools/misc";
import { celebrate, claimStreakBonus } from "#app/edu/tools/rewards";
import { recordWrong } from "#app/edu/tools/wrongbook";
import { runBoss, showBossResult } from "#app/edu/world/boss";
import { applyTheme } from "#app/edu/world/cosmetics";
import { loadCounters } from "#app/edu/world/counters";
import { showZoneBanner } from "#app/edu/world/zone-ui";
import { isBossFloor } from "#app/edu/world/zones";
import { audioManager } from "#app/global-audio-manager";
import { globalScene } from "#app/global-scene";
import { showMathGate } from "#app/math/math-gate-ui";
import type { RewardMode } from "#app/math/math-reward-ui";
import { activeOverrides as Overrides } from "#app/overrides";
import { Phase } from "#app/phase";
import { IS_TEST } from "#constants/app-constants";

/** 지금 로그인한 계정 이름 (로그인 전·테스트에서는 guest) */
export function currentUsername(): string {
  return loggedInUser?.username ?? "guest";
}

/** 수학 관문 진행 상황 (런 단위) */
export const mathGateState = {
  /** 런을 구분하는 시드 (바뀌면 진행 상황 초기화) */
  seed: "",
  /** 마지막으로 관문을 통과한 웨이브 */
  clearedWave: -1,
  /** 첫 시도 연속 정답 수 */
  streak: 0,
};

/** 진행 상황 초기화 */
export function resetMathGateState(): void {
  mathGateState.seed = "";
  mathGateState.clearedWave = -1;
  mathGateState.streak = 0;
}

const REWARD_MODES: readonly [RewardMode, number][] = [
  ["roulette", 40],
  ["box", 30],
  ["choice", 30],
];

/**
 * 정답 후 받을 보상 기회를 정한다.
 * - 정답: 1번 (룰렛 / 보물 상자 / 보상 고르기 중 무작위)
 * - 힌트 없이 한 번에 정답: +1번
 * - 연속 정답 5번마다: 잭팟 룰렛 +1번
 */
export function planRewards(perfect: boolean, streak: number, rng: () => number = Math.random): RewardMode[] {
  const pickMode = (): RewardMode => {
    let roll = rng() * 100;
    for (const [mode, weight] of REWARD_MODES) {
      roll -= weight;
      if (roll < 0) {
        return mode;
      }
    }
    return "roulette";
  };
  const modes: RewardMode[] = [pickMode()];
  if (perfect) {
    modes.push(pickMode());
  }
  if (perfect && streak > 0 && streak % 5 === 0) {
    modes.push("jackpot");
  }
  return modes;
}

/** 문제를 뽑는다. 시험용 빌드에서는 두 기기 시험이 정답을 알 수 있게 마지막 문제를 내보낸다. */
function pickForGate(opts: Parameters<typeof pickQuestion>[0]) {
  const q = pickQuestion(opts);
  if (import.meta.env.VITE_COOP_TEST === "1") {
    (window as unknown as { __vq?: unknown }).__vq = q;
  }
  return q;
}

/** 관문 화면 함수 (테스트에서 바꿔 끼울 수 있도록 객체로 둔다) */
export const mathGateHooks = {
  show: showMathGate,
  setup: showSetup,
  /** 협동: 문제를 풀지 쉴지 고르는 화면과 기다림 안내 */
  coopChoose: showCoopChoice,
  coopWait: showCoopWait,
};

/** 수학 관문을 써야 하는지 (자동화 테스트에서는 기본적으로 꺼짐, `MATH_GATE_OVERRIDE`로 강제 가능) */
export function isMathGateEnabled(): boolean {
  return Overrides.MATH_GATE_OVERRIDE ?? (!IS_TEST && typeof document !== "undefined");
}

/** 이 웨이브를 클리어한 뒤 아직 관문을 통과하지 않았는지 */
export function needsMathGate(wave: number): boolean {
  const seed = globalScene?.seed ?? "";
  if (mathGateState.seed !== seed) {
    mathGateState.seed = seed;
    mathGateState.clearedWave = -1;
    mathGateState.streak = 0;
  }
  return isMathGateEnabled() && wave >= 1 && mathGateState.clearedWave !== wave;
}

/**
 * 층 사이의 "관문".
 * 내가 고른 과목·학년·학기·난이도의 문제를 풀어야 다음 층이 열린다.
 * 정답 → 점수 기록 → 보상(룰렛·상자·고르기) → 다음 층 개방 → (기존 흐름) 아이템 선택 → 다음 포켓몬 전투
 */
export class MathGatePhase extends Phase {
  public readonly phaseName = "MathGatePhase";

  public override start(): void {
    super.start();

    const wave = globalScene.currentBattle?.waveIndex ?? 0;
    try {
      applyTheme(loadCounters(currentUsername()).theme);
      // 내 기념일이면 축하 카드 (오늘 한 번)
      if (celebrate(currentUsername())) {
        showFloorSummary({
          floor: wave + 1,
          kind: "기념일",
          perfect: true,
          misses: 0,
          seconds: 0,
          points: 30,
          streak: 0,
          bonus: 0,
        });
      }
    } catch {
      // 테마를 못 바꿔도 게임에는 영향이 없다
    }
    if (!needsMathGate(wave)) {
      this.end();
      return;
    }

    const user = currentUsername();
    const profile = getActiveProfile(user);
    if (profile) {
      this.ask(wave, user, profile);
      return;
    }
    // 학습 설정이 아직 없으면 먼저 설정을 받는다 (예: 이전 버전의 저장 데이터를 이어서 할 때)
    mathGateHooks.setup({ title: "학습 설정", confirmLabel: "시작하기" }).then(p => {
      if (p) {
        setActiveProfile(user, p);
        this.ask(wave, user, p);
      } else {
        this.end();
      }
    });
  }

  private ask(wave: number, user: string, profile: LearnerProfile): void {
    if (isCoopActive()) {
      void this.coopAsk(wave, user, profile);
      return;
    }
    // 지원 모드(설정)를 켰으면 제한 시간이 없고 오답을 2번 더 허용한다
    const rule = effectiveRule(DIFFICULTY_RULES[profile.difficulty]);
    const names = globalScene
      .getPlayerParty()
      .map(p => p.getNameToRender({ useIllusion: false }))
      .filter(n => !!n);

    const startedAt = Date.now();
    mathGateHooks
      .show({
        wave,
        lang: getLang(),
        names,
        streak: mathGateState.streak,
        bonus: 1,
        rule,
        question: exclude =>
          pickForGate({
            subject: profile.subject,
            grade: profile.grade,
            semester: profile.semester,
            difficulty: profile.difficulty,
            wave,
            exclude,
            names,
            unit: profile.unit,
            units: profile.units,
            // 난이도 자동 보정(켠 사람만): 최근 20문제로 수준 ±1
            levelOffset: isAdaptive(user) ? levelOffset(loadAttempts(user)) : 0,
            // 틀렸던 유형은 1·3·7일 뒤에 다시 낸다 (이 기기의 풀이 기록 기준)
            // (복습 쉬는 날을 샀으면 오늘은 복습 문제를 내지 않는다)
            reviewKinds: isReviewSkipped(user)
              ? []
              : dueNow(buildReviewQueue(loadAttempts(user)))
                  .filter(d => d.subject === profile.subject)
                  .map(d => d.kind),
          }),
        // 틀린 문제는 해설과 함께 오답 노트에 모은다
        onMiss: q => void recordWrong(user, q),
        scoreFor: ({ level, perfect }) =>
          pointsFor(level, profile.difficulty, perfect, mathGateState.streak + (perfect ? 1 : 0)),
        playSound: key => {
          try {
            switch (key) {
              case "select":
                audioManager.playSound("ui/select");
                break;
              case "error":
                audioManager.playSound("ui/error");
                break;
              case "correct":
                audioManager.playSound("se/level_up_fanfare");
                break;
              case "open":
                audioManager.playSound("se/pb_rel");
                break;
            }
          } catch {
            // 소리 재생 실패는 무시
          }
        },
      })
      .then(result => {
        mathGateState.clearedWave = wave;
        mathGateState.streak = result.perfect ? mathGateState.streak + 1 : 0;
        const points = pointsFor(result.level, profile.difficulty, result.perfect, mathGateState.streak);
        recordSolve(user, {
          subject: profile.subject,
          points,
          wave,
          streak: mathGateState.streak,
          perfect: result.perfect,
        });
        // 풀이 기록: 오답 복습·약점 분석에 쓴다 (이 기기에만 저장)
        recordAttempt(user, {
          at: Date.now(),
          subject: profile.subject,
          kind: result.kind,
          level: result.level,
          perfect: result.perfect,
          misses: result.misses,
          hints: result.hints,
          ms: Date.now() - startedAt,
        });
        // 10층마다 선생님 이야기 카드 (게임을 막지 않는다)
        showStory(wave + 1);
        // 새 지역에 들어가면 안내 카드
        showZoneBanner(wave + 1);
        // 학습 포인트(이 기기 지갑, 랭킹 점수와 별개): 연속 정답 콤보가 붙는다
        const solvedMs = Date.now() - startedAt;
        const before = loadWallet(user).points;
        rewardSolve(user, result.perfect, result.level, mathGateState.streak, solvedMs);
        // 연속 학습일 보너스: 오늘 처음 푼 순간에 한 번
        const day = claimStreakBonus(user);
        // 층 요약 카드 (게임을 멈추지 않는다)
        showFloorSummary({
          floor: wave + 1,
          kind: result.kind,
          perfect: result.perfect,
          misses: result.misses,
          seconds: Math.round(solvedMs / 1000),
          points: loadWallet(user).points - before - day.points,
          streak: mathGateState.streak,
          bonus: day.points,
        });
        // 랭킹 서버에 올린다 (실패해도 게임은 계속된다)
        void submitSolve(user, profile, {
          subject: profile.subject,
          points,
          wave,
          streak: mathGateState.streak,
          perfect: result.perfect,
        });
        const luck = Math.min(mathGateState.streak, 10) * 0.15 + rule.rewardLuck;
        for (const mode of planRewards(result.perfect, mathGateState.streak)) {
          globalScene.phaseManager.unshiftNew("MathRewardPhase", mode, luck);
        }
        // 지역의 마지막 층(25, 50, …)에는 보스 퀴즈. 이겨도 져도 게임은 계속된다.
        if (isBossFloor(wave + 1)) {
          void runBoss({ username: user, profile, floor: wave + 1, names, show: mathGateHooks.show })
            .then(o => o && showBossResult(o))
            .catch(() => {})
            .finally(() => this.end());
          return;
        }
        this.end();
      });
  }
  /**
   * 협동 보상: 두 사람의 보상을 **두 기기가 똑같은 순서로** 예약한다 (1번 → 2번).
   * 받는 사람마다 어떤 보상 화면이 열리는지는 서버가 알려 준 선택 · 시도 횟수 · 난이도로 정하므로 두 기기가 같다.
   * 보상 목록과 룰렛 결과는 판 씨앗으로 뽑고, 직접 고르는 것은 받는 사람이 정해서 상대에게 전달한다.
   */
  private scheduleCoopRewards(state: CoopState, multiplier: number, wave: number): void {
    const gate = state.gate;
    const mySeat = getCoopBattle()?.mySeat ?? 1;
    if (!gate) {
      return;
    }
    const seed = globalScene.seed;
    const entries: { seat: 1 | 2; mode: RewardMode; luck: number; key: string }[] = [];
    for (const seat of [1, 2] as const) {
      const mine = seat === mySeat;
      const choice = mine ? gate.myChoice : gate.partnerChoice;
      const attempts = (mine ? gate.myAttempts : gate.partnerAttempts) ?? 0;
      const difficulty = state.members.find(m => m.seat === seat)?.learning.difficulty;
      const rule =
        DIFFICULTY_RULES[(difficulty as keyof typeof DIFFICULTY_RULES) ?? "normal"] ?? DIFFICULTY_RULES.normal;
      const perfect = choice === "solve" && attempts === 1;
      const planRng = seededRng(`${seed}:${wave}:${seat}:plan`);
      planRewards(perfect, 0, planRng).forEach((mode, i) => {
        entries.push({ seat, mode, luck: rule.rewardLuck, key: `${wave}.${seat}.${i}` });
      });
    }
    // 앞에 끼워 넣는 방식이라 뒤에서부터 넣어야 1번 → 2번 순서가 된다
    for (const e of entries.reverse()) {
      globalScene.phaseManager.unshiftNew("MathRewardPhase", e.mode, e.luck, undefined, multiplier, {
        owner: e.seat,
        key: e.key,
        seed,
      });
    }
  }

  /**
   * 협동 관문: 문제를 풀지 쉴지 고르고, 서버가 내게 준 씨앗으로 나만의 문제를 풀고,
   * 서버가 정해 준 배율(×1.0 / ×2.0)로 보상을 받는다.
   */
  private async coopAsk(wave: number, user: string, profile: LearnerProfile): Promise<void> {
    const room = coopSession.room as string;
    const rule = DIFFICULTY_RULES[profile.difficulty];
    const names = globalScene
      .getPlayerParty()
      .map(p => p.getNameToRender({ useIllusion: false }))
      .filter(n => !!n);
    let perfect = false;
    let level = 1;
    let kind = "";
    let misses = 0;
    let hints = 0;
    let ms = 0;
    try {
      // 협동 방을 나가면(세션이 끝나면) 서버를 두드리는 대기 루프도 멈춘다
      const left = () => coopSession.room !== room;
      const res = await runCoopGate({
        api: coopApi,
        room,
        shouldAbort: left,
        chooseUi: info => mathGateHooks.coopChoose(info),
        waitUi: m => mathGateHooks.coopWait(m),
        solveUi: async ({ seed }) => {
          const rng = seededRng(seed);
          const coopStart = Date.now();
          const result = await mathGateHooks.show({
            wave,
            lang: "ko",
            names,
            streak: mathGateState.streak,
            bonus: 1,
            rule,
            question: exclude =>
              pickForGate({
                subject: profile.subject,
                grade: profile.grade,
                semester: profile.semester,
                difficulty: profile.difficulty,
                wave,
                exclude,
                names,
                unit: profile.unit,
                units: profile.units,
                rng,
              }),
            scoreFor: ({ level: l, perfect: p }) =>
              pointsFor(l, profile.difficulty, p, mathGateState.streak + (p ? 1 : 0)),
            playSound: () => {},
          });
          perfect = result.perfect;
          level = result.level;
          kind = result.kind;
          misses = result.misses;
          hints = result.hints;
          ms = Date.now() - coopStart;
          return { attempts: result.perfect ? 1 : Math.max(2, result.misses + 1) };
        },
      });
      mathGateState.clearedWave = wave;
      // 내가 직접 푼 문제만 내 학습 기록에 올라간다 (파트너가 푼 것은 올리지 않는다)
      if (res.solvedByMe) {
        mathGateState.streak = perfect ? mathGateState.streak + 1 : 0;
        recordSolve(user, {
          subject: profile.subject,
          points: pointsFor(level, profile.difficulty, perfect, mathGateState.streak),
          wave,
          streak: mathGateState.streak,
          perfect,
        });
        if (kind) {
          recordAttempt(user, { at: Date.now(), subject: profile.subject, kind, level, perfect, misses, hints, ms });
        }
      }
      // 두 사람이 모두 보상을 받으면 서버의 층이 올라간다
      await advanceCoopFloor(coopApi, room, res.floor, { shouldAbort: left });
      if (res.multiplier > 0) {
        this.scheduleCoopRewards(res.state, res.multiplier, wave);
      }
    } catch (e) {
      // 협동 서버와 연결이 끊어졌거나 방에서 쫓겨난 경우: 다음 층으로 넘어가지 않고 멈춘다.
      // (몰래 보상만 받고 넘어가는 일이 없도록 한다. 새로고침하고 이어하기를 누르면 같은 관문부터 다시 한다.)
      if (e instanceof CoopGateAborted) {
        // 방을 일부러 나간 경우: 안내 없이 조용히 멈춘다
        mathGateHooks.coopWait(null);
        return;
      }
      console.warn("협동 관문 중단", e);
      mathGateHooks.coopWait("협동 서버와 연결이 끊어졌어요. 페이지를 새로고침한 뒤 협동 이어하기를 눌러 주세요.");
      return;
    }
    mathGateHooks.coopWait(null);
    this.end();
  }
}
