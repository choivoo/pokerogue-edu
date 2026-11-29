/**
 * 협동 플레이의 규칙 (화면·서버와 상관없는 순수 함수).
 *
 * 문제 관문
 *  - 최소 한 명은 문제를 풀어야 한다. 둘 다 쉬면 진행할 수 없다.
 *  - 한 명만 풀면 보상 ×1.0, 두 명이 모두 풀어서 맞히면 ×2.0.
 * 보상
 *  - 돈·몬스터볼·룰렛 횟수는 배율만큼 늘린다.
 *  - 하나뿐인 아이템, 포켓몬을 골라야 하는 아이템, 고르기 보상은 수량을 곱하지 않고 "보상 한 번 더"로 바꿔 준다.
 */
import type { RewardDef } from "#app/math/math-rewards";

export type GateChoice = "solve" | "rest";

/** 두 사람의 선택으로 보상 배율을 구한다. 아직 둘 다 정하지 않았거나, 둘 다 쉬면 null. */
export function gateMultiplier(a: GateChoice | null, b: GateChoice | null): 1 | 2 | null {
  if (!a || !b) {
    return null;
  }
  if (a === "rest" && b === "rest") {
    return null;
  }
  return a === "solve" && b === "solve" ? 2 : 1;
}

/** 내가 이 선택을 해도 되는지 (둘 다 쉬는 것은 막는다) */
export function canChoose(mine: GateChoice, partner: GateChoice | null): { ok: boolean; reason?: string } {
  if (mine === "rest" && partner === "rest") {
    return { ok: false, reason: "다음 층으로 가려면 최소 한 명의 플레이어가 문제를 풀어야 합니다." };
  }
  return { ok: true };
}

/** 선택 화면에서 보여 줄 예상 배율 (내 선택과 파트너가 이미 정한 선택 기준) */
export function previewMultiplier(mine: GateChoice | null, partner: GateChoice | null): 1 | 2 | null {
  return gateMultiplier(mine, partner);
}

/** 보상 하나를 배율에 맞게 늘린 것 */
export function scaleReward(def: RewardDef, multiplier: number): RewardDef {
  const m = Math.max(1, Math.floor(multiplier));
  if (m === 1) {
    return def;
  }
  switch (def.kind) {
    case "money":
      return { ...def, multiplier: def.multiplier * m };
    case "balls":
      return { ...def, count: def.count * m };
    case "roulette":
      return { ...def, spins: def.spins * m };
    default:
      return def;
  }
}

/**
 * 수량을 곱할 수 없는 보상(하나뿐인 아이템, 포켓몬을 골라야 하는 아이템, 고르기)은
 * 배율 대신 "보상 한 번 더"를 몇 번 줄지 돌려준다.
 */
export function extraChances(def: RewardDef, multiplier: number): number {
  const m = Math.max(1, Math.floor(multiplier));
  return def.kind === "item" || def.kind === "shop" ? m - 1 : 0;
}

/** 문자열 씨앗 → 난수 함수. 서버가 사람마다 따로 준 씨앗으로 서로 다른 문제를 만든다. */
export function seededRng(seed: string): () => number {
  // 문자열을 32비트 수로 섞은 뒤 mulberry32 로 난수를 만든다
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 방 코드를 입력받았을 때 정리 (공백 제거, 대문자). 모양이 맞지 않으면 null */
export function normalizeRoomCode(raw: string): string | null {
  const code = raw.replace(/\s+/g, "").toUpperCase();
  return /^[A-HJ-NP-Z2-9]{6}$/.test(code) ? code : null;
}
