import { loadWallet } from "#app/edu/game/wallet";
import { recordAttempt } from "#app/edu/learn/history";
import { clearActiveProfile, DEFAULT_PROFILE, setActiveProfile } from "#app/edu/profile";
import { setAdaptive } from "#app/edu/tools/misc";
import { loadWrong } from "#app/edu/tools/wrongbook";
import { MoveId } from "#enums/move-id";
import { SpeciesId } from "#enums/species-id";
import { currentUsername, mathGateHooks, resetMathGateState } from "#phases/math-gate-phase";
import { MathRewardPhase } from "#phases/math-reward-phase";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/** 학습 도구가 진짜 게임 진행(MathGatePhase)에 연결되어 있는지 확인한다 */
describe("관문 ↔ 학습 도구 연결", () => {
  let phaserGame: Phaser.Game;
  let game: GameManager;
  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });
  beforeEach(() => {
    localStorage.clear();
    clearActiveProfile();
    resetMathGateState();
    document.getElementById("edu-floor-summary")?.remove();
    game = new GameManager(phaserGame);
    game.override
      .mathGate(true)
      .startingWave(3)
      .startingLevel(100)
      .enemySpecies(SpeciesId.MAGIKARP)
      .enemyMoveset(MoveId.SPLASH)
      .battleStyle("single");
    vi.spyOn(MathRewardPhase.prototype, "start").mockImplementation(function (this: MathRewardPhase) {
      this.end();
    });
    setActiveProfile(currentUsername(), {
      ...DEFAULT_PROFILE,
      subject: "math",
      grade: 3,
      semester: 1,
      difficulty: "normal",
      school: { code: "T:1", name: "테스트초", region: "" },
      className: "1",
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    document.getElementById("edu-floor-summary")?.remove();
  });

  const run = async () => {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    game.move.use(MoveId.SPLASH);
    await game.doKillOpponents();
    await game.phaseInterceptor.to("MathGatePhase", false);
    await game.phaseInterceptor.to("SelectModifierPhase", false);
  };
  const perfect = { perfect: true, misses: 0, hints: 0, level: 1, kind: "gugu", timeouts: 0 };

  it("관문이 오답을 알려 주면 오답 노트에 해설과 함께 모인다", async () => {
    vi.spyOn(mathGateHooks, "show").mockImplementation(async opts => {
      opts.onMiss?.(opts.question!());
      return { ...perfect, perfect: false, misses: 1 };
    });
    await run();
    const w = loadWrong(currentUsername());
    expect(w).toHaveLength(1);
    expect(w[0].prompt.length).toBeGreaterThan(3);
    expect(w[0].explanation.length).toBeGreaterThan(2);
  });
  const levelsOf = (opts: Parameters<typeof mathGateHooks.show>[0]) =>
    new Set(Array.from({ length: 40 }, () => opts.question!().level));
  const seedGood = () => {
    for (let i = 0; i < 20; i++) {
      recordAttempt(currentUsername(), {
        at: i,
        subject: "math",
        kind: "a",
        level: 1,
        perfect: true,
        misses: 0,
        hints: 0,
        ms: 1,
      });
    }
  };
  it("난이도 자동 보정이 꺼져 있으면(기본) 잘하고 있어도 3층 · 노멀은 수준 1", async () => {
    seedGood();
    let seen = new Set<number>();
    vi.spyOn(mathGateHooks, "show").mockImplementation(async opts => {
      seen = levelsOf(opts);
      return perfect;
    });
    await run();
    expect([...seen]).toEqual([1]);
  });
  it("난이도 자동 보정을 켜고 잘하고 있으면 문제 수준이 한 단계 올라간다", async () => {
    seedGood();
    setAdaptive(currentUsername(), true);
    let seen = new Set<number>();
    vi.spyOn(mathGateHooks, "show").mockImplementation(async opts => {
      seen = levelsOf(opts);
      return perfect;
    });
    await run();
    expect([...seen]).toEqual([2]);
  });
  it("오늘 처음 풀면 연속 학습 보너스 10점과 층 요약 카드가 나온다", async () => {
    vi.spyOn(mathGateHooks, "show").mockResolvedValue(perfect);
    await run();
    expect(loadWallet(currentUsername()).points).toBeGreaterThanOrEqual(12); // 2×수준1 + 보너스 10 (+ 속도)
    const card = document.getElementById("edu-floor-summary")!.textContent!;
    expect(card).toContain("4층 요약");
    expect(card).toContain("gugu");
    expect(card).toContain("보너스 +10");
  });
  it("오늘 이미 보너스를 받았으면 두 번째는 보너스가 없다", async () => {
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    localStorage.setItem(`pkr_edu_daybonus:${currentUsername()}`, JSON.stringify(today));
    vi.spyOn(mathGateHooks, "show").mockResolvedValue(perfect);
    await run();
    expect(loadWallet(currentUsername()).points).toBeLessThan(10);
    expect(document.getElementById("edu-floor-summary")!.textContent).not.toContain("보너스");
  });
  it("내 기념일이면 게임 시작(관문)에서 축하 카드와 선물 30점", async () => {
    const d = new Date();
    localStorage.setItem(
      `pkr_edu_anniv:${currentUsername()}`,
      JSON.stringify({ month: d.getMonth() + 1, day: d.getDate(), lastYear: 0 }),
    );
    vi.spyOn(mathGateHooks, "show").mockResolvedValue(perfect);
    await run();
    // 축하 카드는 곧바로 층 요약 카드로 바뀔 수 있어서, 선물이 지갑에 들어갔는지로 확인한다
    expect(loadWallet(currentUsername()).points).toBeGreaterThanOrEqual(30 + 10);
    expect(JSON.parse(localStorage.getItem(`pkr_edu_anniv:${currentUsername()}`)!).lastYear).toBe(d.getFullYear());
  });
});
