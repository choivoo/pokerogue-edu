import { buy, loadWallet } from "#app/edu/game/wallet";
import { recordAttempt } from "#app/edu/learn/history";
import { DEFAULT_PROFILE } from "#app/edu/profile";
import { emptyAllStats, saveStats } from "#app/edu/stats";
import { runBoss, showBossResult } from "#app/edu/world/boss";
import { AVATARS, applyTheme, buyAvatar, buyTheme, equipAvatar, equipTheme, THEMES } from "#app/edu/world/cosmetics";
import { DEFAULT_COUNTERS, loadCounters, updateCounters } from "#app/edu/world/counters";
import { DRESSUP_OVERLAY_ID, showDressUp } from "#app/edu/world/dressup-ui";
import { buildMuseum, MUSEUM_OVERLAY_ID, showMuseum } from "#app/edu/world/museum";
import { FREE_TRACKS, MUSIC_OVERLAY_ID, showMusic, TRACKS, unlockedTracks } from "#app/edu/world/music";
import { photoFileName, takePhoto } from "#app/edu/world/photo";
import { showZoneBanner, ZONE_BANNER_ID } from "#app/edu/world/zone-ui";
import {
  bossPassCount,
  bossQuestionCount,
  bossReward,
  isBossFloor,
  isZoneStart,
  ZONE_SIZE,
  ZONES,
  zoneFor,
  zonesReached,
} from "#app/edu/world/zones";
import { seeded } from "#test/math/seeded-rng";
import { existsSync } from "node:fs";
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
  document.documentElement.removeAttribute("style");
  document.documentElement.className = "";
  vi.unstubAllGlobals();
};
const give = (u: string, points: number) => localStorage.setItem(`pkr_edu_wallet:${u}`, JSON.stringify({ points }));

describe("지역과 보스 규칙", () => {
  it("8개 지역, 25층마다 바뀌고 200층 너머는 마지막 지역", () => {
    expect(ZONES).toHaveLength(8);
    expect([1, 25, 26, 50, 51, 200, 201, 999].map(f => zoneFor(f).no)).toEqual([1, 1, 2, 2, 3, 8, 8, 8]);
    expect(zoneFor(0).no).toBe(1);
    expect(new Set(ZONES.map(z => z.name)).size).toBe(8);
  });
  it("지역 시작 층과 보스 층", () => {
    expect([1, 2, 26, 51, 176, 201].map(isZoneStart)).toEqual([true, false, true, true, true, false]);
    expect([24, 25, 26, 50, 200, 225, 0].map(isBossFloor)).toEqual([false, true, false, true, true, false, false]);
  });
  it("보스 문제 수(3~5), 격파 기준 60%, 보상", () => {
    expect(ZONES.map(bossQuestionCount)).toEqual([3, 3, 3, 4, 4, 4, 5, 5]);
    expect([3, 4, 5].map(bossPassCount)).toEqual([2, 3, 3]);
    expect(bossReward(ZONES[0])).toBe(20);
    expect(bossReward(ZONES[7])).toBe(160);
  });
  it("닿은 지역", () => {
    expect(zonesReached(0)).toEqual([]);
    expect(zonesReached(1)).toEqual([1]);
    expect(zonesReached(26)).toEqual([1, 2]);
    expect(zonesReached(500)).toHaveLength(8);
  });
  it("모든 지역의 음악 이름이 실제 음악 파일로 있다", () => {
    for (const z of ZONES) {
      expect(existsSync(`assets/audio/bgm/${z.bgm}.mp3`), z.bgm).toBe(true);
    }
    for (const t of FREE_TRACKS) {
      expect(existsSync(`assets/audio/bgm/${t.key}.mp3`), t.key).toBe(true);
    }
  });
});

describe("보스 퀴즈", () => {
  beforeEach(installStorage);
  afterEach(cleanup);
  const profile = { ...DEFAULT_PROFILE, subject: "math" as const, grade: 3, semester: 1 };
  const result = (perfect: boolean) => ({
    perfect,
    misses: perfect ? 0 : 1,
    hints: 0,
    level: 2,
    kind: "x",
    timeouts: 0,
  });

  it("보스 층이 아니면 아무것도 하지 않는다", async () => {
    const show = vi.fn();
    expect(await runBoss({ username: "u", profile, floor: 24, show })).toBeNull();
    expect(show).not.toHaveBeenCalled();
  });
  it("3문제 중 2문제를 한 번에 맞히면 이긴다(보상·기록), 1문제면 진다", async () => {
    let n = 0;
    const win = await runBoss({
      username: "u",
      profile,
      floor: 25,
      rng: seeded(1),
      show: async () => result(n++ !== 0),
    });
    expect(win).toMatchObject({ zone: 1, total: 3, correct: 2, won: true, reward: 20 });
    expect(loadCounters("u").bossesCleared).toEqual([1]);
    expect(loadWallet("u").points).toBeGreaterThan(0);
    const points = loadWallet("u").points;
    let m = 0;
    const lose = await runBoss({
      username: "v",
      profile,
      floor: 50,
      rng: seeded(2),
      show: async () => result(m++ === 0),
    });
    expect(lose).toMatchObject({ zone: 2, correct: 1, won: false, reward: 0 });
    expect(loadCounters("v").bossesCleared).toEqual([]);
    expect(loadWallet("v").points).toBe(0);
    expect(points).toBeGreaterThan(0);
  });
  it("같은 보스를 또 이겨도 기록은 한 번만 남는다", async () => {
    for (let i = 0; i < 2; i++) {
      await runBoss({ username: "u", profile, floor: 25, rng: seeded(3), show: async () => result(true) });
    }
    expect(loadCounters("u").bossesCleared).toEqual([1]);
  });
  it("결과 카드: 이기면 포인트, 지면 격려, 눌러서 닫힌다", () => {
    showBossResult({ zone: 1, total: 3, correct: 3, won: true, reward: 20 });
    expect(document.getElementById("edu-boss-result")!.textContent).toContain("+20");
    document.getElementById("edu-boss-result")!.click();
    expect(document.getElementById("edu-boss-result")).toBeNull();
    showBossResult({ zone: 2, total: 3, correct: 0, won: false, reward: 0 });
    expect(document.getElementById("edu-boss-result")!.textContent).toContain("계속 올라가요");
  });
});

describe("지역 안내 카드", () => {
  afterEach(cleanup);
  it("지역 시작 층에서만 뜨고, 보스 이름과 층을 알려 준다", () => {
    expect(showZoneBanner(2)).toBe(false);
    expect(showZoneBanner(26)).toBe(true);
    const t = document.getElementById(ZONE_BANNER_ID)!.textContent!;
    expect(t).toContain("거울 호수");
    expect(t).toContain("50층");
    expect(t).toContain("물방울 마녀");
  });
});

describe("꾸미기", () => {
  beforeEach(installStorage);
  afterEach(cleanup);
  it("저장된 값이 깨져도 기본값으로 돌아온다", () => {
    localStorage.setItem("pkr_edu_counters:u", "{깨짐");
    expect(loadCounters("u")).toEqual(DEFAULT_COUNTERS);
    localStorage.setItem(
      "pkr_edu_counters:u",
      JSON.stringify({ theme: "hacker", avatar: "💀", themesOwned: [1, "sea"], bossesCleared: [3, 3, "x", 0] }),
    );
    expect(loadCounters("u")).toMatchObject({
      theme: "basic",
      avatar: "🙂",
      themesOwned: ["basic", "sea"],
      bossesCleared: [3],
    });
  });
  it("사기: 모자라면 못 사고, 사면 포인트가 줄고, 이미 있으면 다시 사지 않는다", () => {
    expect(buyTheme("u", "sea")).toBe("poor");
    give("u", 100);
    expect(buyTheme("u", "sea")).toBe("ok");
    expect(loadWallet("u").points).toBe(60);
    expect(buyTheme("u", "sea")).toBe("owned");
    expect(loadWallet("u").points).toBe(60);
    expect(buyTheme("u", "nope")).toBe("unknown");
    expect(buyAvatar("u", "🦊")).toBe("ok");
    expect(loadWallet("u").points).toBe(45);
    expect(buyAvatar("u", "💀")).toBe("unknown");
  });
  it("가진 것만 쓸 수 있고, 테마는 화면 색 변수에 적용된다", () => {
    expect(equipTheme("u", "night")).toBe(false);
    expect(equipAvatar("u", "🦊")).toBe(false);
    give("u", 100);
    buyTheme("u", "sea");
    expect(equipTheme("u", "sea")).toBe(true);
    expect(document.documentElement.style.getPropertyValue("--edu-accent")).toBe(
      THEMES.find(t => t.id === "sea")!.accent,
    );
    expect(document.documentElement.classList.contains("edu-theme-sea")).toBe(true);
    applyTheme("basic");
    expect(document.documentElement.classList.contains("edu-theme-sea")).toBe(false);
    expect(loadCounters("u").theme).toBe("sea");
  });
  it("모든 물건 값이 0 이상이고 기본은 공짜", () => {
    expect(THEMES[0].cost).toBe(0);
    expect(AVATARS[0].cost).toBe(0);
    expect([...THEMES, ...AVATARS].every(x => x.cost >= 0)).toBe(true);
  });
  it("꾸미기 가게 화면: 사고 쓰고 포인트가 줄어든다", async () => {
    give("u", 50);
    const done = showDressUp({ username: "u" });
    // (이모지가 들어간 속성 선택자는 시험 환경에서 못 찾는 경우가 있어서, 목록에서 값으로 찾는다)
    const btn = (k: "avatar" | "theme", v: string) =>
      [...document.querySelectorAll<HTMLButtonElement>(`#${DRESSUP_OVERLAY_ID} [data-${k}]`)].find(
        b => b.dataset[k] === v,
      )!;
    btn("avatar", "🦊").click();
    expect(loadCounters("u").avatar).toBe("🦊");
    expect(document.getElementById(DRESSUP_OVERLAY_ID)!.textContent).toContain("학습 포인트 35점");
    btn("avatar", "🐲").click(); // 60점: 모자람
    expect(document.getElementById(DRESSUP_OVERLAY_ID)!.textContent).toContain("모자라요");
    document.querySelector<HTMLButtonElement>(`#${DRESSUP_OVERLAY_ID} .go`)!.click();
    await vi.waitFor(async () =>
      expect(await Promise.race([done.then(() => "closed"), new Promise(r => setTimeout(() => r("wait"), 500))])).toBe(
        "closed",
      ),
    );
  });
});

describe("박물관", () => {
  beforeEach(installStorage);
  afterEach(cleanup);
  it("칭호·지역·보스·꾸미기·기록 목록을 만들고, 가진 것과 잠긴 것을 구분한다", () => {
    for (let i = 0; i < 12; i++) {
      recordAttempt("u", { at: i, subject: "math", kind: "분수", level: 1, perfect: true, misses: 0, hints: 0, ms: 0 });
    }
    const stats = emptyAllStats();
    stats.math.bestWave = 30;
    saveStats("u", stats);
    updateCounters("u", c => ({ ...c, bossesCleared: [1], dailyDone: 2 }));
    const e = buildMuseum("u");
    const by = (name: string) => e.find(x => x.name.includes(name))!;
    expect(by("분수 초보").have).toBe(true);
    expect(by("분수 달인").have).toBe(false);
    expect(by("분수 달인").note).toContain("지금 12번");
    expect(by("속삭이는 숲").have).toBe(true);
    expect(by("거울 호수").have).toBe(true); // 30층 ≥ 26층
    expect(by("영어 도시").have).toBe(false);
    expect(by("이끼 대장").have).toBe(true);
    expect(by("물방울 마녀").have).toBe(false);
    expect(by("오늘의 도전 완료").note).toBe("2번");
    expect(by("가장 높이 오른 층").note).toBe("30층");
    expect(new Set(e.map(x => x.section))).toEqual(new Set(["칭호", "지역", "보스", "꾸미기", "기록", "비밀"]));
  });
  it("기록이 하나도 없어도 열리고 모은 개수를 보여 준다", async () => {
    const done = showMuseum({ username: "nobody" });
    expect(document.getElementById(MUSEUM_OVERLAY_ID)!.textContent).toMatch(/모은 것 \d+ \/ \d+/);
    document.querySelector<HTMLButtonElement>(`#${MUSEUM_OVERLAY_ID} .go`)!.click();
    await vi.waitFor(async () =>
      expect(await Promise.race([done.then(() => "closed"), new Promise(r => setTimeout(() => r("wait"), 500))])).toBe(
        "closed",
      ),
    );
  });
});

describe("음악 감상실", () => {
  beforeEach(installStorage);
  afterEach(cleanup);
  it("처음부터 열린 곡 + 닿은 지역의 곡이 열린다", () => {
    expect(unlockedTracks(0)).toHaveLength(FREE_TRACKS.length);
    expect(unlockedTracks(26).map(t => t.key)).toContain("lake");
    expect(unlockedTracks(26).map(t => t.key)).not.toContain("metropolis");
    expect(unlockedTracks(500)).toHaveLength(TRACKS.length);
    expect(new Set(TRACKS.map(t => t.key)).size).toBe(TRACKS.length);
  });
  it("열린 곡만 재생 버튼이 있고, 누르면 그 곡을 재생하며 닫을 때 멈춘다", async () => {
    const stats = emptyAllStats();
    stats.kor.bestWave = 26;
    saveStats("u", stats);
    const player = { play: vi.fn(), stop: vi.fn() };
    const done = showMusic({ username: "u", player });
    const keys = [...document.querySelectorAll<HTMLButtonElement>(`#${MUSIC_OVERLAY_ID} [data-key]`)].map(
      b => b.dataset.key,
    );
    expect(keys).toContain("forest");
    expect(keys).toContain("lake");
    expect(keys).not.toContain("metropolis");
    document.querySelector<HTMLButtonElement>(`#${MUSIC_OVERLAY_ID} [data-key="lake"]`)!.click();
    expect(player.play).toHaveBeenCalledWith("lake");
    document.querySelector<HTMLButtonElement>(`#${MUSIC_OVERLAY_ID} .go`)!.click();
    expect(player.stop).toHaveBeenCalled();
    await vi.waitFor(async () =>
      expect(await Promise.race([done.then(() => "closed"), new Promise(r => setTimeout(() => r("wait"), 500))])).toBe(
        "closed",
      ),
    );
  });
});

describe("포토 모드", () => {
  it("파일 이름에 날짜와 시간이 들어간다", () => {
    expect(photoFileName(new Date(2026, 11, 3, 9, 5, 7))).toBe("pokerogue-edu-20261203-090507.png");
  });
  it("스냅샷을 받아 내려받기를 시작한다", async () => {
    const download = vi.fn();
    const snapshot = vi.fn((cb: (img: { src: string }) => void, _type?: string) =>
      cb({ src: "data:image/png;base64,AAAA" }),
    );
    expect(await takePhoto({ snapshot, download, now: new Date(2026, 0, 2, 3, 4, 5) })).toBe(true);
    expect(download).toHaveBeenCalledWith("data:image/png;base64,AAAA", "pokerogue-edu-20260102-030405.png");
    expect(snapshot.mock.calls[0][1]).toBe("image/png");
  });
  it("게임 화면이 없거나 스냅샷이 실패하면 false", async () => {
    expect(await takePhoto({ download: vi.fn() })).toBe(false); // 시험에서는 게임 화면이 없다
    expect(await takePhoto({ snapshot: cb => cb({ src: "" }), download: vi.fn() })).toBe(false);
    expect(
      await takePhoto({
        snapshot: () => {
          throw new Error("x");
        },
        download: vi.fn(),
      }),
    ).toBe(false);
  });
});
void [buy, ZONE_SIZE];
