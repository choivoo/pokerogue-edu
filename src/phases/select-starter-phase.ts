import { coopApi } from "#app/edu/coop/coop-api";
import { startCoopBattle } from "#app/edu/coop/coop-battle";
import { type CoopRunInfo, mergeCoopStarters, parseRunInfo, toCoopStarters } from "#app/edu/coop/coop-run";
import { clearCoopRunRequest, coopRunRequest, startCoopSession } from "#app/edu/coop/coop-session";
import { showCoopWait } from "#app/edu/coop/coop-ui";
import { audioManager } from "#app/global-audio-manager";
import { globalScene } from "#app/global-scene";
import { speciesDataRegistry } from "#app/global-species-data-registry";
import { activeOverrides } from "#app/overrides";
import { Phase } from "#app/phase";
import { SpeciesFormChangeMoveLearnedTrigger } from "#data/form-change-triggers";
import { Gender } from "#data/gender";
import { ChallengeType } from "#enums/challenge-type";
import { UiMode } from "#enums/ui-mode";
import type { PlayerPokemon } from "#field/pokemon";
import { overrideHeldItems, overrideModifiers } from "#modifiers/modifier";
import type { Starter } from "#types/save-data";
import { SaveSlotUiMode } from "#ui/save-slot-select-ui-handler";
import { applyChallenges } from "#utils/challenge-utils";

export class SelectStarterPhase extends Phase {
  public readonly phaseName = "SelectStarterPhase";
  start() {
    super.start();

    audioManager.playBgm("menu");

    // 협동: 두 사람이 각자 스타팅을 고르고, 서버가 준 씨앗으로 같은 판을 만든다
    if (coopRunRequest.room) {
      void this.startCoop(coopRunRequest.room).catch(e => {
        console.error("협동 판 시작 실패", e);
        showCoopWait("협동 판을 시작하지 못했어요. 다시 접속해 주세요.");
      });
      return;
    }

    globalScene.ui.setMode(UiMode.STARTER_SELECT, (starters: Starter[]) => {
      globalScene.ui.clearText();
      globalScene.ui.setMode(UiMode.SAVE_SLOT, SaveSlotUiMode.SAVE, (slotId: number) => {
        // If clicking cancel, back out to title screen
        if (slotId === -1) {
          globalScene.phaseManager.toTitleScreen();
          this.end();
          return;
        }
        globalScene.sessionSlotId = slotId;
        this.initBattle(starters);
      });
    });
  }

  /**
   * Initialize starters before starting the first battle
   * @param starters - Array of {@linkcode Starter}s with which to start the battle
   */
  /**
   * 협동 판 만들기.
   *  1. 내 스타팅을 고른다 (최대 3마리)  2. 서버에 올린다  3. 파트너도 올릴 때까지 기다린다
   *  4. 서버가 정한 씨앗으로 두 사람의 포켓몬을 번갈아 섞어서 한 파티로 만든다  5. 입력 동기화를 켠다
   */
  private async startCoop(room: string): Promise<void> {
    const picked = await this.pickCoopStarters();
    const mine = toCoopStarters(picked, s =>
      globalScene.gameData.getDexAttrLuck(globalScene.gameData.dexData[s.speciesId]?.caughtAttr ?? 0n),
    );
    await coopApi.startersPut(room, mine);

    let info: CoopRunInfo | null = null;
    while (true) {
      info = parseRunInfo(await coopApi.runInfo(room));
      if (info?.ready) {
        break;
      }
      showCoopWait("파트너가 스타팅 포켓몬을 고르고 있어요…");
      await new Promise(r => setTimeout(r, 700));
    }
    showCoopWait(null);

    const merged = mergeCoopStarters(info.starters ?? []);
    // 두 기기가 같은 판이 되도록 씨앗을 맞춘다 (이후의 모든 난수가 같은 순서로 나온다)
    globalScene.setSeed(info.seed);
    globalScene.resetSeed();
    globalScene.coopBattle = true;
    startCoopSession(room);
    globalScene.sessionSlotId = -1;
    clearCoopRunRequest();
    this.initBattle(merged.starters, party => {
      party.forEach((p, i) => {
        p.coopSeat = merged.seats[i];
      });
      startCoopBattle({ room, mySeat: info.mySeat, seats: merged.seats });
    });
  }

  /** 내 스타팅 고르기. 시험용 빌드에서는 미리 정해 둔 목록을 쓸 수 있다. */
  private pickCoopStarters(): Promise<Starter[]> {
    const preset = (window as unknown as { __coopTestStarters?: Starter[] }).__coopTestStarters;
    if (import.meta.env.VITE_COOP_TEST === "1" && preset) {
      return Promise.resolve(preset);
    }
    return new Promise(resolve => {
      globalScene.ui.setMode(UiMode.STARTER_SELECT, (starters: Starter[]) => {
        globalScene.ui.clearText();
        resolve(starters);
      });
    });
  }

  initBattle(starters: Starter[], onPartyBuilt?: (party: PlayerPokemon[]) => void) {
    const party = globalScene.getPlayerParty();
    const loadPokemonAssets: Promise<void>[] = [];
    starters.forEach((starter: Starter, i: number) => {
      if (!i && activeOverrides.STARTER_SPECIES_OVERRIDE) {
        starter.speciesId = activeOverrides.STARTER_SPECIES_OVERRIDE;
      }
      const species = speciesDataRegistry.getSpecies(starter.speciesId);
      let starterFormIndex = starter.formIndex;
      if (
        starter.speciesId in activeOverrides.STARTER_FORM_OVERRIDES
        && activeOverrides.STARTER_FORM_OVERRIDES[starter.speciesId] != null
        && species.forms[activeOverrides.STARTER_FORM_OVERRIDES[starter.speciesId]!]
      ) {
        starterFormIndex = activeOverrides.STARTER_FORM_OVERRIDES[starter.speciesId]!;
      }

      let starterGender =
        species.malePercent === null ? Gender.GENDERLESS : starter.female ? Gender.FEMALE : Gender.MALE;
      if (activeOverrides.GENDER_OVERRIDE !== null) {
        starterGender = activeOverrides.GENDER_OVERRIDE;
      }
      const starterPokemon = globalScene.addPlayerPokemon(
        species,
        globalScene.gameMode.getStartingLevel(),
        starter.abilityIndex,
        starterFormIndex,
        starterGender,
        starter.shiny,
        starter.variant,
        starter.ivs,
        starter.nature,
      );
      if (starter.moveset) {
        starterPokemon.tryPopulateMoveset(starter.moveset);
      }
      if (starter.passive) {
        starterPokemon.passive = true;
      }
      // 협동에서는 두 기기의 도감이 달라서 행운이 어긋나지 않도록, 고른 사람이 계산한 값을 쓴다
      starterPokemon.luck =
        starter.luck ?? globalScene.gameData.getDexAttrLuck(globalScene.gameData.dexData[species.speciesId].caughtAttr);
      if (starter.pokerus) {
        starterPokemon.pokerus = true;
      }

      if (starter.nickname) {
        starterPokemon.nickname = starter.nickname;
      }

      if (starter.teraType == null) {
        starterPokemon.teraType = starterPokemon.species.type1;
      } else {
        starterPokemon.teraType = starter.teraType;
      }

      if (globalScene.gameMode.isSplicedOnly || activeOverrides.STARTER_FUSION_OVERRIDE) {
        starterPokemon.generateFusionSpecies(true);
      }
      starterPokemon.setVisible(false);
      const chalApplied = applyChallenges(ChallengeType.STARTER_MODIFY, starterPokemon);
      party.push(starterPokemon);
      if (chalApplied) {
        // If any challenges modified the starter, it should update
        loadPokemonAssets.push(starterPokemon.updateInfo());
      }
      loadPokemonAssets.push(starterPokemon.loadAssets());
    });
    overrideModifiers();
    overrideHeldItems(party[0]);
    Promise.all(loadPokemonAssets).then(() => {
      onPartyBuilt?.(globalScene.getPlayerParty());
      audioManager.playBgm(undefined, true);
      if (globalScene.gameMode.isClassic) {
        globalScene.gameData.gameStats.classicSessionsPlayed++;
      } else {
        globalScene.gameData.gameStats.endlessSessionsPlayed++;
      }
      globalScene.newBattle();
      globalScene.arena.init();
      globalScene.sessionPlayTime = 0;
      globalScene.lastSavePlayTime = 0;
      // Ensures Keldeo (or any future Pokemon that have this type of form change) starts in the correct form
      globalScene.getPlayerParty().forEach(p => {
        globalScene.triggerPokemonFormChange(p, SpeciesFormChangeMoveLearnedTrigger);
      });
      this.end();
    });
  }
}
