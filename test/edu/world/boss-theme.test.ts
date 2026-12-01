import { DEFAULT_PROFILE } from "#app/edu/profile";
import { checkQuestionAnswer, type Question } from "#app/edu/question";
import { SEASON_LINES, STORY_OVERLAY_ID, seasonOf, showStory } from "#app/edu/story/story";
import { riddleQuestion, runBoss, themeQuestion } from "#app/edu/world/boss";
import { showZoneBanner, ZONE_BANNER_ID } from "#app/edu/world/zone-ui";
import { ZONES } from "#app/edu/world/zones";
import { seeded } from "#test/math/seeded-rng";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function installStorage(): void {
  const m = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
  });
}

describe("보스 수수께끼 (#115)", () => {
  it("모든 지역의 수수께끼가 4지선다이고 정답이 오답과 겹치지 않는다", () => {
    for (const z of ZONES) {
      expect(new Set([z.riddle.a, ...z.riddle.wrong]).size, z.name).toBe(4);
      expect(z.riddle.q.length, z.name).toBeGreaterThan(15);
      expect(z.riddle.q, z.name).not.toContain(z.riddle.a); // 정답이 문제에 그대로 들어 있지 않다
      for (let s = 1; s <= 20; s++) {
        const q = riddleQuestion(z, seeded(s));
        expect(q.choices).toHaveLength(4);
        expect(q.choices![q.answer]).toBe(z.riddle.a);
        expect(q.kind).toBe("boss-riddle");
        expect(q.prompt).toContain(z.boss.name);
        expect(checkQuestionAnswer(q, String(q.answer + 1))).toBe(true);
      }
    }
  });
});

describe("지역 테마 (#113)", () => {
  it("지역마다 테마가 있고, 8개 지역의 테마가 서로 다르다", () => {
    expect(new Set(ZONES.map(z => z.theme.id)).size).toBe(8);
    expect(ZONES.every(z => z.theme.name.length > 1)).toBe(true);
  });
  it("지역 테마 문제는 그 테마의 문제다 (지역마다 100번)", () => {
    const expectKind: Record<string, RegExp> = {
      reading: /^reading$/,
      brain: /^brain$/,
      spelling: /^spelling$/,
      field: /^field$/,
      history: /^history$/,
      figure: /^figure-/,
      science: /^sci-quiz$/,
      coding: /^coding$/,
    };
    for (const z of ZONES) {
      for (let s = 1; s <= 100; s++) {
        const q: Question = themeQuestion(z, seeded(s));
        expect(q.kind, `${z.name}/${z.theme.id}`).toMatch(expectKind[z.theme.id]);
        expect(q.prompt.length).toBeGreaterThan(3);
      }
    }
  });
});

describe("보스 퀴즈 구성", () => {
  beforeEach(installStorage);
  afterEach(() => vi.unstubAllGlobals());
  const profile = { ...DEFAULT_PROFILE, subject: "math" as const, grade: 3, semester: 1 };
  it("1번은 수수께끼, 2번은 지역 테마, 나머지는 내 학습 설정 문제 (4~5문제 지역도)", async () => {
    for (const floor of [25, 100, 175]) {
      const kinds: string[] = [];
      let count = 0;
      const r = await runBoss({
        username: "u",
        profile,
        floor,
        rng: seeded(floor),
        show: async o => {
          const q = o.question!();
          kinds.push(q.kind);
          count++;
          return { perfect: true, misses: 0, hints: 0, level: 2, kind: q.kind, timeouts: 0 };
        },
      });
      expect(r!.total).toBe(count);
      expect(kinds[0]).toBe("boss-riddle");
      const themeId = ZONES[floor / 25 - 1].theme.id;
      expect(kinds[1]).toMatch(
        themeId === "figure" ? /^figure-/ : themeId === "science" ? /^sci-quiz$/ : new RegExp(`^${themeId}$`),
      );
      expect(kinds.slice(2).every(k => !k.startsWith("boss-") && k !== themeId)).toBe(true);
    }
  });
});

describe("지역 안내 카드에 테마가 보인다", () => {
  afterEach(() => (document.body.innerHTML = ""));
  it("보스 이름과 테마 이름", () => {
    showZoneBanner(51);
    const t = document.getElementById(ZONE_BANNER_ID)!.textContent!;
    expect(t).toContain("영어 도시");
    expect(t).toContain("간판 도깨비");
    expect(t).toContain("수수께끼");
    expect(t).toContain("「영어 철자」");
  });
});

describe("계절 이야기 (#116)", () => {
  afterEach(() => (document.body.innerHTML = ""));
  it("달에 따라 계절이 정해진다(경계 포함)", () => {
    const m = (n: number) => seasonOf(new Date(2026, n - 1, 15));
    expect([1, 2, 3, 5, 6, 8, 9, 11, 12].map(m)).toEqual([
      "winter",
      "winter",
      "spring",
      "spring",
      "summer",
      "summer",
      "autumn",
      "autumn",
      "winter",
    ]);
    expect(Object.keys(SEASON_LINES)).toHaveLength(4);
  });
  it("이야기 카드에 지금 계절의 한 줄이 붙고, 계절마다 다르다", () => {
    const seen = new Set<string>();
    for (const month of [4, 7, 10, 1]) {
      showStory(10, new Date(2026, month - 1, 10));
      const t = document.getElementById(STORY_OVERLAY_ID)!.textContent!;
      expect(t).toContain("한소리 선생님");
      seen.add(t.split("\n").pop() ?? "");
      expect(t).toContain(SEASON_LINES[seasonOf(new Date(2026, month - 1, 10))]);
    }
    expect(seen.size).toBe(4);
  });
});
