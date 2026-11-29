import { DEFAULT_PROFILE } from "#app/edu/profile";
import { RANKING_OVERLAY_ID, showRanking } from "#app/edu/ranking-ui";
import { emptyAllStats } from "#app/edu/stats";
import { MAX_AUTO_REPEATS } from "#app/inputs-controller";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const KEY = { enter: 13, z: 90, x: 88, down: 40 } as const;
const locks = (ic: unknown) => (ic as { buttonLock: unknown[] }).buttonLock;
const ev = (keyCode: number) => ({ keyCode }) as KeyboardEvent;

describe("키 연타 방지 (키를 뗀 신호를 놓쳐도 같은 키가 끝없이 눌리지 않는다)", () => {
  let phaserGame: Phaser.Game;
  let game: GameManager;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });
  beforeEach(() => {
    game = new GameManager(phaserGame);
    // 다른 시험이 남긴 화면 상태(명령 화면 등)가 이 시험의 키 입력에 반응하지 않게 한다
    vi.spyOn(game.scene.ui, "processInput").mockReturnValue(true);
    vi.useFakeTimers();
  });
  afterEach(() => {
    document.getElementById(RANKING_OVERLAY_ID)?.remove();
    game.scene.inputController.deactivatePressedKey();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const downs = () => {
    const events = game.scene.inputController.events;
    return vi.spyOn(events, "emit");
  };
  const count = (spy: ReturnType<typeof downs>) => spy.mock.calls.filter(c => c[0] === "input_down").length;

  it("확인(Enter·Z)과 취소(X)는 누르고 있어도(키 뗌 신호를 놓쳐도) 한 번만 눌린다", () => {
    const ic = game.scene.inputController;
    for (const code of [KEY.enter, KEY.z, KEY.x]) {
      const spy = downs();
      ic.keyboardKeyDown(ev(code));
      vi.advanceTimersByTime(10 * 60 * 1000); // 10분 동안 키 뗌 신호가 없다
      expect(count(spy)).toBe(1);
      ic.keyboardKeyUp(ev(code));
      spy.mockRestore();
    }
  });

  it("방향키는 길게 누르면 계속 움직이지만, 키 뗌을 놓치면 약 10초 뒤 멈춘다", () => {
    const ic = game.scene.inputController;
    const spy = downs();
    ic.keyboardKeyDown(ev(KEY.down));
    vi.advanceTimersByTime(60 * 1000);
    const total = count(spy);
    expect(total).toBeGreaterThan(5); // 길게 누르면 움직인다
    expect(total).toBeLessThanOrEqual(MAX_AUTO_REPEATS + 1);
    vi.advanceTimersByTime(10 * 60 * 1000);
    expect(count(spy)).toBe(total); // 더는 늘지 않는다
    expect(locks(ic)).toHaveLength(0);
  });

  it("누른 적 없는 키의 keyup 이 다른 키의 잠금을 지우지 않는다", () => {
    const ic = game.scene.inputController;
    ic.keyboardKeyDown(ev(KEY.z));
    expect(locks(ic)).toHaveLength(1);
    ic.keyboardKeyUp(ev(KEY.x)); // X 는 누른 적이 없다
    expect(locks(ic)).toHaveLength(1);
    ic.keyboardKeyUp(ev(KEY.z));
    expect(locks(ic)).toHaveLength(0);
  });

  it("같은 키가 반복해서 keydown 으로 들어와도(브라우저 자동 반복) 한 번만 눌린다", () => {
    const ic = game.scene.inputController;
    const spy = downs();
    for (let i = 0; i < 10000; i++) {
      ic.keyboardKeyDown(ev(KEY.enter));
    }
    expect(count(spy)).toBe(1);
  });

  it("화면(랭킹)이 열리면 눌려 있다고 기억하던 키가 모두 풀린다", () => {
    const ic = game.scene.inputController;
    ic.keyboardKeyDown(ev(KEY.down));
    const spy = downs();
    void showRanking({ profile: DEFAULT_PROFILE, stats: emptyAllStats(), online: false });
    expect(locks(ic)).toHaveLength(0);
    vi.advanceTimersByTime(5000);
    expect(count(spy)).toBe(0); // 화면이 떠 있는 동안 게임으로 키가 새지 않는다
  });

  it("화면 안에서 키를 떼면 그 신호가 게임까지 전달된다 (막으면 게임이 키가 계속 눌렸다고 착각한다)", () => {
    void showRanking({ profile: DEFAULT_PROFILE, stats: emptyAllStats(), online: false });
    const seen = vi.fn();
    window.addEventListener("keyup", seen);
    const inside = document.querySelector(`#${RANKING_OVERLAY_ID} button`) as HTMLElement;
    inside.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", bubbles: true }));
    window.removeEventListener("keyup", seen);
    expect(seen).toHaveBeenCalledTimes(1);
  });
});
