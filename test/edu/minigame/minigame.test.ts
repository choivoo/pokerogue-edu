import { buySkipReview, isReviewSkipped, SHOP } from "#app/edu/game/shop";
import { loadWallet } from "#app/edu/game/wallet";
import { buildRace, loadBest, raceScore, runRace } from "#app/edu/minigame/gugu";
import { flip, isWon, loadBestMoves, MEMORY_OVERLAY_ID, newGame, showMemory } from "#app/edu/minigame/memory";
import { bestOf, editDistance, SPEAKING_OVERLAY_ID, showSpeaking, similarity, stars } from "#app/edu/minigame/speaking";
import { checkQuestionAnswer } from "#app/edu/question";
import { seeded } from "#test/math/seeded-rng";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function installStorage(): void {
  const m = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  });
}
const cleanup = () => {
  document.body.innerHTML = "";
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
  vi.unstubAllGlobals();
};

describe("구구단 레이스", () => {
  beforeEach(installStorage);
  afterEach(cleanup);
  it("10문제, 곱셈 정답이 맞고 같은 문제가 연달아 나오지 않는다", () => {
    const qs = buildRace(seeded(5));
    expect(qs).toHaveLength(10);
    qs.forEach((q, i) => {
      const [a, b] = q.prompt.match(/\d+/g)!.map(Number);
      expect(q.answer).toBe(a * b);
      expect(checkQuestionAnswer(q, String(a * b))).toBe(true);
      if (i > 0) {
        expect(q.prompt).not.toBe(qs[i - 1].prompt);
      }
    });
  });
  it("점수 = 걸린 시간 + 틀린 횟수 × 5, 더 낮은 점수만 새 기록", async () => {
    expect(raceScore(30, 2)).toBe(40);
    let t = 0;
    const now = () => t;
    const make = (ms: number, misses: number) => ({
      username: "u",
      rng: seeded(1),
      now: () => {
        const v = t;
        t += ms; // 첫 호출은 시작, 두 번째는 끝
        return v;
      },
      show: vi.fn(async () => ({
        perfect: misses === 0,
        misses: 0,
        hints: 0,
        level: 1,
        kind: "gugu-race",
        timeouts: 0,
      })),
    });
    void now;
    const a = make(20_000, 0);
    const r1 = await runRace(a);
    expect(r1).toMatchObject({ seconds: 20, misses: 0, score: 20, newRecord: true });
    expect(a.show).toHaveBeenCalledTimes(10);
    const r2 = await runRace(make(30_000, 0));
    expect(r2.newRecord).toBe(false);
    expect(loadBest("u")?.score).toBe(20);
    const r3 = await runRace(make(10_000, 0));
    expect(r3.newRecord).toBe(true);
    expect(loadBest("u")?.score).toBe(10);
  });
  it("틀린 횟수가 점수에 더해진다", async () => {
    let t = 0;
    const r = await runRace({
      username: "v",
      rng: seeded(2),
      now: () => {
        const v = t;
        t += 12_000;
        return v;
      },
      show: vi.fn(async () => ({ perfect: false, misses: 1, hints: 0, level: 1, kind: "gugu-race", timeouts: 0 })),
    });
    expect(r).toMatchObject({ seconds: 12, misses: 10, score: 62 });
  });
});

describe("짝 맞추기", () => {
  beforeEach(installStorage);
  afterEach(cleanup);
  it("카드 12장, 영어 6장·뜻 6장, 같은 짝끼리 pair 번호가 같다", () => {
    const g = newGame(seeded(3));
    expect(g.cards).toHaveLength(12);
    expect(g.cards.filter(c => c.lang === "en")).toHaveLength(6);
    const pairs = new Map<number, number>();
    g.cards.forEach(c => pairs.set(c.pair, (pairs.get(c.pair) ?? 0) + 1));
    expect([...pairs.values()].every(n => n === 2)).toBe(true);
    expect(new Set(g.cards.map(c => c.id)).size).toBe(12);
  });
  it("뒤집기 규칙: 맞으면 유지, 틀리면 다음 클릭 때 닫힘, 같은 카드·맞춘 카드는 무시", () => {
    let g = newGame(seeded(3));
    const a = g.cards[0];
    const mate = g.cards.find(c => c.pair === a.pair && c.id !== a.id)!;
    const other = g.cards.find(c => c.pair !== a.pair)!;
    g = flip(g, a.id);
    expect(flip(g, a.id)).toBe(g); // 같은 카드 또 누름
    g = flip(g, other.id);
    expect(g.moves).toBe(1);
    expect(g.open).toHaveLength(2); // 안 맞음: 보이는 채로
    g = flip(g, mate.id); // 새 시도: 앞의 두 장은 닫힌다
    expect(g.open).toEqual([mate.id]);
    g = flip(g, a.id);
    expect(g.matched.has(a.id) && g.matched.has(mate.id)).toBe(true);
    expect(g.moves).toBe(2);
    expect(flip(g, a.id)).toBe(g); // 맞춘 카드는 무시
    expect(flip(g, 999)).toBe(g);
  });
  it("모두 맞히면 끝(isWon), 같은 언어끼리는 짝이 아니다", () => {
    let g = newGame(seeded(4), 2);
    for (let p = 0; p < 2; p++) {
      const [x, y] = g.cards.filter(c => c.pair === p);
      g = flip(flip(g, x.id), y.id);
    }
    expect(isWon(g)).toBe(true);
    expect(g.moves).toBe(2);
  });
  it("화면: 모두 맞히면 기록이 저장되고 더 적을 때만 갱신된다", async () => {
    const rng = seeded(8);
    const done = showMemory({ username: "u", rng });
    const g = newGame(seeded(8)); // 같은 난수로 같은 배치
    const btn = (id: number) => document.querySelector<HTMLButtonElement>(`#${MEMORY_OVERLAY_ID} [data-id="${id}"]`)!;
    for (let p = 0; p < 6; p++) {
      const [x, y] = g.cards.filter(c => c.pair === p);
      btn(x.id).click();
      btn(y.id).click();
    }
    expect(document.getElementById(MEMORY_OVERLAY_ID)!.textContent).toContain("6번 만에 끝");
    expect(loadBestMoves("u")).toBe(6);
    document.querySelector<HTMLButtonElement>(`#${MEMORY_OVERLAY_ID} .go`)!.click();
    await vi.waitFor(async () =>
      expect(await Promise.race([done, new Promise(r => setTimeout(() => r("wait"), 400))])).toMatchObject({
        moves: 6,
        best: 6,
      }),
    );
  });
});

describe("영어 말하기 채점", () => {
  it("편집 거리와 유사도", () => {
    expect(editDistance("kitten", "sitting")).toBe(3);
    expect(similarity("Apple", "apple!")).toBe(1);
    expect(similarity("apple", "")).toBe(0);
    expect(similarity("apple", "appel")).toBeCloseTo(0.6, 1);
  });
  it("별: 90%↑ 3개, 70%↑ 2개, 40%↑ 1개, 그 아래 0개", () => {
    expect([1, 0.9, 0.89, 0.7, 0.69, 0.4, 0.39].map(stars)).toEqual([3, 3, 2, 2, 1, 1, 0]);
  });
  it("후보 중 가장 비슷한 말로 채점한다", () => {
    expect(bestOf("banana", ["bandana", "banana", "bonanza"])).toBe(1);
    expect(bestOf("x", [])).toBe(0);
  });
});

describe("영어 말하기 화면", () => {
  afterEach(cleanup);
  const msg = () => document.querySelector(`#${SPEAKING_OVERLAY_ID} .ek-msg`)!.textContent!;
  const btn = (t: string) =>
    [...document.querySelectorAll<HTMLButtonElement>(`#${SPEAKING_OVERLAY_ID} button`)].find(b =>
      b.textContent?.includes(t),
    )!;
  it("정확히 읽으면 별 3개를 받고, 그만하면 모은 별을 돌려준다", async () => {
    const rng = seeded(2);
    let target = "";
    const listen = vi.fn(async () => [target]);
    const done = showSpeaking({ rng, listen });
    target = document.querySelector(`#${SPEAKING_OVERLAY_ID} .sp-word`)!.textContent!;
    btn("말하기").click();
    await vi.waitFor(() => expect(msg()).toContain("⭐⭐⭐"));
    btn("그만하기").click();
    await expect(done).resolves.toBe(3);
  });
  it("소리를 못 들으면 안내하고 별은 0개", async () => {
    const done = showSpeaking({ rng: seeded(2), listen: async () => [] });
    btn("말하기").click();
    await vi.waitFor(() => expect(msg()).toContain("소리를 못 들었어요"));
    btn("그만하기").click();
    await expect(done).resolves.toBe(0);
  });
  it("음성 인식이 없는 기기에서는 안내만 한다", async () => {
    const done = showSpeaking({ rng: seeded(2) });
    btn("말하기").click();
    expect(msg()).toContain("지원하지 않아요");
    btn("그만하기").click();
    await done;
  });
});

describe("상점: 복습 쉬는 날", () => {
  beforeEach(installStorage);
  afterEach(cleanup);
  const NOW = new Date(2026, 11, 3, 10).getTime();
  it("포인트가 모자라면 못 사고, 사면 오늘만 적용되고, 같은 날 또 사도 포인트가 빠지지 않는다", () => {
    expect(SHOP.find(i => i.id === "skipReview")!.cost).toBe(20);
    expect(buySkipReview("u", NOW)).toBe("poor");
    localStorage.setItem("pkr_edu_wallet:u", JSON.stringify({ points: 50 }));
    expect(buySkipReview("u", NOW)).toBe("ok");
    expect(loadWallet("u").points).toBe(30);
    expect(isReviewSkipped("u", NOW)).toBe(true);
    expect(buySkipReview("u", NOW)).toBe("already");
    expect(loadWallet("u").points).toBe(30);
    expect(isReviewSkipped("u", NOW + 86_400_000)).toBe(false);
  });
});
