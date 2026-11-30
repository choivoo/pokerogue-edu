/**
 * 협동 배틀: 포켓몬 주인(소유권)에 따른 조작 규칙.
 *  - 지금 조작하는 사람은 칸에 있는 포켓몬의 주인이고, 교체할 때는 자기 포켓몬만 고를 수 있다.
 *  - 주인이 없는 포켓몬(잡았거나 새로 얻은 것)은 적은 쪽에 한 마리씩 번갈아 주인이 정해진다.
 *  - 도망은 협동에서 쓸 수 없다.
 */
import { controllerSeatFor, coopContext, ensureCoopSeats } from "#app/edu/coop/coop-battle";
import { AbilityId } from "#enums/ability-id";
import { Command } from "#enums/command";
import { MoveId } from "#enums/move-id";
import { SpeciesId } from "#enums/species-id";
import type { CommandPhase } from "#phases/command-phase";
import { GameManager } from "#test/framework/game-manager";
import { PartyUiHandler } from "#ui/party-ui-handler";
import Phaser from "phaser";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

describe("협동 배틀: 주인(소유권) 규칙", () => {
  let phaserGame: Phaser.Game;
  let game: GameManager;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(async () => {
    game = new GameManager(phaserGame);
    game.scene.coopBattle = true;
    game.override
      .battleStyle("single")
      .enemyAbility(AbilityId.BALL_FETCH)
      .ability(AbilityId.BALL_FETCH)
      .enemyMoveset(MoveId.SPLASH)
      .enemySpecies(SpeciesId.MAGIKARP)
      .startingLevel(100);
    await game.classicMode.startBattle(SpeciesId.BULBASAUR, SpeciesId.CHARIZARD, SpeciesId.SQUIRTLE, SpeciesId.PIKACHU);
    // 파티 순서: 1번, 2번, 1번, 2번 (필드 왼쪽=1번, 오른쪽=2번, 대기도 번갈아)
    game.scene.getPlayerParty().forEach((p, i) => {
      p.coopSeat = i % 2 === 0 ? 1 : 2;
    });
  });

  afterEach(() => {
    game.scene.coopBattle = false;
  });

  it("조작하는 사람은 지금 명령을 내리는 칸의 포켓몬 주인이다", () => {
    const phase = game.scene.phaseManager.getCurrentPhase() as CommandPhase;
    expect(phase.phaseName).toBe("CommandPhase");
    expect(controllerSeatFor(phase)).toBe(1); // 첫 칸(왼쪽) = 1번
    expect(coopContext().controllerSeat).toBe(1);
    expect(coopContext().phase).toBe("CommandPhase:0");
  });

  it("교체할 때 지금 조작하는 사람의 포켓몬만 고를 수 있다 (파트너의 포켓몬은 거부)", () => {
    const party = game.scene.getPlayerParty();
    // 1번이 조작하는 중: 1번의 대기 포켓몬(꼬부기)은 고를 수 있고, 2번의 대기 포켓몬(피카츄)은 못 고른다
    expect(PartyUiHandler.FilterNonFainted(party[2])).toBeNull();
    expect(PartyUiHandler.FilterNonFainted(party[3])).toContain("상대 플레이어");
  });

  it("협동이 아니면 교체 제한이 없다 (싱글플레이는 그대로)", () => {
    game.scene.coopBattle = false;
    const party = game.scene.getPlayerParty();
    expect(PartyUiHandler.FilterNonFainted(party[3])).toBeNull();
  });

  it("주인이 없는 포켓몬은 적은 쪽에 한 마리씩 번갈아 주인이 정해진다", () => {
    const party = game.scene.getPlayerParty();
    delete party[2].coopSeat; // 새로 얻은 포켓몬
    delete party[3].coopSeat;
    ensureCoopSeats();
    // 앞의 둘(1번 · 2번)이 이미 있으니 1명씩 균형을 맞춘다: 1번 1마리 + 2번 1마리가 더 생긴다
    const ones = party.filter(p => p.coopSeat === 1).length;
    const twos = party.filter(p => p.coopSeat === 2).length;
    expect(ones).toBe(2);
    expect(twos).toBe(2);
    expect(party.every(p => p.coopSeat === 1 || p.coopSeat === 2)).toBe(true);
  });

  it("도망은 협동에서 쓸 수 없다", () => {
    const phase = game.scene.phaseManager.getCurrentPhase() as CommandPhase;
    expect(phase.handleCommand(Command.RUN, 0)).toBe(false);
  });

  it("공동 결정(상점 등)은 층마다 번갈아 조작한다 (홀수 층 1번, 짝수 층 2번)", () => {
    const wave = game.scene.currentBattle.waveIndex;
    const fake = { phaseName: "SelectModifierPhase" };
    expect(controllerSeatFor(fake)).toBe(wave % 2 === 1 ? 1 : 2);
    game.scene.currentBattle.waveIndex = wave + 1;
    expect(controllerSeatFor(fake)).toBe((wave + 1) % 2 === 1 ? 1 : 2);
    game.scene.currentBattle.waveIndex = wave;
  });
});
