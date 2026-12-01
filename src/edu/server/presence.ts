/**
 * 접속 신호 (관리자용 동시 접속 확인).
 * 로그인해서 서버가 연결되어 있고 탭이 보이는 동안만 1분마다 "살아 있음"을 알린다.
 * 보내는 것은 로그인 열쇠뿐이고, 서버는 그 계정의 "마지막 접속 시각"만 갱신한다.
 * 실패하면 간격을 늘려서(최대 5분) 서버를 두드리지 않는다. 학습 기능에는 영향이 없다.
 */
import { heartbeat } from "#app/edu/server/extras-api";

export const HEARTBEAT_MS = 60_000;
export const HEARTBEAT_MAX_MS = 300_000;

export interface PresenceOptions {
  intervalMs?: number;
  send?: () => Promise<{ ok: boolean; error?: string }>;
  visible?: () => boolean;
}

/** 시작하고, 멈추는 함수를 돌려준다. 바로 한 번 보내고 이후 간격마다 보낸다. */
export function startPresence(opts: PresenceOptions = {}): () => void {
  const base = opts.intervalMs ?? HEARTBEAT_MS;
  const send = opts.send ?? heartbeat;
  const visible = opts.visible ?? (() => typeof document === "undefined" || document.visibilityState !== "hidden");
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const tick = async () => {
    if (stopped) {
      return;
    }
    if (visible()) {
      try {
        const r = await send();
        // 서버 없음 · 로그인 전은 "실패"가 아니라 그냥 보낼 곳이 없는 것이라 간격을 늘리지 않는다
        failures = r.ok || r.error === "no server" || r.error === "session not found" ? 0 : failures + 1;
      } catch {
        failures++;
      }
    }
    if (!stopped) {
      // 실패가 이어질수록 2배씩 늘린다 (1분 → 2분 → 4분 → 최대 5분)
      const wait = failures === 0 ? base : Math.min(HEARTBEAT_MAX_MS, base * 2 ** Math.min(failures, 3));
      timer = setTimeout(() => void tick(), wait);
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
