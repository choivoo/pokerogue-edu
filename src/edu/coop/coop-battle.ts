/**
 * 협동 배틀의 게임 연결: 입력 동기화(`coop-input-sync`)를 실제 게임 화면에 붙인다.
 *
 *  - 필드의 왼쪽 포켓몬은 1번, 오른쪽 포켓몬은 2번이 조작한다. (명령 · 목표 선택 · 교체)
 *  - 그 밖의 결정(상점, 바이옴 선택 등)은 방장(1번)이 조작하고, 2번은 같은 화면을 함께 본다.
 *  - 글자를 넘기는 화면처럼 결정이 없는 곳은 각자 자유롭게 진행한다.
 */
import { coopApi } from "#app/edu/coop/coop-api";
import {
  CoopInputSync,
  type InputTransport,
  type Seat,
  type SyncContext,
  type SyncedInput,
} from "#app/edu/coop/coop-input-sync";
import { seatOfFieldSlot } from "#app/edu/coop/coop-run";
import { inputFilterHolder } from "#app/edu/coop/input-filter";
import { globalScene } from "#app/global-scene";
import type { Button } from "#enums/buttons";
import { UiMode } from "#enums/ui-mode";

/** 결정이 필요 없는 화면 (각자 자유롭게 진행) */
const FREE_MODES = new Set<number>([UiMode.MESSAGE, UiMode.LOADING, UiMode.TITLE]);

/** 칸 번호(0=왼쪽, 1=오른쪽)에 따라 조작하는 사람이 정해지는 게임 단계 */
const SLOT_PHASES = new Set(["CommandPhase", "SelectTargetPhase", "SwitchPhase", "CheckSwitchPhase"]);

export interface CoopBattleSession {
  room: string;
  mySeat: Seat;
  /** 파티의 각 포켓몬을 누가 가졌는지 (파티 순서대로) */
  seats: Seat[];
  sync: CoopInputSync;
  stop: () => void;
}

let current: CoopBattleSession | null = null;

export function getCoopBattle(): CoopBattleSession | null {
  return current;
}

/** 파티에서 칸 번호의 포켓몬 주인. 주인이 정해지지 않았으면 칸 번호로 정한다. */
export function seatOfSlot(slot: number): Seat {
  const owner = globalScene.getPlayerParty()[slot]?.coopSeat;
  return owner ?? seatOfFieldSlot(slot);
}

/** 주인이 없는 포켓몬(잡았거나 새로 얻은 것)에게 주인을 정해 준다. 적은 쪽에 한 마리씩 번갈아 준다. */
export function ensureCoopSeats(): void {
  if (!globalScene.coopBattle) {
    return;
  }
  const party = globalScene.getPlayerParty();
  let one = party.filter(p => p.coopSeat === 1).length;
  let two = party.filter(p => p.coopSeat === 2).length;
  for (const p of party) {
    if (p.coopSeat === undefined) {
      if (one <= two) {
        p.coopSeat = 1;
        one++;
      } else {
        p.coopSeat = 2;
        two++;
      }
    }
  }
}

/**
 * 결정마다 누가 조작하는지:
 *  - 칸이 정해진 결정(명령 · 목표 · 교체 · 교체 물음): 그 칸에 있는 포켓몬의 주인
 *  - 특정 포켓몬에 관한 결정(기술 배우기 · 진화 등): 그 포켓몬의 주인
 *  - 그 밖의 공동 결정(상점, 바이옴 고르기 등): 층마다 번갈아 (홀수 층은 1번, 짝수 층은 2번)
 */
export function controllerSeatFor(phase: unknown): Seat {
  const p = phase as { phaseName?: string; fieldIndex?: number; partyMemberIndex?: number } | undefined;
  const name = p?.phaseName ?? "";
  if (SLOT_PHASES.has(name) && typeof p?.fieldIndex === "number") {
    return seatOfSlot(p.fieldIndex);
  }
  if (typeof p?.partyMemberIndex === "number") {
    const owner = globalScene.getPlayerParty()[p.partyMemberIndex]?.coopSeat;
    if (owner) {
      return owner;
    }
  }
  // 보상으로 열린 화면은 보상을 받는 사람이 조작한다
  if (coopRewardOwner.seat) {
    return coopRewardOwner.seat;
  }
  const wave = globalScene.currentBattle?.waveIndex ?? 1;
  return wave % 2 === 1 ? 1 : 2;
}

/** 지금 게임 화면의 모습: 화면 종류 · 게임 단계(칸) · 조작하는 사람 */
export function coopContext(): SyncContext {
  const mode = globalScene.ui.mode;
  const phase = globalScene.phaseManager.getCurrentPhase();
  const name = phase?.phaseName ?? "";
  const slot = (phase as unknown as { fieldIndex?: number } | undefined)?.fieldIndex;
  const phaseKey = SLOT_PHASES.has(name) && typeof slot === "number" ? `${name}:${slot}` : name;
  ensureCoopSeats();
  const controllerSeat: Seat | null = FREE_MODES.has(mode) ? null : controllerSeatFor(phase);
  return { mode, phase: phaseKey, controllerSeat };
}

/**
 * 파티 화면에서 교체할 포켓몬을 고를 때: 지금 조작하는 사람의 포켓몬만 고를 수 있다.
 * @returns 고를 수 없는 이유 (고를 수 있으면 null)
 */
export function coopPartyPickBlocked(pokemon: { coopSeat?: Seat }): string | null {
  if (!globalScene.coopBattle) {
    return null;
  }
  ensureCoopSeats();
  const seat = controllerSeatFor(globalScene.phaseManager.getCurrentPhase());
  return pokemon.coopSeat === seat ? null : "상대 플레이어의 포켓몬이에요.";
}

/** 마지막으로 몬스터볼을 던진 사람 (잡은 포켓몬은 그 사람 것이 된다) */
export const coopCatcher: { seat: Seat } = { seat: 1 };

/** 서버에 입력을 올리고 받아오는 통로 */
export function makeInputTransport(room: string, api: Pick<typeof coopApi, "inputs"> = coopApi): InputTransport {
  return {
    put: input => api.inputs.put(room, input),
    get: async after => (await api.inputs.get(room, after)) as SyncedInput[],
  };
}

/** 협동 배틀 시작: 입력 가로채기와 주기적인 입력 받아오기를 켠다 */
export function startCoopBattle(opts: {
  room: string;
  mySeat: Seat;
  seats: Seat[];
  transport?: InputTransport;
  pollMs?: number;
  onDesync?: (msg: string) => void;
}): CoopBattleSession {
  stopCoopBattle();
  const sync = new CoopInputSync({
    mySeat: opts.mySeat,
    transport: opts.transport ?? makeInputTransport(opts.room),
    getContext: coopContext,
    applyInput: b => globalScene.ui.processInputRaw(b as Button),
    onDesync: info => {
      console.warn("협동 화면이 어긋났어요", info);
      opts.onDesync?.("두 화면이 어긋났어요. 협동 이어하기로 다시 들어와 주세요.");
    },
    onError: e => console.warn("협동 입력 전송 문제", e),
  });
  const timer = setInterval(() => {
    void sync.poll();
  }, opts.pollMs ?? 250);
  // 화면이 그려질 때마다 상대 입력을 적용한다
  const tick = () => {
    sync.tick();
  };
  const frame = setInterval(tick, 50);
  inputFilterHolder.filter = button => sync.processLocal(button);
  globalScene.coopBattle = true;
  const session: CoopBattleSession = {
    room: opts.room,
    mySeat: opts.mySeat,
    seats: opts.seats,
    sync,
    stop: () => {
      clearInterval(timer);
      clearInterval(frame);
      inputFilterHolder.filter = null;
    },
  };
  current = session;
  // 시험용 빌드에서만: 두 기기의 상태를 비교할 수 있게 현재 모습을 내보낸다
  if (import.meta.env.VITE_COOP_TEST === "1") {
    (window as unknown as { __coopDebug?: () => unknown }).__coopDebug = () => {
      const b = globalScene.currentBattle;
      const mon = (p: { name: string; hp: number; level: number; isFainted: () => boolean }) => ({
        n: p.name,
        hp: p.hp,
        lv: p.level,
        fainted: p.isFainted(),
      });
      return {
        ctx: coopContext(),
        stats: sync.stats,
        desynced: sync.isDesynced,
        pending: sync.pendingRemote,
        wave: b?.waveIndex ?? 0,
        turn: b?.turn ?? 0,
        double: b?.double,
        enemyDouble: b?.enemyDouble,
        seed: globalScene.seed,
        money: globalScene.money,
        party: globalScene.getPlayerParty().map(p => ({ ...mon(p), seat: p.coopSeat })),
        field: globalScene.getPlayerField().map(p => ({ ...mon(p), seat: p.coopSeat })),
        enemy: globalScene.getEnemyField().map(mon),
      };
    };
  }
  return session;
}

export function stopCoopBattle(): void {
  current?.stop();
  current = null;
  inputFilterHolder.filter = null;
  try {
    globalScene.coopBattle = false;
  } catch {
    // 게임이 아직 없으면 할 일이 없다
  }
}

/** 지금 층의 체크포인트를 서버에 올린다 (실패해도 게임은 계속된다) */
export function uploadCoopCheckpoint(wave: number): void {
  const session = current;
  if (!session) {
    return;
  }
  try {
    const data = globalScene.gameData.serializeCoopCheckpoint();
    void coopApi.checkpoint.put(session.room, wave, data).catch(e => console.warn("협동 체크포인트 저장 실패", e));
  } catch (e) {
    console.warn("협동 체크포인트 만들기 실패", e);
  }
}

/** 판이 끝났을 때(전멸 · 200층 클리어) 서버에 알리고 입력 동기화를 멈춘다 */
export async function finishCoopBattle(victory: boolean): Promise<void> {
  const session = current;
  stopCoopBattle();
  if (session) {
    try {
      await coopApi.finish(session.room, victory);
    } catch (e) {
      console.warn("협동 종료 알림 실패", e);
    }
  }
}

/**
 * 공동 결정: 조작하는 사람(owner)이 정하면 그 값을 두 기기가 똑같이 받는다.
 * 내가 owner 이면 choose() 로 정해서 서버에 올리고, 아니면 상대가 올릴 때까지 기다린다.
 * 협동이 아니면 choose() 만 부른다.
 */
export async function coopDecision(key: string, owner: Seat, choose: () => Promise<number>): Promise<number> {
  const session = current;
  if (!session) {
    return choose();
  }
  if (owner === session.mySeat) {
    const value = await choose();
    await session.sync.sendDecision(key, value);
    return value;
  }
  return session.sync.waitDecision(key);
}

/** 지금 보상을 받는 사람 (보상으로 열린 상점·포켓몬 고르기 화면을 이 사람이 조작한다) */
export const coopRewardOwner: { seat: Seat | null } = { seat: null };
