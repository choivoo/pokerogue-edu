import { coopDecision, coopRewardOwner, getCoopBattle } from "#app/edu/coop/coop-battle";
import { extraChances, scaleReward, seededRng } from "#app/edu/coop/coop-rules";
import { showCoopWait } from "#app/edu/coop/coop-ui";
import { eventBuff } from "#app/edu/event/client";
import { audioManager } from "#app/global-audio-manager";
import { globalScene } from "#app/global-scene";
import { type RewardCard, type RewardMode, showRewardScreen } from "#app/math/math-reward-ui";
import { createRewardModifierType, drawRewards, isRewardUsable, type RewardDef } from "#app/math/math-rewards";
import { type MathLang, toMathLang, ui } from "#app/math/math-text";
import { getPokeballName } from "#data/pokeball";
import { ModifierTier } from "#enums/modifier-tier";
import { PokeballType } from "#enums/pokeball";
import { AddPokeballModifierType, ModifierTypeOption, PokemonModifierType } from "#modifiers/modifier-type";
import { BattlePhase } from "#phases/battle-phase";
import i18next from "i18next";

/** 보상 화면 함수 (테스트에서 바꿔 끼울 수 있도록 객체로 둔다) */
export const mathRewardHooks = { show: showRewardScreen };

/** 협동 보상 정보 (받는 사람 · 보상 이름 · 판 씨앗) */
export interface CoopRewardInfo {
  owner: 1 | 2;
  key: string;
  seed: string;
}

const BALL_ICONS: Record<number, string> = {
  [PokeballType.POKEBALL]: "pb",
  [PokeballType.GREAT_BALL]: "gb",
  [PokeballType.ULTRA_BALL]: "ub",
  [PokeballType.ROGUE_BALL]: "rb",
  [PokeballType.MASTER_BALL]: "mb",
};

const iconUrl = (icon: string) => `./images/items/${icon}.png`;

/** 이벤트 학습 보상 배율: 협동 배율까지 합쳐 4배를 넘지 않게 한다 */
export function eventLearnMultiplier(multiplier: number): number {
  return Math.min(multiplier * eventBuff("learn"), Math.max(multiplier, 4));
}

function moneyAmount(multiplier: number): number {
  try {
    return globalScene.getWaveMoneyAmount(eventLearnMultiplier(multiplier));
  } catch {
    return 100 * eventLearnMultiplier(multiplier);
  }
}

/** 보상 정의 → 화면에 보여줄 카드 */
export function rewardToCard(def: RewardDef, lang: MathLang): RewardCard {
  const party = globalScene.getPlayerParty();
  switch (def.kind) {
    case "item": {
      const type = createRewardModifierType(def, party);
      let description = "";
      try {
        description = type?.getDescription() ?? "";
      } catch {
        // 설명을 만들 수 없는 아이템은 이름만 보여준다
      }
      return {
        name: type?.name ?? def.key,
        description,
        icon: iconUrl(type?.iconImage ?? "unknown"),
        rarity: def.rarity,
      };
    }
    case "balls":
      return {
        name: ui(lang, "rewardBalls", { ball: getPokeballName(def.ball), n: def.count }),
        description: ui(lang, "rewardBallsDesc"),
        icon: iconUrl(BALL_ICONS[def.ball] ?? "pb"),
        rarity: def.rarity,
      };
    case "money":
      return {
        name: ui(lang, "rewardMoney", { amount: moneyAmount(def.multiplier).toLocaleString() }),
        description: ui(lang, "rewardMoneyDesc"),
        icon: iconUrl(def.multiplier >= 10 ? "relic_gold" : def.multiplier >= 3 ? "big_nugget" : "nugget"),
        rarity: def.rarity,
      };
    case "shop":
      return {
        name: ui(lang, "rewardShop", { n: def.tiers.length }),
        description: ui(lang, "rewardShopDesc", { tiers: def.tiers.map(t => ui(lang, `rarity${t}`)).join("·") }),
        icon: iconUrl("coupon"),
        rarity: def.rarity,
      };
    case "roulette":
      return def.jackpot
        ? {
            name: ui(lang, "rewardJackpot"),
            description: ui(lang, "rewardJackpotDesc"),
            icon: iconUrl("golden_mystic_ticket"),
            rarity: def.rarity,
          }
        : {
            name: ui(lang, "rewardRoulette", { n: def.spins }),
            description: ui(lang, "rewardRouletteDesc", { n: def.spins }),
            icon: iconUrl("mystic_ticket"),
            rarity: def.rarity,
          };
  }
}

/**
 * 수학 관문 보상 단계: 보상 화면(룰렛·보물 상자·고르기)을 띄우고, 받은 보상을 원본 시스템으로 지급한다.
 * - 포켓몬에게 주는 아이템(기술머신, 민트, 지닌 도구 등): 원본 아이템 고르기 화면에서 받을 포켓몬을 고른다
 * - 바로 쓰는 아이템·몬스터볼·돈: 바로 지급
 * - 아이템 선택 찬스: 원본 아이템 고르기 화면을 한 번 더 연다
 * - 룰렛권: 룰렛을 더 돌린다
 */
export class MathRewardPhase extends BattlePhase {
  public readonly phaseName = "MathRewardPhase";
  private readonly mode: RewardMode;
  private readonly luck: number;
  private readonly fixed: RewardDef[] | undefined;
  /** 협동 보상 배율 (싱글플레이는 1) */
  private readonly coopMultiplier: number;
  /**
   * 협동: 이 보상을 받는 사람(owner)과 이 보상을 구별하는 이름(key), 판 씨앗(seed).
   * 두 기기가 같은 보상 목록과 같은 결과를 얻도록 씨앗으로 뽑고, 직접 고르는 값은 owner 가 정해서 상대에게 전달한다.
   */
  private readonly coop: CoopRewardInfo | undefined;
  private coopChildren = 0;

  /**
   * @param mode - 보상 화면 종류
   * @param luck - 행운 (좋은 등급이 잘 나옴)
   * @param fixed - 뽑는 대신 이 보상들을 보여준다 (테스트용)
   * @param coopMultiplier - 협동 보상 배율. 2 이면 받는 보상이 2배(수량을 곱할 수 없는 보상은 한 번 더)
   */
  constructor(mode: RewardMode, luck = 0, fixed?: RewardDef[], coopMultiplier = 1, coop?: CoopRewardInfo) {
    super();
    this.mode = mode;
    this.luck = luck;
    this.fixed = fixed;
    this.coopMultiplier = coopMultiplier;
    this.coop = coop;
  }

  /** 협동: 이 보상에서 이어서 생기는 보상(룰렛 추가 횟수 등)의 정보. 같은 순서로 같은 이름이 붙는다. */
  private childCoop(): CoopRewardInfo | undefined {
    return this.coop ? { ...this.coop, key: `${this.coop.key}.${++this.coopChildren}` } : undefined;
  }

  public override start(): void {
    super.start();

    const party = globalScene.getPlayerParty();
    const wave = globalScene.currentBattle?.waveIndex ?? 1;
    const lang = toMathLang(i18next.resolvedLanguage);
    const isWheel = this.mode === "roulette" || this.mode === "jackpot";
    const defs =
      this.fixed
      ?? drawRewards(isWheel ? 8 : 3, {
        wave,
        luck: this.luck + (eventBuff("luck") - 1),
        minRarity: this.mode === "jackpot" ? ModifierTier.ULTRA : ModifierTier.COMMON,
        usable: d => isRewardUsable(d, party),
        // 협동: 두 기기가 같은 목록을 뽑도록 씨앗으로 뽑는다
        ...(this.coop ? { rng: seededRng(`${this.coop.seed}:${this.coop.key}:draw`) } : {}),
      });
    if (defs.length === 0) {
      this.end();
      return;
    }

    if (this.coop) {
      void this.startCoop(defs, lang);
      return;
    }

    mathRewardHooks
      .show({
        mode: this.mode,
        cards: defs.map(d => rewardToCard(d, lang)),
        lang,
        playSound: key => {
          try {
            switch (key) {
              case "select":
              case "tick":
                audioManager.playSound("ui/select");
                break;
              case "spin":
                audioManager.playSound("ui/menu_open");
                break;
              case "open":
                audioManager.playSound("se/pb_rel");
                break;
              case "win":
                audioManager.playSound("se/item_fanfare");
                break;
            }
          } catch {
            // 소리 재생 실패는 무시
          }
        },
      })
      .then(index => this.grant(defs[index] ?? defs[0], lang));
  }

  /**
   * 협동 보상: 룰렛은 씨앗으로 결과가 정해지고(받는 사람 화면에서만 돌아간다),
   * 보물 상자 · 보상 고르기는 받는 사람이 고른 번호를 상대에게 전달한다. 두 기기가 같은 보상을 똑같이 받는다.
   */
  private async startCoop(defs: RewardDef[], lang: MathLang): Promise<void> {
    const { owner, key, seed } = this.coop as CoopRewardInfo;
    const mySeat = getCoopBattle()?.mySeat ?? owner;
    const isWheel = this.mode === "roulette" || this.mode === "jackpot";
    coopRewardOwner.seat = owner;
    const spinSeed = `${seed}:${key}:spin`;
    const showForMe = () =>
      mathRewardHooks.show({
        mode: this.mode,
        cards: defs.map(d => rewardToCard(d, lang)),
        lang,
        rng: seededRng(spinSeed),
        playSound: key2 => {
          try {
            if (key2 === "select" || key2 === "tick") {
              audioManager.playSound("ui/select");
            } else if (key2 === "spin") {
              audioManager.playSound("ui/menu_open");
            } else if (key2 === "open") {
              audioManager.playSound("se/pb_rel");
            } else if (key2 === "win") {
              audioManager.playSound("se/item_fanfare");
            }
          } catch {
            // 소리 재생 실패는 무시
          }
        },
      });
    let index: number;
    if (isWheel) {
      // 룰렛: 결과는 씨앗으로 이미 정해져 있다. 받는 사람만 룰렛이 돌아가는 모습을 본다.
      const target = Math.floor(seededRng(spinSeed)() * defs.length);
      if (owner === mySeat) {
        await showForMe();
      }
      index = target;
    } else {
      if (owner !== mySeat) {
        showCoopWait("파트너가 보상을 고르고 있어요…");
      }
      index = await coopDecision(`rw:${key}`, owner, showForMe);
      showCoopWait(null);
    }
    this.grant(defs[index] ?? defs[0], lang);
  }

  /** 보상 지급 */
  private grant(picked: RewardDef, lang: MathLang): void {
    const pm = globalScene.phaseManager;
    const def = scaleReward(picked, this.coopMultiplier);
    // 수량을 곱할 수 없는 보상은 "보상 고르기"를 한 번 더 준다
    for (let i = 0; i < extraChances(picked, this.coopMultiplier); i++) {
      pm.unshiftNew("MathRewardPhase", "choice", this.luck, undefined, 1, this.childCoop());
    }
    switch (def.kind) {
      case "item": {
        const type = createRewardModifierType(def, globalScene.getPlayerParty());
        if (!type) {
          this.end();
          return;
        }
        if (type instanceof PokemonModifierType) {
          // 받을 포켓몬을 원본 아이템 고르기 화면에서 고른다
          pm.unshiftNew("SelectModifierPhase", 0, undefined, {
            guaranteedModifierTypeOptions: [new ModifierTypeOption(type, 0, 0)],
            fillRemaining: false,
            rerollMultiplier: -1,
          });
          this.end();
          return;
        }
        globalScene.addModifier(type.newModifier());
        this.announce(i18next.t("battle:rewardGain", { modifierName: type.name }));
        return;
      }
      case "balls": {
        const type = new AddPokeballModifierType(BALL_ICONS[def.ball] ?? "pb", def.ball, def.count);
        globalScene.addModifier(type.newModifier());
        this.announce(ui(lang, "gotBalls", { ball: getPokeballName(def.ball), n: def.count }));
        return;
      }
      case "money": {
        const amount = moneyAmount(def.multiplier);
        globalScene.addMoney(amount);
        this.announce(ui(lang, "gotMoney", { amount: amount.toLocaleString() }));
        return;
      }
      case "shop":
        pm.unshiftNew("SelectModifierPhase", 0, undefined, {
          guaranteedModifierTiers: def.tiers,
          fillRemaining: false,
        });
        this.end();
        return;
      case "roulette":
        for (let i = 0; i < def.spins; i++) {
          pm.unshiftNew(
            "MathRewardPhase",
            def.jackpot ? "jackpot" : "roulette",
            this.luck,
            undefined,
            1,
            this.childCoop(),
          );
        }
        this.end();
        return;
    }
  }

  private announce(text: string): void {
    audioManager.playSound("se/item_fanfare");
    globalScene.ui.showText(text, null, () => this.end(), null, true);
  }
}
