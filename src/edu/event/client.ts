/**
 * 이벤트 클라이언트: 서버 상태를 주기적으로 물어서(시각·혜택은 모두 서버 값) 방송을 띄우고 혜택 배율을 알려 준다.
 * - 혜택은 서버가 "진행 중"이라고 답한 동안, 그리고 답이 오래되지 않았을 때만 적용한다(오프라인·오래된 상태면 1배).
 * - 처음 접속했을 때 이미 지나간 대사는 몰아서 보여 주지 않는다.
 */

import { hudText, renderHud } from "#app/edu/event/hud";
import { enqueueBroadcast } from "#app/edu/event/overlay";
import { dueLines, type ScenarioLine, scenarioFor } from "#app/edu/event/scenario";
import { type EventState, eventClaim, eventState } from "#app/edu/server/extras-api";

export type BuffKind = "exp" | "money" | "learn" | "luck";

/** 서버 답이 이 시간보다 오래되면 혜택을 끈다 */
export const STALE_MS = 45_000;
/** 안전 상한 (서버가 잘못된 값을 줘도 이 이상은 적용하지 않는다) */
export const BUFF_CAP = 3;

interface Held {
  state: EventState;
  fetchedAt: number;
}

let held: Held | undefined;
let lastRun = "";
let lastElapsed = 0;

export const getEventState = (): EventState | undefined => held?.state;

/** 지금 적용할 배율 (1 = 혜택 없음) */
export function eventBuff(kind: BuffKind, now = Date.now()): number {
  if (!held || held.state.phase !== "live" || now - held.fetchedAt > STALE_MS) {
    return 1;
  }
  const raw = Number(held.state.buffs?.[kind] ?? 1);
  if (!Number.isFinite(raw) || raw < 1) {
    return 1;
  }
  return Math.min(raw, BUFF_CAP);
}

/** 서버 시각 기준 경과 초 (마지막 답 + 그 뒤 흐른 시간) */
function estElapsed(now: number): number {
  return held ? held.state.elapsed + (now - held.fetchedAt) / 1000 : 0;
}

/** 새 서버 상태를 받아들인다 (시험에서도 직접 부른다) */
export function applyState(state: EventState, now = Date.now()): void {
  held = { state, fetchedAt: now };
  if (state.run_key !== lastRun) {
    lastRun = state.run_key;
    lastElapsed = state.phase === "pre" ? state.elapsed - 700 : state.elapsed - 15;
  }
}

/** 1초마다: 지금 시각에 해당하는 대사를 방송한다 */
export function playDue(now = Date.now()): ScenarioLine[] {
  renderHud(held && now - held.fetchedAt <= STALE_MS ? hudText(held.state, now, held.fetchedAt) : "");
  if (!held || held.state.phase === "idle" || now - held.fetchedAt > STALE_MS) {
    return [];
  }
  const s = held.state;
  const startMs = Date.parse(s.starts_at);
  const to = Number.isFinite(startMs)
    ? (Date.parse(s.server_now) - startMs) / 1000 + (now - held.fetchedAt) / 1000
    : estElapsed(now);
  const sc = scenarioFor(
    s.theme,
    s.kind,
    Math.max(0, Math.round((startMs - Date.parse("2026-12-02T03:00:00Z")) / 604_800_000)),
    nextLabel(s),
  );
  const out = dueLines(sc, lastElapsed, to);
  lastElapsed = Math.max(lastElapsed, to);
  for (const l of out) {
    for (const t of l.lines) {
      enqueueBroadcast(t, l.important === true, now);
    }
  }
  return out;
}

function nextLabel(s: EventState): string {
  const d = new Date(Date.parse(s.next_official));
  if (Number.isNaN(d.getTime())) {
    return "";
  }
  const k = new Date(d.getTime() + 9 * 3600_000);
  return `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일 낮 ${k.getUTCHours()}시`;
}

export interface GiftSink {
  addMoney(n: number): void;
  addBalls(n: number): void;
}

/** 열린 선물 중 아직 안 받은 것을 서버에 받겠다고 하고(한 번만 허락됨), 허락된 것만 게임에 반영한다 */
export async function claimOpenGifts(sink: GiftSink, claim = eventClaim): Promise<string[]> {
  const s = held?.state;
  if (!s || s.phase !== "live") {
    return [];
  }
  const got: string[] = [];
  for (const g of s.gifts) {
    if (!g.open || s.claimed.includes(g.id)) {
      continue;
    }
    const r = await claim(s.run_key, g.id);
    if (r.ok && r.data && !r.data.already) {
      if (r.data.reward === "money") {
        sink.addMoney(r.data.amount);
      } else if (r.data.reward === "ball") {
        sink.addBalls(r.data.amount);
      }
      got.push(g.id);
      enqueueBroadcast(
        `선물 도착! (${r.data.reward === "money" ? `게임머니 ${r.data.amount}` : `몬스터볼 ${r.data.amount}개`})`,
        false,
      );
    }
    s.claimed.push(g.id);
  }
  return got;
}

export interface EventClientOptions {
  fetchState?: () => Promise<{ ok: boolean; data?: EventState }>;
  sink?: GiftSink;
}

/** 상태 조회 간격: 진행·직전에는 10초, 평소에는 60초, 실패가 이어지면 늘린다 */
export function nextPollMs(phase: string | undefined, failures: number): number {
  const base = phase === "live" || phase === "pre" ? 10_000 : 60_000;
  return Math.min(300_000, base * 2 ** Math.min(failures, 3));
}

/** 시작하고, 멈추는 함수를 돌려준다 */
export function startEventClient(opts: EventClientOptions = {}): () => void {
  const fetchState = opts.fetchState ?? eventState;
  let stopped = false;
  let failures = 0;
  let poll: ReturnType<typeof setTimeout> | undefined;
  const second = setInterval(() => playDue(), 1000);
  const tick = async () => {
    if (stopped) {
      return;
    }
    if (typeof document === "undefined" || document.visibilityState !== "hidden") {
      try {
        const r = await fetchState();
        if (r.ok && r.data) {
          failures = 0;
          applyState(r.data);
          if (opts.sink) {
            await claimOpenGifts(opts.sink);
          }
        } else if (
          (r as { error?: string }).error !== "no server"
          && (r as { error?: string }).error !== "session not found"
        ) {
          failures++;
        }
      } catch {
        failures++;
      }
    }
    if (!stopped) {
      poll = setTimeout(() => void tick(), nextPollMs(held?.state.phase, failures));
    }
  };
  void tick();
  return () => {
    stopped = true;
    clearInterval(second);
    if (poll) {
      clearTimeout(poll);
    }
  };
}

export function resetEventClient(): void {
  held = undefined;
  lastRun = "";
  lastElapsed = 0;
}
