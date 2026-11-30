/**
 * 협동 서버(supabase/coop.sql)의 함수를 부르는 곳.
 * 오류는 서버가 주는 영어 코드(error)를 그대로 두고, 화면에서 쉬운 한국어로 바꿔 보여 준다.
 */
import { SESSION_ID_COOKIE_NAME } from "#app/constants";
import { rpc } from "#app/edu/backend";
import type { GateChoice } from "#app/edu/coop/coop-rules";
import { COOP_VERSION } from "#app/edu/version";
import { getCookie } from "#utils/cookies";

export type RoomStatus = "WAITING" | "STARTING" | "IN_GAME" | "PAUSED" | "COMPLETED" | "CLOSED" | "EXPIRED";

export interface CoopMember {
  seat: 1 | 2;
  nickname: string;
  ready: boolean;
  host: boolean;
  me: boolean;
  online: boolean;
  learning: { subject?: string; difficulty?: string };
}

export interface CoopGate {
  id: string;
  floor: number;
  status: "CHOOSING" | "SOLVING" | "COMPLETE";
  multiplier: number | null;
  myChoice: GateChoice | null;
  partnerChosen: boolean;
  partnerChoice: GateChoice | null;
  /** 내가 풀기로 했을 때만 있다. 서버가 사람마다 따로 준다. */
  mySeed: string | null;
  mySolved: boolean;
  partnerSolved: boolean;
  /** 푼 사람이 맞히기까지 시도한 횟수 (1이면 한 번에 정답). 아직 풀지 않았으면 0 */
  myAttempts?: number;
  partnerAttempts?: number;
  myClaimed: boolean;
  partnerClaimed: boolean;
}

export interface CoopRoom {
  id: string;
  code: string;
  status: RoomStatus;
  rev: number;
  floor: number;
  version: string;
}

export interface CoopState {
  room: CoopRoom;
  members: CoopMember[];
  gate: CoopGate | null;
}

type Reply = ({ ok: true } & Partial<CoopState>) | { ok: false; error: string };

export class CoopError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}

const cookieToken = (): string => getCookie(SESSION_ID_COOKIE_NAME) ?? "";

/**
 * 협동 서버 함수 묶음. 기본은 이 브라우저에 로그인한 계정의 열쇠를 쓰고,
 * 시험에서는 사람마다 다른 열쇠로 여러 개를 만들어 두 클라이언트를 흉내 낸다.
 */
export function makeCoopApi(getToken: () => string = cookieToken) {
  const token = getToken;
  async function call(name: string, args: Record<string, unknown>): Promise<CoopState> {
    const res = await rpc<Reply>(name, { p_token: token(), ...args });
    if (!res.ok) {
      throw new CoopError(res.error);
    }
    return res as unknown as CoopState;
  }
  return {
    create: (nickname: string) => call("edu_coop_create", { p_version: COOP_VERSION, p_nickname: nickname }),
    join: (code: string, nickname: string) =>
      call("edu_coop_join", { p_code: code, p_version: COOP_VERSION, p_nickname: nickname }),
    /** 내가 들어가 있는 진행 중인 방 (없으면 room 이 null) */
    async mine(): Promise<CoopState | null> {
      const res = await rpc<{ ok: boolean; error?: string; room: CoopRoom | null }>("edu_coop_mine", {
        p_token: token(),
      });
      if (!res.ok) {
        throw new CoopError(res.error ?? "error");
      }
      return res.room ? (res as unknown as CoopState) : null;
    },
    state: (room: string) => call("edu_coop_state", { p_room: room }),
    ready: (room: string, ready: boolean, learning: { subject: string; difficulty: string }) =>
      call("edu_coop_ready", { p_room: room, p_ready: ready, p_learning: learning }),
    leave: async (room: string) => {
      const res = await rpc<{ ok: boolean; error?: string }>("edu_coop_leave", { p_token: token(), p_room: room });
      if (!res.ok) {
        throw new CoopError(res.error ?? "error");
      }
    },
    start: (room: string) => call("edu_coop_start", { p_room: room }),
    gateOpen: (room: string) => call("edu_coop_gate_open", { p_room: room }),
    gateChoose: (room: string, choice: GateChoice) => call("edu_coop_gate_choose", { p_room: room, p_choice: choice }),
    gateSubmit: (room: string, attempts: number) =>
      call("edu_coop_gate_submit", { p_room: room, p_attempts: attempts }),
    async rewardClaim(room: string): Promise<{ multiplier: number; floor: number }> {
      const res = await rpc<{ ok: boolean; error?: string; multiplier?: number; floor?: number }>(
        "edu_coop_reward_claim",
        {
          p_token: token(),
          p_room: room,
        },
      );
      if (!res.ok) {
        throw new CoopError(res.error ?? "error");
      }
      return { multiplier: Number(res.multiplier ?? 1), floor: Number(res.floor ?? 0) };
    },
    nextFloor: (room: string) => call("edu_coop_next_floor", { p_room: room }),
    /** 내가 고른 스타팅을 올린다 (한 번만) */
    async startersPut(room: string, starters: unknown[]): Promise<void> {
      const res = await rpc<{ ok: boolean; error?: string }>("edu_coop_starters_put", {
        p_token: token(),
        p_room: room,
        p_starters: starters,
      });
      if (!res.ok && res.error !== "starters already set") {
        throw new CoopError(res.error ?? "error");
      }
    },
    /** 같은 판을 만들 정보 (씨앗, 두 사람의 스타팅) */
    async runInfo(room: string): Promise<unknown> {
      return rpc<unknown>("edu_coop_run_info", { p_token: token(), p_room: room });
    },
    /** 판이 끝났음을 알린다 (전멸이면 false, 200층 클리어면 true) */
    async finish(room: string, victory: boolean): Promise<void> {
      await rpc("edu_coop_finish", { p_token: token(), p_room: room, p_victory: victory });
    },
    /** 멈춘 방을 이어서 시작 (방장만) */
    resume: (room: string) => call("edu_coop_resume", { p_room: room }),
    /** 판 전체의 체크포인트 (층이 시작될 때 저장, 이어하기에서 불러온다) */
    checkpoint: {
      async put(room: string, wave: number, data: string): Promise<void> {
        const res = await rpc<{ ok: boolean; error?: string }>("edu_coop_checkpoint_put", {
          p_token: token(),
          p_room: room,
          p_wave: wave,
          p_data: data,
        });
        if (!res.ok) {
          throw new CoopError(res.error ?? "error");
        }
      },
      async get(room: string): Promise<{ wave: number; data: string; mySeat: 1 | 2 } | null> {
        const res = await rpc<{ ok: boolean; error?: string; wave: number | null; data: string | null; mySeat: 1 | 2 }>(
          "edu_coop_checkpoint_get",
          { p_token: token(), p_room: room },
        );
        if (!res.ok) {
          throw new CoopError(res.error ?? "error");
        }
        return res.data && res.wave ? { wave: res.wave, data: res.data, mySeat: res.mySeat } : null;
      },
    },
    /** 협동 배틀의 입력 주고받기 */
    inputs: {
      async put(room: string, input: { mode: number; phase: string; button: number }): Promise<number> {
        const res = await rpc<{ ok: boolean; error?: string; id?: number }>("edu_coop_input_put", {
          p_token: token(),
          p_room: room,
          p_mode: input.mode,
          p_phase: input.phase,
          p_button: input.button,
        });
        if (!res.ok || typeof res.id !== "number") {
          throw new CoopError(res.error ?? "error");
        }
        return res.id;
      },
      async get(
        room: string,
        after: number,
      ): Promise<{ id: number; seat: 1 | 2; mode: number; phase: string; button: number }[]> {
        const res = await rpc<{
          ok: boolean;
          error?: string;
          inputs?: { id: number; seat: 1 | 2; mode: number; phase: string; button: number }[];
        }>("edu_coop_input_get", { p_token: token(), p_room: room, p_after: after });
        if (!res.ok) {
          throw new CoopError(res.error ?? "error");
        }
        return res.inputs ?? [];
      },
    },
  };
}

export const coopApi = makeCoopApi();
export type CoopApi = typeof coopApi;

/** 서버 오류 코드 → 쉬운 한국어 */
export function coopErrorText(code: string): string {
  const table: Record<string, string> = {
    "session not found": "로그인이 풀렸어요. 다시 로그인해 주세요.",
    "invalid code": "방 코드는 6글자예요. 다시 확인해 주세요.",
    "room not found": "그 방을 찾을 수 없어요. 코드를 다시 확인해 주세요.",
    "room full": "이미 두 명이 들어와 있는 방이에요.",
    "room not joinable": "이미 게임이 시작된 방이에요.",
    "version mismatch": "게임 버전이 달라요. 페이지를 새로고침해서 최신 버전으로 열어 주세요.",
    "already in room": "이미 다른 협동 방에 들어가 있어요. 이어하기를 눌러 보세요.",
    "in other room": "이미 다른 협동 방에 들어가 있어요. 그 방에서 나온 뒤에 참가할 수 있어요.",
    "try again later": "방을 너무 많이 만들었어요. 잠시 뒤에 다시 해 주세요.",
    "learning not set": "먼저 학습 설정(과목·난이도)을 정해 주세요.",
    "not ready": "두 사람 모두 준비 완료를 눌러야 시작할 수 있어요.",
    "need two players": "친구가 들어와야 시작할 수 있어요.",
    "host only": "방장만 게임을 시작할 수 있어요.",
    "need a solver": "다음 층으로 가려면 최소 한 명의 플레이어가 문제를 풀어야 합니다.",
    "choice locked": "이미 선택이 끝났어요.",
    "already chosen": "이미 선택했어요.",
    "gate not open": "관문이 아직 열리지 않았어요.",
    "reward not claimed": "두 사람 모두 보상을 받은 뒤에 이동할 수 있어요.",
    "already claimed": "이미 받은 보상이에요.",
    "not a member": "이 방의 사람이 아니에요.",
    "room not paused": "멈춰 있는 방이 아니에요.",
    "no checkpoint": "저장된 지점이 아직 없어요. 처음부터 새로 시작해 주세요.",
    "partner offline": "친구가 아직 접속하지 않았어요. 둘 다 접속한 뒤에 이어서 시작할 수 있어요.",
    "checkpoint too big": "저장 데이터가 너무 커요.",
  };
  return table[code] ?? "협동 서버에서 알 수 없는 오류가 났어요. 잠시 뒤에 다시 해 주세요.";
}

/**
 * 방 상태를 일정한 주기로 물어본다. 실패하면 점점 천천히(최대 8초) 다시 시도한다.
 * 반환한 함수를 부르면 멈춘다.
 */
export function watchRoom(
  room: string,
  onState: (s: CoopState) => void,
  onError: (e: unknown, failures: number) => void,
  opts: { intervalMs?: number; api?: Pick<CoopApi, "state"> } = {},
): () => void {
  const base = opts.intervalMs ?? 1000;
  const api = opts.api ?? coopApi;
  let stopped = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastSig = "";
  const tick = async () => {
    if (stopped) {
      return;
    }
    try {
      const s = await api.state(room);
      failures = 0;
      // 방이 바뀌었거나(rev) 상대의 접속·준비 상태가 바뀌었을 때만 화면을 다시 그린다
      // (접속 상태는 rev 를 올리지 않으므로 따로 비교한다. 그래야 "이어서 시작" 버튼이 파트너가 들어오면 켜진다)
      const sig = `${s.room.rev}|${s.members.map(m => `${m.online ? 1 : 0}${m.ready ? 1 : 0}`).join(",")}`;
      if (sig !== lastSig) {
        lastSig = sig;
        onState(s);
      }
    } catch (e) {
      failures++;
      onError(e, failures);
    }
    if (!stopped) {
      timer = setTimeout(tick, Math.min(8000, base * 2 ** Math.min(failures, 3)));
    }
  };
  void tick();
  return () => {
    stopped = true;
    if (timer) {
      clearTimeout(timer);
    }
  };
}
