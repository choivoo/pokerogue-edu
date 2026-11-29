/**
 * 협동 판 시작: 두 사람이 각자 고른 스타팅 포켓몬을 모아 같은 판을 만든다.
 *
 *  - 파티는 [1번 첫째, 2번 첫째, 1번 둘째, 2번 둘째, …] 순서로 섞는다.
 *    (게임은 파티의 앞 두 마리가 필드에 나오므로, 필드의 왼쪽은 1번, 오른쪽은 2번 포켓몬이 된다)
 *  - 한 사람이 가져올 수 있는 포켓몬은 최대 3마리 (둘이 합쳐 6마리 = 파티 최대 크기)
 *  - 두 기기가 같은 판을 만들려면 씨앗도 같아야 하므로 서버가 정한 씨앗을 쓴다.
 */
import type { Seat } from "#app/edu/coop/coop-input-sync";
import type { Starter } from "#types/save-data";

/** 한 사람이 협동에 가져올 수 있는 스타팅 수 */
export const COOP_STARTERS_PER_PLAYER = 3;

/** 서버에 올릴 수 있는 모양 (숫자 · 글자 · 참거짓 · 배열만) */
export type CoopStarter = Starter & { luck: number };

/** 고른 스타팅을 서버에 올릴 모양으로 바꾼다 (최대 3마리, 이 기기의 도감으로 행운을 계산해서 같이 보낸다) */
export function toCoopStarters(starters: readonly Starter[], luckOf: (s: Starter) => number): CoopStarter[] {
  return starters.slice(0, COOP_STARTERS_PER_PLAYER).map(s => ({
    ...s,
    moveset: s.moveset ? [...s.moveset] : undefined,
    ivs: [...s.ivs],
    luck: Math.max(0, Math.round(luckOf(s))),
  })) as CoopStarter[];
}

export interface CoopRunInfo {
  seed: string;
  mySeat: Seat;
  ready: boolean;
  starters: { seat: Seat; starters: CoopStarter[] }[] | null;
}

/** 두 사람의 스타팅을 번갈아 섞는다. seats 는 섞인 파티의 각 포켓몬을 누가 가졌는지. */
export function mergeCoopStarters(bySeat: readonly { seat: Seat; starters: readonly CoopStarter[] }[]): {
  starters: CoopStarter[];
  seats: Seat[];
} {
  const sorted = [...bySeat].sort((a, b) => a.seat - b.seat);
  const out: CoopStarter[] = [];
  const seats: Seat[] = [];
  const most = Math.max(0, ...sorted.map(s => s.starters.length));
  for (let i = 0; i < most; i++) {
    for (const s of sorted) {
      const st = s.starters[i];
      if (st) {
        out.push(st);
        seats.push(s.seat);
      }
    }
  }
  return { starters: out, seats };
}

/** 칸 번호(0=왼쪽, 1=오른쪽)를 조작하는 사람 */
export function seatOfFieldSlot(slot: number): Seat {
  return slot === 0 ? 1 : 2;
}

/** 파티 안에서 내 포켓몬만 골라 낸 번호들 */
export function partyIndexesOf(seats: readonly Seat[], seat: Seat): number[] {
  return seats.flatMap((s, i) => (s === seat ? [i] : []));
}

/** 판 정보 모양 검사 (서버가 보낸 값을 그대로 믿지 않는다) */
export function parseRunInfo(raw: unknown): CoopRunInfo | null {
  const r = raw as {
    ok?: boolean;
    seed?: unknown;
    mySeat?: unknown;
    ready?: unknown;
    starters?: { seat?: unknown; starters?: unknown }[] | null;
  } | null;
  if (!r?.ok || typeof r.seed !== "string" || r.seed.length < 8 || (r.mySeat !== 1 && r.mySeat !== 2)) {
    return null;
  }
  let starters: CoopRunInfo["starters"] = null;
  if (r.ready === true && Array.isArray(r.starters)) {
    const parsed: NonNullable<CoopRunInfo["starters"]> = [];
    for (const e of r.starters) {
      if ((e.seat !== 1 && e.seat !== 2) || !Array.isArray(e.starters) || e.starters.length === 0) {
        return null;
      }
      const list = (e.starters as CoopStarter[]).slice(0, COOP_STARTERS_PER_PLAYER);
      for (const s of list) {
        if (typeof s?.speciesId !== "number" || !Array.isArray(s.ivs)) {
          return null;
        }
      }
      parsed.push({ seat: e.seat, starters: list });
    }
    if (parsed.length !== 2) {
      return null;
    }
    starters = parsed;
  }
  return { seed: r.seed, mySeat: r.mySeat, ready: r.ready === true, starters };
}
