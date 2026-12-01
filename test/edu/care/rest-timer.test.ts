import { nextLimit, REST_OVERLAY_ID, showRestToast, startRestTimer } from "#app/edu/care/rest-timer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("쉬는 시간 알림", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = "";
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("제한 30분: 25분에 곧 쉬자, 30분에 지금 쉬자 — 상태가 바뀔 때 한 번씩만 알린다", () => {
    const notify = vi.fn();
    const stop = startRestTimer({ limit: () => 30, notify });
    vi.advanceTimersByTime(24 * 60_000);
    expect(notify).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2 * 60_000); // 26분
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenLastCalledWith("rest-soon");
    vi.advanceTimersByTime(2 * 60_000); // 28분: 같은 상태라 다시 알리지 않는다
    expect(notify).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(3 * 60_000); // 31분
    expect(notify).toHaveBeenLastCalledWith("rest-now");
    expect(notify).toHaveBeenCalledTimes(2);
    stop();
  });
  it("제한 없음(0)이면 아무것도 하지 않는다", () => {
    const notify = vi.fn();
    startRestTimer({ limit: () => 0, notify });
    vi.advanceTimersByTime(300 * 60_000);
    expect(notify).not.toHaveBeenCalled();
  });
  it("알림 글은 눌러서 닫고, 단계는 0→30→45→60→0", () => {
    showRestToast("rest-now");
    const box = document.getElementById(REST_OVERLAY_ID)!;
    expect(box.textContent).toContain("쉬었다가");
    box.click();
    expect(document.getElementById(REST_OVERLAY_ID)).toBeNull();
    expect([0, 30, 45, 60].map(nextLimit)).toEqual([30, 45, 60, 0]);
  });
});
