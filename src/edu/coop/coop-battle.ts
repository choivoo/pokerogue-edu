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
import { globalScene } from "#app/global-scene";
import type { Button } from "#enums/buttons";
import { UiMode } from "#enums/ui-mode";
import { UI } from "#ui/ui";

/** 결정이 필요 없는 화면 (각자 자유롭게 진행) */
const FREE_MODES = new Set<number>([UiMode.MESSAGE, UiMode.LOADING, UiMode.TITLE]);

/** 칸 번호(0=왼쪽, 1=오른쪽)에 따라 조작하는 사람이 정해지는 게임 단계 */
const SLOT_PHASES = new Set(["CommandPhase", "SelectTargetPhase", "SwitchPhase"]);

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

/** 지금 게임 화면의 모습: 화면 종류 · 게임 단계(칸) · 조작하는 사람 */
export function coopContext(): SyncContext {
  const mode = globalScene.ui.mode;
  const phase = globalScene.phaseManager.getCurrentPhase();
  const name = phase?.phaseName ?? "";
  const slot = (phase as unknown as { fieldIndex?: number } | undefined)?.fieldIndex;
  const phaseKey = SLOT_PHASES.has(name) && typeof slot === "number" ? `${name}:${slot}` : name;
  let controllerSeat: Seat | null;
  if (FREE_MODES.has(mode)) {
    controllerSeat = null;
  } else if (SLOT_PHASES.has(name) && typeof slot === "number" && slot >= 0 && slot < 2) {
    controllerSeat = seatOfFieldSlot(slot);
  } else {
    controllerSeat = 1; // 방장이 조작하고 2번은 함께 본다
  }
  return { mode, phase: phaseKey, controllerSeat };
}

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
  UI.inputFilter = button => sync.processLocal(button);
  globalScene.coopBattle = true;
  const session: CoopBattleSession = {
    room: opts.room,
    mySeat: opts.mySeat,
    seats: opts.seats,
    sync,
    stop: () => {
      clearInterval(timer);
      clearInterval(frame);
      if (UI.inputFilter) {
        UI.inputFilter = null;
      }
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
  UI.inputFilter = null;
  try {
    globalScene.coopBattle = false;
  } catch {
    // 게임이 아직 없으면 할 일이 없다
  }
}
