import { loadWallet } from "#app/edu/game/wallet";
import { clearActiveProfile, DEFAULT_PROFILE, setActiveProfile } from "#app/edu/profile";
import { loadCounters } from "#app/edu/world/counters";
import { MoveId } from "#enums/move-id";
import { SpeciesId } from "#enums/species-id";
import { currentUsername, mathGateHooks, resetMathGateState } from "#phases/math-gate-phase";
import { MathRewardPhase } from "#phases/math-reward-phase";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/** 지역 마지막 층(25층)에서 진짜 게임 진행(MathGatePhase)이 보스 퀴즈를 거치는지 확인한다 */
describe("보스 층: 게임 진행 연결", () => {
  let phaserGame: Phaser.Game;
  let game: GameManager;
  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });
  beforeEach(() => {
    localStorage.clear();
    clearActiveProfile();
    resetMathGateState();
    game = new GameManager(phaserGame);
    game.override
      .mathGate(true)
      .startingWave(24) // 24번 층을 깨면 다음은 25층 = 1번 지역의 보스
      .startingLevel(100)
      .enemySpecies(SpeciesId.MAGIKARP)
      .enemyMoveset(MoveId.SPLASH)
      .battleStyle("single");
    vi.spyOn(MathRewardPhase.prototype, "start").mockImplementation(function (this: MathRewardPhase) {
      this.end();
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    document.getElementById("edu-boss-result")?.remove();
  });

  const play = async (perfect: boolean) => {
    setActiveProfile(currentUsername(), {
      ...DEFAULT_PROFILE,
      subject: "math",
      grade: 3,
      semester: 1,
      school: { code: "T:1", name: "테스트초", region: "" },
      className: "1",
    });
    const show = vi
      .spyOn(mathGateHooks, "show")
      .mockResolvedValue({ perfect, misses: perfect ? 0 : 1, hints: 0, level: 2, kind: "gugu", timeouts: 0 });
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    game.move.use(MoveId.SPLASH);
    await game.doKillOpponents();
    await game.phaseInterceptor.to("MathGatePhase", false);
    await game.phaseInterceptor.to("SelectModifierPhase", false);
    return show;
  };

  it("모두 맞히면 관문 1번 + 보스 3문제를 풀고, 보스를 물리친 기록과 보상 포인트가 남는다", async () => {
    const show = await play(true);
    expect(show).toHaveBeenCalledTimes(1 + 3);
    expect(loadCounters(currentUsername()).bossesCleared).toEqual([1]);
    // 보스 보상 20 + 관문 보상(수준 2, 한 번에 맞힘 = 4, 빨리 맞히면 +3) + 오늘 첫 풀이의 연속 학습 보너스 10
    expect(loadWallet(currentUsername()).points).toBeGreaterThanOrEqual(34);
    expect(loadWallet(currentUsername()).points).toBeLessThanOrEqual(37);
    expect(document.getElementById("edu-boss-result")!.textContent).toContain("물리쳤어요");
  });
  it("보스에게 져도 게임은 다음 단계로 계속 진행된다(기록만 없음)", async () => {
    const show = await play(false);
    expect(show).toHaveBeenCalledTimes(1 + 3);
    expect(loadCounters(currentUsername()).bossesCleared).toEqual([]);
    expect(document.getElementById("edu-boss-result")!.textContent).toContain("아쉽게 졌어요");
  });
});
