/**
 * 협동 문제 관문의 진행 순서.
 *
 *  1. 관문을 연다 (이미 열려 있으면 그대로)
 *  2. 문제를 풀지 쉴지 고른다 (서버가 "둘 다 쉬기"를 막는다)
 *  3. 두 사람이 모두 고를 때까지 기다린다
 *  4. 풀기로 했다면 서버가 내게만 준 씨앗으로 문제를 만들어 푼다 (파트너와 다른 문제)
 *  5. 푸는 사람이 모두 맞힐 때까지 기다린다
 *  6. 보상 배율(×1.0 / ×2.0)을 서버에서 받는다 (한 사람이 한 번만)
 *
 * 화면과 서버는 deps 로 받으므로, 가짜 서버로도 시험할 수 있다.
 */
import { type CoopApi, CoopError, type CoopGate, type CoopState, coopErrorText } from "#app/edu/coop/coop-api";
import type { GateChoice } from "#app/edu/coop/coop-rules";

export interface CoopGateDeps {
  api: Pick<CoopApi, "gateOpen" | "gateChoose" | "gateSubmit" | "rewardClaim" | "state">;
  room: string;
  /** 문제를 풀지 쉴지 고르는 화면. 서버가 거부한 이유가 있으면 notice 로 보여 준다. */
  chooseUi: (info: { state: CoopState; notice?: string | undefined }) => Promise<GateChoice>;
  /** 문제를 풀게 하고, 풀 때까지 걸린 시도 횟수를 돌려준다. seed 로 이 사람만의 문제를 만든다. */
  solveUi: (info: { seed: string; floor: number; state: CoopState }) => Promise<{ attempts: number }>;
  /** 기다리는 동안 보여 줄 안내 (null 이면 지운다) */
  waitUi: (message: string | null) => void;
  /** 기다림 사이의 쉬는 시간 (시험에서는 빠르게) */
  sleep?: (ms: number) => Promise<void>;
  pollMs?: number;
  /** true 를 돌려주면 기다림을 그만둔다 (연결이 오래 끊겼을 때 등) */
  shouldAbort?: () => boolean;
}

export interface CoopGateResult {
  multiplier: number;
  floor: number;
  /** 내가 직접 푼 문제였는지 (학습 기록은 푼 사람만 올라간다) */
  solvedByMe: boolean;
  attempts: number;
  /** 관문이 열린 시점의 방 상태 (두 사람의 선택 · 시도 횟수가 들어 있다) */
  state: CoopState;
}

export class CoopGateAborted extends Error {}

const defaultSleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** 조건이 맞을 때까지 상태를 물어보며 기다린다 */
async function waitUntil(
  deps: CoopGateDeps,
  ready: (g: CoopGate) => boolean,
  message: (s: CoopState) => string,
): Promise<CoopState> {
  const sleep = deps.sleep ?? defaultSleep;
  let failures = 0;
  while (true) {
    if (deps.shouldAbort?.()) {
      throw new CoopGateAborted();
    }
    try {
      const s = await deps.api.state(deps.room);
      failures = 0;
      if (s.gate && ready(s.gate)) {
        deps.waitUi(null);
        return s;
      }
      deps.waitUi(message(s));
    } catch (e) {
      failures++;
      deps.waitUi("서버와 연결이 불안정해요. 다시 연결하는 중…");
      if (e instanceof CoopError && e.code === "not a member") {
        throw e;
      }
    }
    await sleep(Math.min(8000, (deps.pollMs ?? 1000) * 2 ** Math.min(failures, 3)));
  }
}

export async function runCoopGate(deps: CoopGateDeps): Promise<CoopGateResult> {
  let state = await deps.api.gateOpen(deps.room);
  if (!state.gate) {
    throw new CoopError("gate not open");
  }

  // 2. 선택
  if (!state.gate.myChoice) {
    let notice: string | undefined;
    while (true) {
      const choice = await deps.chooseUi({ state, notice });
      try {
        state = await deps.api.gateChoose(deps.room, choice);
        break;
      } catch (e) {
        if (e instanceof CoopError && e.code === "need a solver") {
          // 파트너가 이미 쉬기를 골랐다: 내가 풀어야 한다
          notice = coopErrorText(e.code);
          state = await deps.api.state(deps.room);
          continue;
        }
        if (e instanceof CoopError && (e.code === "already chosen" || e.code === "choice locked")) {
          state = await deps.api.state(deps.room);
          break;
        }
        throw e;
      }
    }
  }

  // 3. 두 사람이 모두 고를 때까지
  state = await waitUntil(
    deps,
    g => g.status !== "CHOOSING",
    () => "파트너가 선택하고 있어요…",
  );
  const gate = state.gate as CoopGate;

  // 4. 풀기
  let attempts = 0;
  const solvedByMe = gate.myChoice === "solve";
  if (solvedByMe && !gate.mySolved) {
    if (!gate.mySeed) {
      throw new CoopError("gate not open");
    }
    const res = await deps.solveUi({ seed: gate.mySeed, floor: gate.floor, state });
    attempts = res.attempts;
    // 서버에 알린다. 일시적으로 실패해도 다시 보낸다 (같은 제출은 서버가 한 번만 받는다)
    for (let i = 0; ; i++) {
      try {
        state = await deps.api.gateSubmit(deps.room, attempts);
        break;
      } catch (e) {
        if (e instanceof CoopError || i >= 20) {
          throw e;
        }
        await (deps.sleep ?? defaultSleep)(Math.min(8000, 500 * 2 ** Math.min(i, 4)));
      }
    }
  }

  // 5. 푸는 사람이 모두 맞힐 때까지
  state = await waitUntil(
    deps,
    g => g.status === "COMPLETE",
    s => {
      const g = s.gate as CoopGate;
      return g.myChoice === "solve"
        ? "정답입니다! 파트너가 문제를 풀고 있어요."
        : `파트너가 문제를 풀고 있습니다. 이번 보상은 ×${(g.multiplier ?? 1).toFixed(1)}입니다.`;
    },
  );

  // 6. 보상 배율 받기 (한 사람이 한 번만)
  let multiplier = (state.gate as CoopGate).multiplier ?? 1;
  const floor = (state.gate as CoopGate).floor;
  try {
    const claim = await deps.api.rewardClaim(deps.room);
    multiplier = claim.multiplier;
  } catch (e) {
    if (!(e instanceof CoopError && e.code === "already claimed")) {
      throw e;
    }
    // 이미 받은 보상(다시 접속한 경우): 두 번 주지 않는다
    multiplier = 0;
  }
  return { multiplier, floor, solvedByMe, attempts, state };
}

/** 두 사람이 모두 보상을 받으면 다음 층으로. 한 번만 이동하고, 상대가 이미 옮겼으면 그대로 따라간다. */
export async function advanceCoopFloor(
  api: Pick<CoopApi, "nextFloor" | "state">,
  room: string,
  floor: number,
  opts: { sleep?: (ms: number) => Promise<void>; pollMs?: number; shouldAbort?: () => boolean } = {},
): Promise<number> {
  const sleep = opts.sleep ?? defaultSleep;
  while (true) {
    if (opts.shouldAbort?.()) {
      throw new CoopGateAborted();
    }
    try {
      const s = await api.nextFloor(room);
      if (s.room.floor > floor || s.room.status === "COMPLETED") {
        return s.room.floor;
      }
    } catch (e) {
      if (e instanceof CoopError && e.code === "gate not complete") {
        // 상대가 이미 다음 층으로 옮긴 경우
        const s = await api.state(room);
        if (s.room.floor > floor) {
          return s.room.floor;
        }
      } else if (!(e instanceof CoopError && e.code === "reward not claimed") && e instanceof CoopError) {
        throw e;
      }
    }
    await sleep(opts.pollMs ?? 1000);
  }
}
