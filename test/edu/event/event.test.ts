import {
  applyState,
  BUFF_CAP,
  claimOpenGifts,
  eventBuff,
  getEventState,
  nextPollMs,
  playDue,
  resetEventClient,
  STALE_MS,
} from "#app/edu/event/client";
import { clearBroadcast, displayMs, enqueueBroadcast, getBroadcastHistory, queuedCount } from "#app/edu/event/overlay";
import { dueLines, scenarioFor, THEMES, WEEK1 } from "#app/edu/event/scenario";
import type { EventState } from "#app/edu/server/extras-api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const START = Date.parse("2026-12-02T03:00:00Z");
function st(over: Partial<EventState> = {}, elapsed = 0): EventState {
  return {
    server_now: new Date(START + elapsed * 1000).toISOString(),
    phase: "live",
    kind: "official",
    run_key: "official:1",
    theme: 0,
    starts_at: new Date(START).toISOString(),
    ends_at: new Date(START + 4800_000).toISOString(),
    elapsed,
    next_official: "2026-12-09T03:00:00Z",
    buffs: { exp: 2, money: 2, learn: 2, luck: 1 },
    gifts: [],
    claimed: [],
    admin: false,
    ...over,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
  resetEventClient();
  clearBroadcast();
});
afterEach(() => {
  clearBroadcast();
  resetEventClient();
  vi.useRealTimers();
});

describe("대본", () => {
  it("제1회 대본은 11:50 부터 13:20 까지 이어지고 개막 대사가 공식 문구다", () => {
    expect(WEEK1[0].at).toBe(-600);
    expect(WEEK1.at(-1)?.at).toBe(4800);
    expect(WEEK1.find(l => l.at === 0)?.lines[0]).toBe("안녕하십니까, 여러분!");
    expect(WEEK1.find(l => l.at === 2400)?.lines).toContain("오늘의 어드민 어뷰즈 보스를 공개합니다!");
  });
  it("대본 시각은 오름차순이다", () => {
    for (const th of [0, 1, 5, 11]) {
      const sc = scenarioFor(th, "official", th === 0 ? 1 : 3);
      expect(sc.map(l => l.at)).toEqual([...sc.map(l => l.at)].sort((a, b) => a - b));
    }
  });
  it("12주 주제가 모두 다르고, 12주 모두 대본이 있다", () => {
    expect(new Set(THEMES.map(t => t.name)).size).toBe(12);
    const opens = new Set<string>();
    for (let t = 0; t < 12; t++) {
      const sc = scenarioFor(t, "official", t === 0 ? 1 : t);
      expect(sc.length).toBeGreaterThan(8);
      opens.add(sc.find(l => l.at === 0)!.lines.join("|"));
    }
    expect(opens.size).toBe(12);
  });
  it("지나간 대사만 한 번씩 뽑는다", () => {
    expect(dueLines(WEEK1, -1, 0).length).toBe(1);
    expect(dueLines(WEEK1, 0, 0).length).toBe(0);
  });
});

describe("방송 막대", () => {
  it("한 줄씩 줄 서서 보여 주고 기록을 남긴다", () => {
    enqueueBroadcast("첫째");
    enqueueBroadcast("둘째");
    expect(document.getElementById("edu-event-overlay")?.textContent).toContain("선뙈지: 첫째");
    expect(queuedCount()).toBe(1);
    vi.advanceTimersByTime(displayMs("첫째", false));
    expect(document.getElementById("edu-event-overlay")?.textContent).toContain("선뙈지: 둘째");
    expect(getBroadcastHistory().length).toBe(2);
  });
  it("표시 시간은 6~10초, 중요 예고는 15~20초", () => {
    expect(displayMs("짧", false)).toBe(6000);
    expect(displayMs("가".repeat(200), false)).toBe(10000);
    expect(displayMs("짧", true)).toBe(15000);
    expect(displayMs("가".repeat(200), true)).toBe(20000);
  });
  it("자동 방송임을 밝힌다(진짜 접속 중인 척하지 않는다)", () => {
    enqueueBroadcast("안녕");
    expect(document.getElementById("edu-event-overlay")?.textContent).toContain("자동 방송");
  });
  it("모두 끝나면 막대가 사라진다", () => {
    enqueueBroadcast("하나");
    vi.advanceTimersByTime(20000);
    expect(document.getElementById("edu-event-overlay")).toBeNull();
  });
});

describe("혜택 배율", () => {
  it("상태가 없으면 1배", () => expect(eventBuff("exp")).toBe(1));
  it("진행 중이면 서버가 준 배율", () => {
    applyState(st());
    expect(eventBuff("exp")).toBe(2);
    expect(eventBuff("luck")).toBe(1);
  });
  it("진행 중이 아니면 1배(대기·종료)", () => {
    applyState(st({ phase: "pre" }));
    expect(eventBuff("exp")).toBe(1);
    applyState(st({ phase: "ended" }));
    expect(eventBuff("money")).toBe(1);
  });
  it("답이 오래되면(오프라인) 혜택이 꺼진다", () => {
    applyState(st());
    vi.advanceTimersByTime(STALE_MS + 1);
    expect(eventBuff("exp")).toBe(1);
  });
  it("서버가 이상한 값을 줘도 상한을 넘지 않는다", () => {
    applyState(st({ buffs: { exp: 99, money: -5, learn: Number.NaN } }));
    expect(eventBuff("exp")).toBe(BUFF_CAP);
    expect(eventBuff("money")).toBe(1);
    expect(eventBuff("learn")).toBe(1);
  });
});

describe("방송 진행", () => {
  it("처음 접속했을 때 이미 지나간 대사는 몰아서 틀지 않는다", () => {
    applyState(st({}, 2500));
    playDue();
    expect(getBroadcastHistory().length).toBe(0);
  });
  it("시각이 되면 해당 대사가 나온다", () => {
    applyState(st({ phase: "pre" }, -3));
    vi.advanceTimersByTime(4000);
    const out = playDue();
    expect(out.some(l => l.at === 0)).toBe(true);
    expect(getBroadcastHistory().some(h => h.text === "안녕하십니까, 여러분!")).toBe(true);
    expect(playDue().length).toBe(0);
  });
  it("대기(idle)에서는 방송하지 않는다", () => {
    applyState(st({ phase: "idle" }));
    expect(playDue().length).toBe(0);
  });
});

describe("선물 반영", () => {
  it("열린 선물만 서버에 받겠다고 하고 허락된 만큼만 반영한다(중복은 0)", async () => {
    applyState(
      st({
        gifts: [
          { id: "o1", open: true, open_sec: 600, reward: "money", amount: 1000 },
          { id: "o2", open: false, open_sec: 2700, reward: "ball", amount: 5 },
          { id: "o3", open: true, open_sec: 3600, reward: "money", amount: 2000 },
        ],
        claimed: ["o3"],
      }),
    );
    const sink = { addMoney: vi.fn(), addBalls: vi.fn() };
    const claim = vi.fn(async () => ({ ok: true, data: { already: false, reward: "money", amount: 1000 } }));
    const got = await claimOpenGifts(sink, claim as never);
    expect(claim).toHaveBeenCalledTimes(1);
    expect(sink.addMoney).toHaveBeenCalledWith(1000);
    expect(got).toEqual(["o1"]);
    // 다시 불러도 이미 받은 것으로 기록돼 요청하지 않는다
    await claimOpenGifts(sink, claim as never);
    expect(claim).toHaveBeenCalledTimes(1);
    expect(getEventState()?.claimed).toContain("o1");
  });
  it("서버가 '이미 받음'이라 하면 게임에 반영하지 않는다", async () => {
    applyState(st({ gifts: [{ id: "o1", open: true, open_sec: 600, reward: "money", amount: 1000 }] }));
    const sink = { addMoney: vi.fn(), addBalls: vi.fn() };
    await claimOpenGifts(sink, (async () => ({
      ok: true,
      data: { already: true, reward: "money", amount: 0 },
    })) as never);
    expect(sink.addMoney).not.toHaveBeenCalled();
  });
  it("서버가 거절하면 반영하지 않는다", async () => {
    applyState(st({ gifts: [{ id: "o1", open: true, open_sec: 600, reward: "money", amount: 1000 }] }));
    const sink = { addMoney: vi.fn(), addBalls: vi.fn() };
    await claimOpenGifts(sink, (async () => ({ ok: false, error: "event not live" })) as never);
    expect(sink.addMoney).not.toHaveBeenCalled();
  });
});

describe("조회 간격", () => {
  it("진행 중 10초, 평소 60초, 실패하면 늘어난다(최대 5분)", () => {
    expect(nextPollMs("live", 0)).toBe(10_000);
    expect(nextPollMs("idle", 0)).toBe(60_000);
    expect(nextPollMs("idle", 5)).toBe(300_000);
    expect(nextPollMs("live", 2)).toBe(40_000);
  });
});

import { fmtRemain, hudText, removeHud } from "#app/edu/event/hud";
import { TEASERS, teaserFor } from "#app/edu/event/teaser";

describe("예고 · HUD", () => {
  it("예고는 실제 로드맵 항목에서 돌아가며 나오고, 70분 대본에 들어간다", () => {
    expect(TEASERS.length).toBeGreaterThanOrEqual(10);
    expect(teaserFor(0)).not.toBe(teaserFor(1));
    const sc = scenarioFor(3, "official", 3);
    expect(sc.find(l => l.at === 70 * 60)?.lines.join()).toContain(teaserFor(3));
  });
  it("남은 시간 표기", () => {
    expect(fmtRemain(3725)).toBe("01:02:05");
    expect(fmtRemain(90000)).toBe("1일 01:00:00");
    expect(fmtRemain(-5)).toBe("00:00:00");
  });
  it("진행 중에는 혜택과 남은 시간, 평소에는 다음까지 남은 시간", () => {
    const live = hudText(st({}, 100), START + 100_000, START + 100_000);
    expect(live).toContain("경험치 ×2");
    expect(live).toContain("남은 01:18:20");
    const idle = hudText(st({ phase: "idle", buffs: {}, starts_at: "2026-12-09T03:00:00Z" }, 0), START, START);
    expect(idle).toContain("다음 어드민 어뷰즈까지 7일");
    expect(hudText(undefined, 0, 0)).toBe("");
    removeHud();
  });
});

import { openEventAdmin } from "#app/edu/event/admin-ui";

describe("운영 콘솔", () => {
  it("버튼을 누르면 허용된 동작만 서버에 보낸다", async () => {
    const call = vi.fn(async () => ({ ok: false, error: "x", data: { error: "forbidden" } }));
    const box = openEventAdmin(call as never)!;
    const btn = box.querySelector('button[data-action="schedule_test"]') as HTMLButtonElement;
    btn.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(call).toHaveBeenCalledWith("schedule_test", 60);
    expect(box.querySelector(".out")?.textContent).toContain("forbidden");
    expect([...box.querySelectorAll("button[data-action]")].map(b => (b as HTMLElement).dataset.action)).toEqual([
      "stop",
      "resume",
      "enable",
      "disable",
      "schedule_test",
      "schedule_test",
    ]);
    box.remove();
  });
});

describe("행운 배율", () => {
  it("행운 배율은 보상 등급 가중치에 더해진다(1배면 0)", () => {
    applyState(st({ buffs: { luck: 2 } }));
    expect(eventBuff("luck") - 1).toBe(1);
    resetEventClient();
    expect(eventBuff("luck") - 1).toBe(0);
  });
});
