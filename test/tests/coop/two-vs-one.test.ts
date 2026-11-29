/**
 * 협동 배틀 엔진: 아군은 항상 두 칸, 적은 원래 규칙(싱글=1마리, 더블=2마리)을 그대로 따른다.
 * 협동이 꺼져 있으면(기본) 기존 배틀과 똑같이 동작해야 한다 (원본 테스트가 보증).
 */
import { AbilityId } from "#enums/ability-id";
import { BattleType } from "#enums/battle-type";
import { BattlerIndex } from "#enums/battler-index";
import { FieldPosition } from "#enums/field-position";
import { MoveId } from "#enums/move-id";
import { SpeciesId } from "#enums/species-id";
import { TrainerType } from "#enums/trainer-type";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

describe("협동 배틀 엔진: 아군 2칸", () => {
  let phaserGame: Phaser.Game;
  let game: GameManager;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(() => {
    game = new GameManager(phaserGame);
    game.scene.coopBattle = true;
    game.override
      .enemyAbility(AbilityId.BALL_FETCH)
      .ability(AbilityId.BALL_FETCH)
      .enemyMoveset(MoveId.SPLASH)
      .enemySpecies(SpeciesId.MAGIKARP)
      .startingLevel(100);
  });

  afterEach(() => {
    game.scene.coopBattle = false;
  });

  it("싱글 배틀 구간: 아군 2칸 · 적 1마리 (2 대 1)", async () => {
    game.override.battleStyle("single");
    await game.classicMode.startBattle(SpeciesId.BULBASAUR, SpeciesId.CHARIZARD);

    const battle = game.scene.currentBattle;
    expect(battle.double).toBe(true);
    expect(battle.enemyDouble).toBe(false);
    expect(game.scene.getPlayerField()).toHaveLength(2);
    expect(game.scene.getEnemyField()).toHaveLength(1);
    expect(game.scene.getEnemyParty()).toHaveLength(1); // 적을 복제하지 않는다
    expect(game.scene.getPlayerField().map(p => p.species.speciesId)).toEqual([
      SpeciesId.BULBASAUR,
      SpeciesId.CHARIZARD,
    ]);
  });

  it("더블 배틀 구간: 아군 2칸 · 적 2마리 (2 대 2)", async () => {
    game.override.battleStyle("double");
    await game.classicMode.startBattle(SpeciesId.BULBASAUR, SpeciesId.CHARIZARD);

    const battle = game.scene.currentBattle;
    expect(battle.double).toBe(true);
    expect(battle.enemyDouble).toBe(true);
    expect(game.scene.getPlayerField()).toHaveLength(2);
    expect(game.scene.getEnemyField()).toHaveLength(2);
    expect(game.scene.getEnemyParty()).toHaveLength(2);
  });

  it("2 대 1 에서 적은 가운데에, 아군은 왼쪽·오른쪽에 선다", async () => {
    game.override.battleStyle("single");
    await game.classicMode.startBattle(SpeciesId.BULBASAUR, SpeciesId.CHARIZARD);
    const [p1, p2] = game.scene.getPlayerField();
    expect(p1.fieldPosition).toBe(FieldPosition.LEFT);
    expect(p2.fieldPosition).toBe(FieldPosition.RIGHT);
    expect(game.scene.getEnemyField()[0].fieldPosition).toBe(FieldPosition.CENTER);
  });

  it("2 대 1: 두 아군이 각자 기술을 골라 한 턴에 같이 적을 공격하고, 적이 쓰러지면 배틀이 끝난다", async () => {
    game.override.battleStyle("single").enemyLevel(5);
    await game.classicMode.startBattle(SpeciesId.BULBASAUR, SpeciesId.CHARIZARD);
    const [p1, p2] = game.scene.getPlayerField();
    const enemy = game.scene.getEnemyField()[0];

    game.move.use(MoveId.TACKLE, 0, BattlerIndex.ENEMY);
    game.move.use(MoveId.EMBER, 1, BattlerIndex.ENEMY);
    await game.toEndOfTurn();

    expect(p1.getMoveHistory().map(m => m.move)).toContain(MoveId.TACKLE);
    expect(p2.getMoveHistory().map(m => m.move)).toContain(MoveId.EMBER);
    expect(enemy.isFainted()).toBe(true);
  });

  it("2 대 1: 적은 두 아군 중 하나를 목표로 공격한다", async () => {
    game.override.battleStyle("single").enemyMoveset(MoveId.TACKLE).enemySpecies(SpeciesId.MAGIKARP);
    await game.classicMode.startBattle(SpeciesId.BULBASAUR, SpeciesId.CHARIZARD);
    game.move.use(MoveId.SPLASH, 0);
    game.move.use(MoveId.SPLASH, 1);
    await game.toEndOfTurn();
    const hurt = game.scene.getPlayerField().filter(p => p.hp < p.getMaxHp());
    expect(hurt.length).toBe(1);
  });

  it("2 대 1 트레이너 배틀: 트레이너는 한 번에 한 마리씩만 내보낸다", async () => {
    game.override
      .battleStyle("single")
      .startingWave(8)
      .battleType(BattleType.TRAINER)
      .randomTrainer({ trainerType: TrainerType.YOUNGSTER });
    await game.classicMode.startBattle(SpeciesId.BULBASAUR, SpeciesId.CHARIZARD);

    const battle = game.scene.currentBattle;
    expect(battle.battleType).toBe(BattleType.TRAINER);
    expect(battle.enemyDouble).toBe(false);
    expect(game.scene.getPlayerField()).toHaveLength(2);
    expect(game.scene.getEnemyField()).toHaveLength(1);
    expect(game.scene.getEnemyParty().length).toBeGreaterThan(1); // 뒤에서 기다리는 포켓몬
  });

  it("협동이 꺼져 있으면(기본) 기존 싱글 배틀은 1 대 1", async () => {
    game.scene.coopBattle = false;
    game.override.battleStyle("single");
    await game.classicMode.startBattle(SpeciesId.BULBASAUR, SpeciesId.CHARIZARD);
    expect(game.scene.currentBattle.double).toBe(false);
    expect(game.scene.currentBattle.enemyDouble).toBe(false);
    expect(game.scene.getPlayerField()).toHaveLength(1);
  });
});
