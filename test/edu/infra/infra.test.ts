import { makeBackup, parseBackup } from "#app/edu/infra/backup";
import { backoffMs, cached, clearRequestCache } from "#app/edu/infra/cache";
import { assessRecent, minHumanMs } from "#app/edu/infra/cheat";
import { resolveSubject } from "#app/edu/infra/conflict";
import { eraseLocalData } from "#app/edu/infra/erase";
import { clearCollectedErrors, errorReportText, getCollectedErrors, recordError, scrub } from "#app/edu/infra/errors";
import { FLAG_DEFAULTS, isEnabled, parseFlagList } from "#app/edu/infra/flags";
import { currentSchema, type Migration, runMigrations } from "#app/edu/infra/migrate";
import { DEFAULT_PROFILE } from "#app/edu/profile";
import { emptyAllStats } from "#app/edu/stats";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** 시험용 저장소 */
function memStore(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    keys: () => [...m.keys()],
  };
}

describe("기능 플래그 (#176)", () => {
  it("주소의 flags 로 켜고 끈다", () => {
    expect(isEnabled("backup", "")).toBe(FLAG_DEFAULTS.backup);
    expect(isEnabled("backup", "?flags=-backup")).toBe(false);
    expect(isEnabled("cheatDetection", "?flags=-backup,cheatDetection")).toBe(true);
  });
  it("모르는 이름과 빈 칸은 무시한다", () => {
    expect(parseFlagList("nope, -also ,, backup")).toEqual({ backup: true });
  });
});

describe("오류 수집 (#94)", () => {
  beforeEach(() => clearCollectedErrors());
  it("이메일·토큰·학급·학교를 가리고 저장한다", () => {
    const t = scrub(
      "a.b@school.kr 가 6학년 3반 12번 가나다초등학교 eyJabc.def.ghi https://x/?token=SECRET&a=1 " + "z".repeat(40),
    );
    expect(t).not.toMatch(/school\.kr|6학년|가나다초등학교|eyJ|SECRET|zzzz/);
    expect(t).toContain("a=1");
  });
  it("최근 30개만 남기고, 보고서 글을 만든다", () => {
    expect(errorReportText()).toBe("수집된 오류 없음");
    for (let i = 0; i < 35; i++) {
      recordError(new Error(`오류 ${i}`), 1000 + i);
    }
    expect(getCollectedErrors()).toHaveLength(30);
    expect(getCollectedErrors()[0].message).toBe("오류 5");
    expect(errorReportText()).toContain("오류 34");
  });
  it("문자열·이상한 값도 받는다", () => {
    expect(recordError("그냥 글").message).toBe("그냥 글");
    expect(recordError(undefined).message).toBe("알 수 없는 오류");
  });
});

describe("데이터 이전 (#175)", () => {
  const calls: number[] = [];
  const list: Migration[] = [1, 2, 3].map(v => ({ version: v, name: `v${v}`, run: () => void calls.push(v) }));
  beforeEach(() => (calls.length = 0));
  it("빠진 단계를 순서대로 한 번씩만 실행한다", () => {
    const st = memStore();
    expect(runMigrations(st, list)).toEqual(["v1", "v2", "v3"]);
    expect(currentSchema(st)).toBe(3);
    expect(runMigrations(st, list)).toEqual([]);
    expect(calls).toEqual([1, 2, 3]);
  });
  it("중간에 실패하면 그 앞 버전까지만 기억한다", () => {
    const st = memStore();
    const bad: Migration[] = [
      list[0],
      {
        version: 2,
        name: "bad",
        run: () => {
          throw new Error("x");
        },
      },
      list[2],
    ];
    expect(runMigrations(st, bad)).toEqual(["v1"]);
    expect(currentSchema(st)).toBe(1);
  });
  it("기본 단계: unit 이 없는 예전 프로필은 1단원으로, 깨진 프로필은 지운다", () => {
    const st = memStore({
      "pkr_edu_profile:a": JSON.stringify({ grade: 3 }),
      "pkr_edu_profile:b": "{깨짐",
      "pkr_edu_profile:c": JSON.stringify({ unit: 4 }),
    });
    runMigrations(st);
    expect(JSON.parse(st.getItem("pkr_edu_profile:a") ?? "").unit).toBe(1);
    expect(st.getItem("pkr_edu_profile:b")).toBeNull();
    expect(JSON.parse(st.getItem("pkr_edu_profile:c") ?? "").unit).toBe(4);
  });
});

describe("세이브 충돌 해결 (#174)", () => {
  const local = { points: 500, solved: 40, perfect: 10, bestWave: 12, bestStreak: 6, updatedAt: 9 };
  it("서버 점수에 못 올린 점수를 더하고, 최고 기록은 큰 쪽", () => {
    const r = resolveSubject(local, { points: 300, solved: 50, perfect: 5, best_wave: 8, best_streak: 9 }, 120);
    expect(r).toEqual({ points: 420, solved: 50, perfect: 10, bestWave: 12, bestStreak: 9, updatedAt: 9 });
  });
  it("음수 대기 점수는 무시하고 perfect 가 없어도 된다", () => {
    expect(resolveSubject(local, { points: 1, solved: 0, best_wave: 0, best_streak: 0 }, -5).points).toBe(1);
  });
});

describe("백업·복구 (#98)", () => {
  const profile = { ...DEFAULT_PROFILE, school: { code: "manual:시험", name: "시험초", region: "x" }, className: "1" };
  it("내보낸 파일을 그대로 복구한다", () => {
    const stats = emptyAllStats();
    stats.math.points = 77;
    const r = parseBackup(makeBackup(profile, stats, 5));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.stats.math.points).toBe(77);
      expect(r.profile?.className).toBe("1");
    }
  });
  it("백업이 아닌 파일·새 버전·잘못된 설정은 거부한다", () => {
    expect(parseBackup("not json").ok).toBe(false);
    expect(parseBackup('{"format":"other"}').ok).toBe(false);
    expect(parseBackup('{"format":"pkr-edu-backup","version":99}').ok).toBe(false);
    const bad = JSON.stringify({ format: "pkr-edu-backup", version: 1, profile: { ...profile, grade: 99 }, stats: {} });
    expect(parseBackup(bad).ok).toBe(false);
  });
  it("음수·글자가 섞인 기록은 0으로 고친다", () => {
    const f = JSON.stringify({
      format: "pkr-edu-backup",
      version: 1,
      profile: null,
      stats: { kor: { points: -4, solved: "x", bestWave: 3.7 } },
    });
    const r = parseBackup(f);
    expect(r.ok && r.stats.kor).toMatchObject({ points: 0, solved: 0, bestWave: 3 });
  });
});

describe("부정행위 의심 감지 (#97)", () => {
  const fast = { promptLength: 40, ms: 200, correct: true };
  const ok = { promptLength: 40, ms: minHumanMs(40) + 1, correct: true };
  it("긴 문제일수록 최소 시간이 길다", () => {
    expect(minHumanMs(100)).toBeGreaterThan(minHumanMs(10));
  });
  it("정상 풀이와 가끔 빠른 정답은 괜찮다", () => {
    expect(assessRecent([ok, fast, ok, fast, ok, fast]).suspicious).toBe(false);
  });
  it("너무 빠른 정답이 연달아 5번이면 의심한다", () => {
    expect(assessRecent([fast, fast, fast, fast, fast]).suspicious).toBe(true);
  });
  it("오답이 끼면 끊어진다", () => {
    expect(assessRecent([fast, fast, fast, { ...fast, correct: false }, fast, fast]).suspicious).toBe(false);
  });
});

describe("개인정보 삭제 (#60)", () => {
  it("내 계정 것만 지우고 다른 계정은 남긴다", () => {
    const st = memStore({
      "pkr_edu_profile:me": "1",
      "pkr_edu_stats:me": "1",
      "pkr_edu_queue:me": "1",
      "pkr_edu_profile:other": "1",
      pkr_edu_uid: "keep",
    });
    expect(eraseLocalData(st, "me")).toBe(3);
    expect(st.keys().sort()).toEqual(["pkr_edu_profile:other", "pkr_edu_uid"]);
  });
  it("이름이 없으면 모든 계정의 학습 데이터를 지운다", () => {
    const st = memStore({ "pkr_edu_profile:a": "1", "pkr_edu_stats:b": "1", x: "1" });
    expect(eraseLocalData(st)).toBe(2);
    expect(st.keys()).toEqual(["x"]);
  });
});

describe("요청 캐시 (#172)", () => {
  beforeEach(() => clearRequestCache());
  it("시간 안에는 다시 묻지 않고, 지나면 다시 묻는다", async () => {
    let t = 0;
    const load = vi.fn(async () => ++t);
    expect(await cached("k", load, 100, () => clock)).toBe(1);
    expect(await cached("k", load, 100, () => clock)).toBe(1);
    clock += 150;
    expect(await cached("k", load, 100, () => clock)).toBe(2);
    expect(load).toHaveBeenCalledTimes(2);
  });
  it("동시에 같은 요청은 한 번만 보낸다", async () => {
    const load = vi.fn(async () => "v");
    const [a, b] = await Promise.all([cached("p", load), cached("p", load)]);
    expect([a, b]).toEqual(["v", "v"]);
    expect(load).toHaveBeenCalledTimes(1);
  });
  it("실패는 기억하지 않는다", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce("ok");
    await expect(cached("f", load)).rejects.toThrow("x");
    expect(await cached("f", load)).toBe("ok");
  });
  it("실패가 이어지면 기다림이 늘고 60초에서 멈춘다", () => {
    expect([1, 2, 3, 4].map(backoffMs)).toEqual([1000, 2000, 4000, 8000]);
    expect(backoffMs(20)).toBe(60_000);
    expect(backoffMs(0)).toBe(1000);
  });
});
let clock = 0;
