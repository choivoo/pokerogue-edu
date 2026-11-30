import {
  CoopInputSync,
  type InputTransport,
  type Seat,
  type SyncContext,
  type SyncedInput,
} from "#app/edu/coop/coop-input-sync";
import { describe, expect, it, vi } from "vitest";

/** 서버 역할: 입력을 순서대로 모아 둔다 */
class Hub {
  log: SyncedInput[] = [];
  transport(seat: Seat, opts: { failPuts?: number; delayMs?: number } = {}): InputTransport {
    let fails = opts.failPuts ?? 0;
    return {
      put: async input => {
        if (opts.delayMs) {
          await new Promise(r => setTimeout(r, opts.delayMs));
        }
        if (fails-- > 0) {
          throw new Error("network");
        }
        const id = this.log.length + 1;
        this.log.push({ ...input, id, seat });
        return id;
      },
      get: async after => this.log.filter(i => i.id > after),
    };
  }
}

const UP = 0;
const DOWN = 1;
const ACTION = 5;

/**
 * 아주 작은 가짜 게임: 화면(mode/phase)이 입력에 따라 바뀐다.
 *  cmd:0 (1번이 조작) → ACTION 두 번이면 cmd:1 로 → (2번이 조작) ACTION 한 번이면 message(자유) 로
 * 결과(고른 것)는 두 기기에서 똑같아야 한다.
 */
class FakeGame {
  phase = "CommandPhase:0";
  mode = 1;
  chosen: string[] = [];
  private presses = 0;
  /** 화면 전환 애니메이션 중이면 입력을 받지 않는다 */
  busyUntilTick = 0;
  tickNo = 0;
  ctx = (): SyncContext => ({
    mode: this.mode,
    phase: this.phase,
    controllerSeat: this.phase === "CommandPhase:0" ? 1 : this.phase === "CommandPhase:1" ? 2 : null,
  });
  apply = (button: number): boolean => {
    if (this.tickNo < this.busyUntilTick) {
      return false;
    }
    if (this.phase === "CommandPhase:0") {
      if (button === DOWN) {
        this.chosen.push("down");
        return true;
      }
      if (button === ACTION) {
        this.chosen.push("A0");
        if (++this.presses >= 2) {
          this.phase = "CommandPhase:1";
          this.presses = 0;
          this.busyUntilTick = this.tickNo + 3; // 전환 애니메이션
        }
        return true;
      }
    } else if (this.phase === "CommandPhase:1" && button === ACTION) {
      this.chosen.push("A1");
      this.phase = "MessagePhase";
      this.mode = 0;
      return true;
    } else if (this.phase === "MessagePhase" && button === ACTION) {
      this.chosen.push("msg");
      return true;
    }
    return false;
  };
}

function client(hub: Hub, seat: Seat, opts: Parameters<Hub["transport"]>[1] = {}) {
  const game = new FakeGame();
  const sync = new CoopInputSync({
    mySeat: seat,
    transport: hub.transport(seat, opts),
    getContext: game.ctx,
    applyInput: game.apply,
    desyncAfterMs: 50,
  });
  const frame = async () => {
    game.tickNo++;
    await sync.poll();
    sync.tick();
  };
  return { game, sync, frame };
}

const settle = async (...cs: ReturnType<typeof client>[]) => {
  for (let i = 0; i < 30; i++) {
    for (const c of cs) {
      await c.frame();
    }
    await new Promise(r => setTimeout(r, 1));
  }
};

describe("협동 입력 동기화", () => {
  it("조작하는 사람의 입력은 내 화면에 적용되고 상대에게도 같은 순서로 전달된다", async () => {
    const hub = new Hub();
    const a = client(hub, 1);
    const b = client(hub, 2);
    expect(a.sync.processLocal(DOWN)).toBe(true);
    expect(a.sync.processLocal(ACTION)).toBe(true);
    expect(a.sync.processLocal(ACTION)).toBe(true);
    await settle(a, b);
    expect(a.game.chosen).toEqual(["down", "A0", "A0"]);
    expect(b.game.chosen).toEqual(["down", "A0", "A0"]);
    expect(b.game.phase).toBe("CommandPhase:1");
  });

  it("내가 조작할 차례가 아니면 입력이 무시된다 (보내지도 않는다)", async () => {
    const hub = new Hub();
    const a = client(hub, 1);
    const b = client(hub, 2);
    expect(b.sync.processLocal(ACTION)).toBe(false); // 2번은 아직 차례가 아니다
    await settle(a, b);
    expect(hub.log).toHaveLength(0);
    expect(a.game.chosen).toEqual([]);
    expect(b.sync.stats.blocked).toBe(1);
  });

  it("1번이 고르고 나면 2번이 고르고, 끝나면 각자 자유롭게 진행한다 (두 화면이 같은 결과)", async () => {
    const hub = new Hub();
    const a = client(hub, 1);
    const b = client(hub, 2);
    a.sync.processLocal(ACTION);
    a.sync.processLocal(ACTION);
    await settle(a, b);
    expect(b.sync.processLocal(ACTION)).toBe(true); // 2번 차례
    await settle(a, b);
    expect(a.game.phase).toBe("MessagePhase");
    expect(b.game.phase).toBe("MessagePhase");
    // 결정이 없는 화면은 각자 진행하고 서버로 보내지 않는다
    const before = hub.log.length;
    expect(a.sync.processLocal(ACTION)).toBe(true);
    expect(b.sync.processLocal(ACTION)).toBe(true);
    await settle(a, b);
    expect(hub.log.length).toBe(before);
    expect(a.game.chosen).toEqual(["A0", "A0", "A1", "msg"]);
    expect(b.game.chosen).toEqual(["A0", "A0", "A1", "msg"]);
  });

  it("내 화면이 아직 그 단계에 오지 않았으면 상대 입력을 기다렸다가 적용한다", async () => {
    const hub = new Hub();
    const a = client(hub, 1);
    const b = client(hub, 2);
    b.game.busyUntilTick = 5; // 2번 기기는 아직 애니메이션 중이다
    a.sync.processLocal(DOWN);
    await settle(a, b);
    expect(b.game.chosen).toEqual(["down"]); // 애니메이션이 끝난 뒤에 적용됨
    expect(b.sync.pendingRemote).toBe(0);
  });

  it("상대 입력이 남아 있는 동안에는 내 입력을 받지 않는다 (순서가 뒤집히지 않게)", async () => {
    const hub = new Hub();
    const a = client(hub, 1);
    const b = client(hub, 2);
    a.sync.processLocal(ACTION);
    a.sync.processLocal(ACTION);
    await settle(a, b);
    // 2번이 입력하고 1번에게 도착하기 전에 1번이 입력하려 한다
    expect(b.sync.processLocal(ACTION)).toBe(true);
    await b.sync.poll();
    await a.sync.poll(); // 1번 기기에 2번의 입력이 대기 중
    expect(a.sync.pendingRemote).toBe(1);
    expect(a.sync.processLocal(ACTION)).toBe(false);
    a.sync.tick();
    expect(a.game.phase).toBe("MessagePhase");
  });

  it("서버 전송이 몇 번 실패해도 다시 보내서 같은 순서로 전달된다", async () => {
    const hub = new Hub();
    const a = client(hub, 1, { failPuts: 2 });
    const b = client(hub, 2);
    a.sync.processLocal(DOWN);
    a.sync.processLocal(ACTION);
    for (let i = 0; i < 60; i++) {
      await settle(a, b);
    }
    expect(hub.log.map(i => i.button)).toEqual([DOWN, ACTION]);
    expect(b.game.chosen).toEqual(["down", "A0"]);
    expect(a.sync.isDesynced).toBe(false);
  });

  it("같은 화면이 끝내 오지 않으면 어긋났다고 알린다", async () => {
    const hub = new Hub();
    const onDesync = vi.fn();
    const g = new FakeGame();
    g.phase = "SomewhereElse";
    const sync = new CoopInputSync({
      mySeat: 2,
      transport: hub.transport(2),
      getContext: g.ctx,
      applyInput: g.apply,
      desyncAfterMs: 20,
      onDesync,
    });
    hub.log.push({ id: 1, seat: 1, mode: 1, phase: "CommandPhase:0", button: ACTION });
    await sync.poll();
    sync.tick();
    await new Promise(r => setTimeout(r, 40));
    sync.tick();
    expect(onDesync).toHaveBeenCalledTimes(1);
    expect(sync.isDesynced).toBe(true);
    // 어긋난 뒤에는 더 진행하지 않고 입력도 받지 않는다
    g.phase = "CommandPhase:1";
    expect(sync.processLocal(ACTION)).toBe(false);
  });

  it("이 기기에서 올린 입력이 돌아와도 한 번 더 적용하지 않는다", async () => {
    const hub = new Hub();
    const a = client(hub, 1);
    a.sync.processLocal(DOWN);
    await settle(a);
    await settle(a);
    expect(a.game.chosen).toEqual(["down"]);
  });

  it("두 기기가 어느 한쪽이 느려도 같은 결과로 끝난다 (여러 번 반복)", async () => {
    for (let round = 0; round < 5; round++) {
      const hub = new Hub();
      const a = client(hub, 1, { delayMs: round });
      const b = client(hub, 2, { delayMs: 4 - round });
      b.game.busyUntilTick = round * 2;
      a.sync.processLocal(DOWN);
      a.sync.processLocal(ACTION);
      a.sync.processLocal(ACTION);
      for (let i = 0; i < 40; i++) {
        await settle(a, b);
        if (b.game.phase === "CommandPhase:1") {
          break;
        }
      }
      expect(b.game.phase).toBe("CommandPhase:1");
      expect(b.sync.processLocal(ACTION)).toBe(true);
      await settle(a, b);
      await settle(a, b);
      expect(a.game.chosen).toEqual(b.game.chosen);
      expect(a.game.phase).toBe(b.game.phase);
    }
  });

  it("공동 결정: 한 사람이 올리면 상대가 같은 값을 받는다 (먼저 기다려도, 나중에 물어도)", async () => {
    const hub = new Hub();
    const a = client(hub, 1);
    const b = client(hub, 2);
    const waiting = b.sync.waitDecision("rw:1.1.0"); // 상대가 올리기 전에 기다린다
    await a.sync.sendDecision("rw:1.1.0", 3);
    await settle(a, b);
    await expect(waiting).resolves.toBe(3);
    // 이미 도착한 결정은 바로 받는다
    await expect(b.sync.waitDecision("rw:1.1.0")).resolves.toBe(3);
    // 결정은 화면 입력 줄에 끼지 않는다 (화면 입력 순서를 막지 않는다)
    expect(b.sync.pendingRemote).toBe(0);
    expect(b.game.chosen).toEqual([]);
  });

  it("공동 결정이 서버 전송 실패를 몇 번 겪어도 결국 전달된다", async () => {
    const hub = new Hub();
    const a = client(hub, 1, { failPuts: 2 });
    const b = client(hub, 2);
    const waiting = b.sync.waitDecision("rw:2.2.0");
    const sent = a.sync.sendDecision("rw:2.2.0", 7);
    for (let i = 0; i < 60; i++) {
      await settle(a, b);
    }
    await sent;
    await expect(waiting).resolves.toBe(7);
  });
});
