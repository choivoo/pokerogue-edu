import { type CoopGate, type CoopState, coopApi } from "#app/edu/coop/coop-api";
import { endCoopSession, startCoopSession } from "#app/edu/coop/coop-session";
import { clearActiveProfile, DEFAULT_PROFILE, setActiveProfile } from "#app/edu/profile";
import { rankingHooks } from "#app/edu/ranking";
import { loadStats } from "#app/edu/stats";
import { MoveId } from "#enums/move-id";
import { SpeciesId } from "#enums/species-id";
import { currentUsername, mathGateHooks, resetMathGateState } from "#phases/math-gate-phase";
import { MathRewardPhase } from "#phases/math-reward-phase";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const gateOf = (over: Partial<CoopGate>): CoopGate => ({
  id: "g",
  floor: 3,
  status: "COMPLETE",
  multiplier: 1,
  myChoice: "solve",
  partnerChosen: true,
  partnerChoice: "solve",
  mySeed: "seed-me",
  mySolved: true,
  partnerSolved: true,
  myClaimed: false,
  partnerClaimed: false,
  ...over,
});
const stateOf = (g: CoopGate, floor = 3): CoopState => ({
  room: { id: "room-1", code: "ABC234", status: "IN_GAME", rev: 1, floor, version: "1.0.1" },
  members: [],
  gate: g,
});

describe("협동 관문 ↔ 게임 진행", () => {
  let phaserGame: Phaser.Game;
  let game: GameManager;
  const real = { ...rankingHooks };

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
      grade: 6,
      semester: 2,
      difficulty: "normal",
      className: "3",
      studentNo: 1,
      rankingConsent: true,
      units: ["비례식", "비례배분"],
    });
    startCoopSession("room-1");
  });

  afterEach(() => {
    endCoopSession();
    Object.assign(rankingHooks, real);
    vi.restoreAllMocks();
    localStorage.clear();
  });

  /** 서버를 가짜로 바꾼다. 파트너 선택에 따라 서버가 정해 주는 배율을 흉내 낸다. */
  function fakeServer(myChoice: "solve" | "rest", multiplier: number) {
    // 서버가 돌려주는 관문의 모습: 선택 전 → 풀이 중 → (내가 풀고 나면 / 쉬면) 완료
    let phase: "choosing" | "solving" | "complete" = "choosing";
    const view = (): CoopGate => {
      if (phase === "choosing") {
        return gateOf({
          status: "CHOOSING",
          myChoice: null,
          partnerChosen: false,
          partnerChoice: null,
          mySeed: null,
          mySolved: false,
          partnerSolved: false,
          multiplier: null,
        });
      }
      return gateOf({
        status: phase === "solving" ? "SOLVING" : "COMPLETE",
        myChoice,
        multiplier,
        mySeed: myChoice === "solve" ? "seed-me" : null,
        mySolved: myChoice === "solve" && phase === "complete",
        partnerSolved: phase === "complete",
      });
    };
    const open = vi.spyOn(coopApi, "gateOpen").mockImplementation(async () => stateOf(view()));
    const choose = vi.spyOn(coopApi, "gateChoose").mockImplementation(async () => {
      phase = "solving";
      return stateOf(view());
    });
    const submit = vi.spyOn(coopApi, "gateSubmit").mockImplementation(async () => {
      phase = "complete";
      return stateOf(view());
    });
    vi.spyOn(coopApi, "state").mockImplementation(async () => {
      // 쉬는 사람은 파트너가 다 풀 때까지 시간이 지나면 관문이 열린다
      if (phase === "solving" && myChoice === "rest") {
        phase = "complete";
      }
      return stateOf(view());
    });
    const claim = vi.spyOn(coopApi, "rewardClaim").mockResolvedValue({ multiplier, floor: 3 });
    const next = vi.spyOn(coopApi, "nextFloor").mockResolvedValue(stateOf(view(), 4));
    return { open, choose, submit, claim, next };
  }

  async function reachGate() {
    await game.classicMode.startBattle(SpeciesId.PIKACHU);
    game.move.use(MoveId.SPLASH);
    await game.doKillOpponents();
    await game.phaseInterceptor.to("MathGatePhase", false);
    await game.phaseInterceptor.to("SelectModifierPhase", false);
  }

  it("둘 다 풀면 서버의 씨앗으로 문제를 만들고, 보상은 ×2.0 으로 받는다", async () => {
    const srv = fakeServer("solve", 2);
    vi.spyOn(mathGateHooks, "coopChoose").mockResolvedValue("solve");
    let seenQuestion = "";
    vi.spyOn(mathGateHooks, "show").mockImplementation(opts => {
      seenQuestion = opts.question!(undefined).prompt;
      return Promise.resolve({ perfect: true, misses: 0, hints: 0, level: 3, kind: "ratio", timeouts: 0 });
    });
    const unshift = vi.spyOn(game.scene.phaseManager, "unshiftNew");
    await reachGate();

    expect(srv.choose).toHaveBeenCalledWith("room-1", "solve");
    expect(srv.submit).toHaveBeenCalledWith("room-1", 1);
    expect(srv.claim).toHaveBeenCalledTimes(1);
    expect(srv.next).toHaveBeenCalled();
    expect(seenQuestion.length).toBeGreaterThan(3);
    const rewardCalls = unshift.mock.calls.filter(c => c[0] === "MathRewardPhase");
    expect(rewardCalls.length).toBeGreaterThan(0);
    for (const c of rewardCalls) {
      expect(c[4]).toBe(2); // 보상 배율 ×2.0
    }
    // 내가 푼 문제는 내 학습 기록에 올라가고, 싱글플레이 랭킹 서버로는 보내지 않는다
    expect(loadStats(currentUsername()).math.solved).toBe(1);
  });

  it("쉬기를 고르면 문제가 나오지 않고 ×1.0 보상, 학습 기록은 올라가지 않는다", async () => {
    const srv = fakeServer("rest", 1);
    vi.spyOn(mathGateHooks, "coopChoose").mockResolvedValue("rest");
    const show = vi.spyOn(mathGateHooks, "show");
    const unshift = vi.spyOn(game.scene.phaseManager, "unshiftNew");
    await reachGate();

    expect(srv.choose).toHaveBeenCalledWith("room-1", "rest");
    expect(srv.submit).not.toHaveBeenCalled();
    expect(show).not.toHaveBeenCalled();
    const rewardCalls = unshift.mock.calls.filter(c => c[0] === "MathRewardPhase");
    // 두 사람의 보상이 두 기기에서 똑같이 예약된다: 1번 → 2번, 사람마다 기본 보상 1번, 배율 ×1.0
    expect(rewardCalls).toHaveLength(2);
    expect(rewardCalls.map(c => c[5]).map((x: { owner: number } | undefined) => x?.owner).sort()).toEqual([1, 2]);
    for (const c of rewardCalls) {
      expect(c[4]).toBe(1);
    }
    expect(loadStats(currentUsername()).math.solved).toBe(0);
  });

  it("이미 받은 보상(다시 접속)이면 보상을 또 주지 않는다", async () => {
    const srv = fakeServer("rest", 1);
    srv.claim.mockResolvedValue({ multiplier: 0, floor: 3 }); // 서버가 이미 받았다고 해서 0 으로 처리되는 경우를 흉내
    vi.spyOn(mathGateHooks, "coopChoose").mockResolvedValue("rest");
    const unshift = vi.spyOn(game.scene.phaseManager, "unshiftNew");
    await reachGate();
    expect(unshift.mock.calls.filter(c => c[0] === "MathRewardPhase")).toHaveLength(0);
  });
});
