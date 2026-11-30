import { CoopError, type CoopGate, type CoopState, coopErrorText, watchRoom } from "#app/edu/coop/coop-api";
import { advanceCoopFloor, CoopGateAborted, runCoopGate } from "#app/edu/coop/coop-gate";
import {
  canChoose,
  extraChances,
  type GateChoice,
  gateMultiplier,
  normalizeRoomCode,
  scaleReward,
  seededRng,
} from "#app/edu/coop/coop-rules";
import { pickQuestion } from "#app/edu/select";
import type { RewardDef } from "#app/math/math-rewards";
import { ModifierTier } from "#enums/modifier-tier";
import { describe, expect, it, vi } from "vitest";

describe("협동 규칙: 보상 배율", () => {
  it("한 명만 풀면 ×1, 두 명이 풀면 ×2, 둘 다 쉬면 진행 불가", () => {
    expect(gateMultiplier("solve", "rest")).toBe(1);
    expect(gateMultiplier("rest", "solve")).toBe(1);
    expect(gateMultiplier("solve", "solve")).toBe(2);
    expect(gateMultiplier("rest", "rest")).toBeNull();
  });
  it("아직 한 명이 정하지 않았으면 배율을 알 수 없다", () => {
    expect(gateMultiplier("solve", null)).toBeNull();
    expect(gateMultiplier(null, "solve")).toBeNull();
    expect(gateMultiplier(null, null)).toBeNull();
  });
  it("파트너가 이미 쉬기를 골랐으면 나는 쉴 수 없다", () => {
    expect(canChoose("rest", "rest").ok).toBe(false);
    expect(canChoose("rest", "rest").reason).toContain("최소 한 명");
    expect(canChoose("rest", "solve").ok).toBe(true);
    expect(canChoose("rest", null).ok).toBe(true);
    expect(canChoose("solve", "rest").ok).toBe(true);
  });
});

describe("협동 규칙: 보상 늘리기", () => {
  const money: RewardDef = { id: "m", rarity: ModifierTier.COMMON, category: "money", kind: "money", multiplier: 3 };
  const balls: RewardDef = {
    id: "b",
    rarity: ModifierTier.COMMON,
    category: "balls",
    kind: "balls",
    ball: 0,
    count: 5,
  };
  const roulette: RewardDef = {
    id: "r",
    rarity: ModifierTier.GREAT,
    category: "roulette",
    kind: "roulette",
    spins: 1,
    jackpot: false,
  };
  const shop: RewardDef = {
    id: "s",
    rarity: ModifierTier.GREAT,
    category: "shop",
    kind: "shop",
    tiers: [ModifierTier.GREAT],
  };
  const item: RewardDef = { id: "i", rarity: ModifierTier.ULTRA, category: "item", kind: "item", key: "MAP" };

  it("×1.0 은 기존 보상 그대로", () => {
    for (const d of [money, balls, roulette, shop, item]) {
      expect(scaleReward(d, 1)).toBe(d);
      expect(extraChances(d, 1)).toBe(0);
    }
  });
  it("돈 · 몬스터볼 · 룰렛 횟수는 ×2", () => {
    expect((scaleReward(money, 2) as typeof money).multiplier).toBe(6);
    expect((scaleReward(balls, 2) as typeof balls).count).toBe(10);
    expect((scaleReward(roulette, 2) as typeof roulette).spins).toBe(2);
  });
  it("하나뿐인 아이템은 수량을 곱하지 않고 보상 한 번을 더 준다", () => {
    expect(scaleReward(item, 2)).toBe(item);
    expect(extraChances(item, 2)).toBe(1);
    expect(extraChances(money, 2)).toBe(0);
  });
  it("고르기(상점) 보상은 그대로 두고 고르는 기회를 한 번 더 준다", () => {
    expect(scaleReward(shop, 2)).toBe(shop);
    expect(extraChances(shop, 2)).toBe(1);
  });
  it("보정되지 않은 배율(0, 음수, 소수)도 안전하게 처리", () => {
    expect(extraChances(item, 0)).toBe(0);
    expect(extraChances(item, -3)).toBe(0);
    expect(extraChances(item, 1.9)).toBe(0);
    expect(extraChances(item, 3)).toBe(2);
    expect((scaleReward(money, 0) as typeof money).multiplier).toBe(3);
  });
});

describe("협동 규칙: 서로 다른 문제", () => {
  it("같은 씨앗이면 같은 난수, 다른 씨앗이면 다른 난수", () => {
    const a = seededRng("abc");
    const b = seededRng("abc");
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(seededRng("abc")()).not.toBe(seededRng("abd")());
  });
  it("같은 과목·학년·학기·단원·난이도여도 씨앗이 다르면 거의 항상 다른 문제", () => {
    let same = 0;
    for (let i = 0; i < 200; i++) {
      const base = {
        subject: "math" as const,
        grade: 6,
        semester: 2,
        difficulty: "normal" as const,
        wave: 12,
        units: ["비례식", "비례배분"],
      };
      const q1 = pickQuestion({ ...base, rng: seededRng(`p1-${i}`) });
      const q2 = pickQuestion({ ...base, rng: seededRng(`p2-${i}`) });
      if (q1.prompt === q2.prompt) {
        same++;
      }
    }
    expect(same).toBeLessThan(10);
  });
  it("같은 씨앗은 다시 만들어도 같은 문제 (다시 접속해도 같은 문제)", () => {
    const base = { subject: "eng" as const, grade: 5, semester: 1, difficulty: "hard" as const, wave: 40 };
    expect(pickQuestion({ ...base, rng: seededRng("same") }).prompt).toBe(
      pickQuestion({ ...base, rng: seededRng("same") }).prompt,
    );
  });
});

describe("방 코드", () => {
  it("공백과 소문자를 정리하고 헷갈리는 글자(0 O 1 I)는 거부", () => {
    expect(normalizeRoomCode(" ab c2 34 ")).toBe("ABC234");
    expect(normalizeRoomCode("ABC12O")).toBeNull();
    expect(normalizeRoomCode("ABC")).toBeNull();
    expect(normalizeRoomCode("ABCDEFG")).toBeNull();
  });
  it("서버 오류 코드는 쉬운 한국어로 바뀐다", () => {
    expect(coopErrorText("room full")).toContain("두 명");
    expect(coopErrorText("need a solver")).toContain("최소 한 명");
    expect(coopErrorText("something new")).toContain("알 수 없는 오류");
  });
});

// ===== 문제 관문 진행 (가짜 서버) =====

function gate(over: Partial<CoopGate> = {}): CoopGate {
  return {
    id: "g1",
    floor: 7,
    status: "CHOOSING",
    multiplier: null,
    myChoice: null,
    partnerChosen: false,
    partnerChoice: null,
    mySeed: null,
    mySolved: false,
    partnerSolved: false,
    myClaimed: false,
    partnerClaimed: false,
    ...over,
  };
}
function st(g: CoopGate, floor = 7): CoopState {
  return {
    room: { id: "r1", code: "ABC234", status: "IN_GAME", rev: 1, floor, version: "1.0.1" },
    members: [],
    gate: g,
  };
}

/** 한 사람 입장의 가짜 서버. 파트너의 행동은 steps 로 정한다. */
class FakeServer {
  g = gate();
  calls: string[] = [];
  claimed = false;
  constructor(
    private readonly partner: GateChoice | null,
    private readonly partnerChoosesAfter = 0,
  ) {}
  private ticks = 0;
  private tickPartner(): void {
    this.ticks++;
    if (this.ticks >= this.partnerChoosesAfter && this.partner && !this.g.partnerChosen) {
      this.g = { ...this.g, partnerChosen: true };
      this.maybeLock();
    }
  }
  private maybeLock(): void {
    if (this.g.status === "CHOOSING" && this.g.myChoice && this.g.partnerChosen && this.partner) {
      const both = this.g.myChoice === "solve" && this.partner === "solve";
      this.g = {
        ...this.g,
        status: "SOLVING",
        partnerChoice: this.partner,
        multiplier: both ? 2 : 1,
        mySeed: this.g.myChoice === "solve" ? "seed-me" : null,
      };
    }
  }
  api = {
    gateOpen: async (_r: string) => {
      this.calls.push("open");
      return st(this.g);
    },
    gateChoose: async (_r: string, c: GateChoice) => {
      this.calls.push(`choose:${c}`);
      if (c === "rest" && this.partner === "rest" && this.g.partnerChosen) {
        throw new CoopError("need a solver");
      }
      this.g = { ...this.g, myChoice: c };
      this.maybeLock();
      return st(this.g);
    },
    gateSubmit: async (_r: string, attempts: number) => {
      this.calls.push(`submit:${attempts}`);
      this.g = { ...this.g, mySolved: true, partnerSolved: this.partner === "solve", status: "COMPLETE" };
      return st(this.g);
    },
    rewardClaim: async (_r: string) => {
      this.calls.push("claim");
      if (this.claimed) {
        throw new CoopError("already claimed");
      }
      this.claimed = true;
      return { multiplier: this.g.multiplier ?? 1, floor: this.g.floor };
    },
    state: async (_r: string) => {
      this.calls.push("state");
      this.tickPartner();
      // 내가 쉬는 쪽이면 파트너가 푸는 동안 시간이 지나서 관문이 열린다
      if (this.g.status === "SOLVING" && this.g.myChoice === "rest" && this.ticks > 3) {
        this.g = { ...this.g, status: "COMPLETE", partnerSolved: true };
      }
      return st(this.g);
    },
  };
}

// 기다림 사이에 타이머를 실제로 한 번 돌려야 중간에 멈추는 시험도 할 수 있다
const quick = { sleep: () => new Promise<void>(r => setTimeout(r, 1)), pollMs: 1 };

describe("협동 문제 관문 진행", () => {
  it("파트너만 풀고 나는 쉬면 ×1.0, 내 문제는 나오지 않는다", async () => {
    const srv = new FakeServer("solve");
    const solveUi = vi.fn();
    const waits: (string | null)[] = [];
    const r = await runCoopGate({
      api: srv.api,
      room: "r1",
      ...quick,
      chooseUi: async () => "rest",
      solveUi,
      waitUi: m => waits.push(m),
    });
    expect(solveUi).not.toHaveBeenCalled();
    expect(r).toMatchObject({ multiplier: 1, solvedByMe: false, floor: 7 });
    expect(waits.some(w => w?.includes("파트너가 문제를 풀고 있습니다. 이번 보상은 ×1.0입니다."))).toBe(true);
    expect(waits.at(-1)).toBeNull();
  });

  it("둘 다 풀면 서버가 준 씨앗으로 문제를 풀고 ×2.0", async () => {
    const srv = new FakeServer("solve", 2);
    const solveUi = vi.fn(async () => ({ attempts: 2 }));
    const waits: (string | null)[] = [];
    const r = await runCoopGate({
      api: srv.api,
      room: "r1",
      ...quick,
      chooseUi: async () => "solve",
      solveUi,
      waitUi: m => waits.push(m),
    });
    expect(solveUi).toHaveBeenCalledWith(expect.objectContaining({ seed: "seed-me", floor: 7 }));
    expect(srv.calls).toContain("submit:2");
    expect(r).toMatchObject({ multiplier: 2, solvedByMe: true, attempts: 2 });
    expect(waits.some(w => w?.includes("파트너가 선택하고 있어요"))).toBe(true);
  });

  it("파트너가 이미 쉬기를 골랐으면 쉬기가 거부되고 안내와 함께 다시 고르게 한다", async () => {
    const srv = new FakeServer("rest");
    srv.g = gate({ partnerChosen: true });
    const notices: (string | undefined)[] = [];
    let n = 0;
    const r = await runCoopGate({
      api: srv.api,
      room: "r1",
      ...quick,
      chooseUi: async ({ notice }) => {
        notices.push(notice);
        return n++ === 0 ? "rest" : "solve";
      },
      solveUi: async () => ({ attempts: 1 }),
      waitUi: () => {},
    });
    expect(notices[0]).toBeUndefined();
    expect(notices[1]).toContain("최소 한 명");
    expect(srv.calls.filter(c => c.startsWith("choose:"))).toEqual(["choose:rest", "choose:solve"]);
    expect(r.multiplier).toBe(1);
    expect(r.solvedByMe).toBe(true);
  });

  it("이미 보상을 받은 뒤 다시 접속하면 같은 보상을 또 주지 않는다 (배율 0)", async () => {
    const srv = new FakeServer("solve");
    srv.claimed = true;
    const r = await runCoopGate({
      api: srv.api,
      room: "r1",
      ...quick,
      chooseUi: async () => "rest",
      solveUi: async () => ({ attempts: 1 }),
      waitUi: () => {},
    });
    expect(r.multiplier).toBe(0);
  });

  it("이미 선택을 마친 상태로 다시 접속하면 선택 화면을 건너뛴다", async () => {
    const srv = new FakeServer("solve");
    srv.g = gate({ myChoice: "rest", partnerChosen: true, status: "SOLVING", partnerChoice: "solve", multiplier: 1 });
    const chooseUi = vi.fn();
    const r = await runCoopGate({
      api: srv.api,
      room: "r1",
      ...quick,
      chooseUi,
      solveUi: async () => ({ attempts: 1 }),
      waitUi: () => {},
    });
    expect(chooseUi).not.toHaveBeenCalled();
    expect(r.multiplier).toBe(1);
  });

  it("연결이 오래 끊기면 기다림을 멈출 수 있다", async () => {
    const srv = new FakeServer(null);
    let aborted = false;
    const p = runCoopGate({
      api: srv.api,
      room: "r1",
      ...quick,
      chooseUi: async () => "solve",
      solveUi: async () => ({ attempts: 1 }),
      waitUi: () => {},
      shouldAbort: () => aborted,
    });
    setTimeout(() => (aborted = true), 5);
    await expect(p).rejects.toBeInstanceOf(CoopGateAborted);
  });

  it("서버가 일시적으로 실패해도 다시 시도해서 이어간다", async () => {
    const srv = new FakeServer("solve");
    const real = srv.api.state;
    let fail = 3;
    srv.api.state = async (r: string) => {
      if (fail-- > 0) {
        throw new Error("network");
      }
      return real(r);
    };
    const waits: (string | null)[] = [];
    const r = await runCoopGate({
      api: srv.api,
      room: "r1",
      ...quick,
      chooseUi: async () => "rest",
      solveUi: async () => ({ attempts: 1 }),
      waitUi: m => waits.push(m),
    });
    expect(waits.some(w => w?.includes("연결이 불안정"))).toBe(true);
    expect(r.multiplier).toBe(1);
  });
});

describe("다음 층으로", () => {
  it("두 사람이 모두 보상을 받을 때까지 기다렸다가 이동", async () => {
    let calls = 0;
    const api = {
      nextFloor: async () => {
        calls++;
        if (calls < 3) {
          throw new CoopError("reward not claimed");
        }
        return st(gate(), 8);
      },
      state: async () => st(gate(), 7),
    };
    expect(await advanceCoopFloor(api, "r1", 7, quick)).toBe(8);
    expect(calls).toBe(3);
  });
  it("파트너가 먼저 옮겼으면 그 층을 따라간다", async () => {
    const api = {
      nextFloor: async () => {
        throw new CoopError("gate not complete");
      },
      state: async () => st(gate(), 8),
    };
    expect(await advanceCoopFloor(api, "r1", 7, quick)).toBe(8);
  });
});

describe("방 상태 지켜보기", () => {
  it("rev 가 바뀔 때만 화면을 갱신하고, 멈추면 더는 묻지 않는다", async () => {
    vi.useFakeTimers();
    const revs = [1, 1, 2, 2, 3];
    let i = 0;
    const api = {
      state: vi.fn(async () => {
        const s = st(gate());
        s.room.rev = revs[Math.min(i++, revs.length - 1)];
        return s;
      }),
    };
    const seen: number[] = [];
    const stop = watchRoom(
      "r1",
      s => seen.push(s.room.rev),
      () => {},
      { intervalMs: 100, api },
    );
    await vi.advanceTimersByTimeAsync(1000);
    stop();
    const calls = api.state.mock.calls.length;
    await vi.advanceTimersByTimeAsync(2000);
    expect(api.state.mock.calls.length).toBe(calls);
    expect(seen).toEqual([1, 2, 3]);
    vi.useRealTimers();
  });
  it("rev 가 같아도 상대의 접속 · 준비 상태가 바뀌면 화면을 다시 그린다 (이어서 시작 버튼이 켜지도록)", async () => {
    vi.useFakeTimers();
    const online = [false, false, true, true];
    let i = 0;
    const api = {
      state: vi.fn(async () => {
        const s = st(gate());
        s.room.rev = 5; // rev 는 그대로
        s.members = [
          { seat: 1, nickname: "a", ready: false, host: true, me: true, online: true, learning: {} },
          {
            seat: 2,
            nickname: "b",
            ready: false,
            host: false,
            me: false,
            online: online[Math.min(i++, 3)] ?? true,
            learning: {},
          },
        ];
        return s;
      }),
    };
    const seen: boolean[] = [];
    const stop = watchRoom(
      "r1",
      s => seen.push(s.members[1].online),
      () => {},
      { intervalMs: 100, api },
    );
    await vi.advanceTimersByTimeAsync(1000);
    stop();
    expect(seen).toEqual([false, true]);
    vi.useRealTimers();
  });
  it("실패하면 점점 천천히 다시 시도하고 오류 횟수를 알려 준다", async () => {
    vi.useFakeTimers();
    const api = {
      state: vi.fn(async () => {
        throw new Error("x");
      }),
    };
    const fails: number[] = [];
    const stop = watchRoom(
      "r1",
      () => {},
      (_e, n) => fails.push(n),
      { intervalMs: 100, api },
    );
    await vi.advanceTimersByTimeAsync(3000);
    stop();
    expect(fails.length).toBeGreaterThan(2);
    expect(fails[0]).toBe(1);
    expect(api.state.mock.calls.length).toBeLessThan(25); // 매번 0.1초가 아니라 점점 늘어난다
    vi.useRealTimers();
  });
});
