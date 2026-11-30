/**
 * 협동 배틀의 입력 동기화 (락스텝).
 *
 * 두 기기가 같은 씨앗과 같은 시작 상태에서 같은 게임을 돌리고, **결정이 필요한 화면의 입력(버튼)을 서로 주고받아서**
 * 같은 순서로 적용한다. 같은 상태에 같은 입력이 들어가면 같은 결과가 나오므로 두 화면이 계속 같아진다.
 *
 *  - "누가 이 화면을 조작하는가"(controllerSeat)는 게임 단계가 정한다. (예: 첫째 포켓몬의 명령은 1번, 둘째는 2번)
 *  - 조작하는 사람의 입력만 받아들이고(다른 사람의 입력은 무시), 받아들여진 입력은 서버에 올려서 상대에게 전달한다.
 *  - 상대의 입력은 내 화면이 **같은 단계·같은 화면**에 와 있을 때 적용한다. 아직 도착하지 않았으면 기다린다.
 *  - 글자를 넘기는 화면(MESSAGE)처럼 결정이 없는 화면은 각자 자유롭게 진행한다. (controllerSeat 이 null)
 *
 * 이 파일은 게임과 서버에 의존하지 않는 순수한 논리이고, 게임과 서버는 주입받는다. (시험하기 쉽게)
 */

export type Seat = 1 | 2;

export interface SyncedInput {
  /** 서버가 정한 전체 순서 (1부터) */
  id: number;
  seat: Seat;
  /** 입력이 들어간 화면 종류 (UiMode) */
  mode: number;
  /** 입력이 들어간 게임 단계와 칸 (예: "CommandPhase:1") */
  phase: string;
  button: number;
}

export interface InputTransport {
  put(input: Omit<SyncedInput, "id" | "seat">): Promise<number>;
  /** after 보다 큰 id 의 입력들 (내가 올린 것도 포함될 수 있다) */
  get(after: number): Promise<SyncedInput[]>;
}

export interface SyncContext {
  mode: number;
  /** 단계 + 칸. 같은 화면인지 비교할 때 쓴다. */
  phase: string;
  /** 이 화면을 조작하는 사람. null 이면 결정이 없는 화면이라 각자 자유롭게 진행. */
  controllerSeat: Seat | null;
}

export interface SyncDeps {
  mySeat: Seat;
  transport: InputTransport;
  getContext: () => SyncContext;
  /** 입력을 게임 화면에 넣는다. 받아들여지면 true. (이 함수 안에서는 동기화 필터를 다시 거치지 않는다) */
  applyInput: (button: number) => boolean;
  /** 상대 입력을 이만큼 기다려도 내 화면이 맞춰지지 않으면 어긋났다고 알린다 (ms) */
  desyncAfterMs?: number;
  now?: () => number;
  onDesync?: (info: { input: SyncedInput; context: SyncContext; waitedMs: number }) => void;
  onError?: (e: unknown) => void;
}

export class CoopInputSync {
  private readonly deps: SyncDeps;
  /** 서버에서 받은 입력 중 아직 적용하지 않은 것 (id 순서) */
  private queue: SyncedInput[] = [];
  private lastSeen = 0;
  /** 가장 최근에 내 화면에 적용한(내 것이든 상대 것이든) 입력의 id */
  private lastApplied = 0;
  /** 내가 올렸고, 서버에서 돌아오면 다시 적용하지 않기 위해 기억 */
  private readonly mine = new Set<number>();
  private sendChain: Promise<unknown> = Promise.resolve();
  private waitingSince: number | null = null;
  private desynced = false;
  private polling = false;
  /** 공동 결정(보상 고르기 등): 조작하는 사람이 정한 값을 상대가 그대로 받는다. 이 번호 이상의 mode 는 화면 입력이 아니라 결정이다. */
  static readonly DECISION_MODE = 1000;
  private readonly decisions = new Map<string, number>();
  private readonly decisionWaiters = new Map<string, ((v: number) => void)[]>();
  /** 시험과 진단용 */
  public stats = { sent: 0, appliedRemote: 0, blocked: 0, desyncs: 0 };

  constructor(deps: SyncDeps) {
    this.deps = deps;
  }

  get isDesynced(): boolean {
    return this.desynced;
  }

  /**
   * 내 쪽에서 버튼이 눌렸을 때 부른다. 게임이 원래 하던 입력 처리(apply)를 거쳐도 되는지 결정한다.
   * @returns 입력이 받아들여졌으면 true
   */
  processLocal(button: number): boolean {
    const ctx = this.deps.getContext();
    if (ctx.controllerSeat === null) {
      return this.deps.applyInput(button); // 결정이 없는 화면: 자유롭게
    }
    if (this.desynced || ctx.controllerSeat !== this.deps.mySeat) {
      this.stats.blocked++;
      return false; // 내가 조작할 차례가 아니다
    }
    // 상대 입력이 아직 남아 있으면(내 화면이 뒤처진 상태) 내 입력보다 먼저 적용해야 한다
    if (this.queue.length > 0) {
      this.stats.blocked++;
      return false;
    }
    const ok = this.deps.applyInput(button);
    if (ok) {
      this.send({ mode: ctx.mode, phase: ctx.phase, button });
    }
    return ok;
  }

  private send(input: Omit<SyncedInput, "id" | "seat">): void {
    this.stats.sent++;
    // 올리는 순서를 지키기 위해 줄을 세워서 하나씩 보낸다
    this.sendChain = this.sendChain.then(async () => {
      for (let attempt = 0; attempt < 30; attempt++) {
        try {
          const id = await this.deps.transport.put(input);
          this.mine.add(id);
          this.lastSeen = Math.max(this.lastSeen, id);
          this.lastApplied = Math.max(this.lastApplied, id);
          return;
        } catch (e) {
          this.deps.onError?.(e);
          await new Promise(r => setTimeout(r, Math.min(2000, 100 * 2 ** Math.min(attempt, 4))));
        }
      }
      this.markDesync();
    });
  }

  /** 서버에서 새 입력을 받아온다 (짧은 주기로 부른다) */
  async poll(): Promise<void> {
    if (this.polling) {
      return;
    }
    this.polling = true;
    try {
      const items = await this.deps.transport.get(this.lastSeen);
      for (const it of items) {
        if (it.id <= this.lastSeen) {
          continue;
        }
        this.lastSeen = it.id;
        if (this.mine.has(it.id)) {
          this.mine.delete(it.id);
          continue; // 내가 올린 것은 이미 내 화면에 적용했다
        }
        if (it.seat === this.deps.mySeat) {
          continue; // 내 번호의 입력인데 내가 올린 목록에 없다 (이 기기 이전 접속 등): 건너뜀
        }
        if (it.mode >= CoopInputSync.DECISION_MODE) {
          this.decisions.set(it.phase, it.button);
          for (const w of this.decisionWaiters.get(it.phase) ?? []) {
            w(it.button);
          }
          this.decisionWaiters.delete(it.phase);
          continue;
        }
        this.queue.push(it);
      }
    } catch (e) {
      this.deps.onError?.(e);
    } finally {
      this.polling = false;
    }
  }

  /**
   * 화면을 갱신할 때마다(매 프레임) 부른다. 내 화면이 상대 입력의 화면과 같아졌으면 그 입력을 적용한다.
   * @returns 이번에 적용한 입력 수
   */
  tick(): number {
    if (this.desynced) {
      return 0;
    }
    const now = (this.deps.now ?? Date.now)();
    let applied = 0;
    while (this.queue.length > 0) {
      const next = this.queue[0];
      const ctx = this.deps.getContext();
      if (ctx.mode !== next.mode || ctx.phase !== next.phase) {
        // 내 화면이 아직 거기까지 오지 않았다 (애니메이션 중 등): 기다린다
        this.waitingSince ??= now;
        const waited = now - this.waitingSince;
        if (waited > (this.deps.desyncAfterMs ?? 20000)) {
          this.markDesync({ input: next, context: ctx, waitedMs: waited });
        }
        return applied;
      }
      if (!this.deps.applyInput(next.button)) {
        // 같은 화면인데 입력을 아직 받지 못한다 (화면이 막 열리는 중): 잠시 뒤 다시
        this.waitingSince ??= now;
        const waited = now - this.waitingSince;
        if (waited > (this.deps.desyncAfterMs ?? 20000)) {
          this.markDesync({ input: next, context: ctx, waitedMs: waited });
        }
        return applied;
      }
      this.queue.shift();
      this.lastApplied = Math.max(this.lastApplied, next.id);
      this.waitingSince = null;
      this.stats.appliedRemote++;
      applied++;
    }
    this.waitingSince = null;
    return applied;
  }

  /** 공동 결정을 올린다 (예: 보상 고르기에서 몇 번째를 골랐는지). 값은 0~40. */
  async sendDecision(key: string, value: number): Promise<void> {
    this.decisions.set(key, value);
    for (let attempt = 0; ; attempt++) {
      try {
        const id = await this.deps.transport.put({ mode: CoopInputSync.DECISION_MODE, phase: key, button: value });
        this.mine.add(id);
        this.lastSeen = Math.max(this.lastSeen, id);
        return;
      } catch (e) {
        this.deps.onError?.(e);
        if (attempt >= 30) {
          this.markDesync();
          throw e;
        }
        await new Promise(r => setTimeout(r, Math.min(2000, 100 * 2 ** Math.min(attempt, 4))));
      }
    }
  }

  /** 상대가 올린 공동 결정을 기다린다 */
  waitDecision(key: string): Promise<number> {
    const known = this.decisions.get(key);
    if (known !== undefined) {
      return Promise.resolve(known);
    }
    return new Promise(resolve => {
      const list = this.decisionWaiters.get(key) ?? [];
      list.push(resolve);
      this.decisionWaiters.set(key, list);
    });
  }

  /** 상대 입력이 아직 남아 있는지 (남아 있으면 내 입력은 받지 않는다) */
  get pendingRemote(): number {
    return this.queue.length;
  }

  private markDesync(info?: { input: SyncedInput; context: SyncContext; waitedMs: number }): void {
    if (this.desynced) {
      return;
    }
    this.desynced = true;
    this.stats.desyncs++;
    if (info) {
      this.deps.onDesync?.(info);
    } else {
      this.deps.onDesync?.({
        input: { id: 0, seat: this.deps.mySeat, mode: -1, phase: "", button: -1 },
        context: this.deps.getContext(),
        waitedMs: 0,
      });
    }
  }
}
