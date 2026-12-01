import type { BattleScene } from "#app/battle-scene";
import { LIBRARY_OVERLAY_ID, showLibrary } from "#app/edu/extra/library-ui";
import { buildPractice, gameTypeChart, runPractice } from "#app/edu/extra/practice";
import { PRACTICE_SETS } from "#app/edu/extra/practice-bank";
import { loadWallet } from "#app/edu/game/wallet";
import { choiceQ } from "#app/edu/question";
import { loadCounters } from "#app/edu/world/counters";
import { buildMuseum } from "#app/edu/world/museum";
import { globalScene, initGlobalScene } from "#app/globals/global-scene";
import type { MathGateOptions } from "#app/math/math-gate-ui";
import { OVERLAY_ID, showMathGate } from "#app/math/math-gate-ui";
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
const result = (perfect: boolean) => ({ perfect, misses: perfect ? 0 : 1, hints: 0, level: 2, kind: "x", timeouts: 0 });

describe("도서관 연습", () => {
  beforeEach(installStorage);
  afterEach(() => {
    document.body.innerHTML = "";
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    vi.unstubAllGlobals();
  });

  it("세트마다 겹치지 않는 5문제를 만든다", () => {
    for (const s of PRACTICE_SETS) {
      const qs = buildPractice(s.id, seeded(11), 5, () => 2);
      expect(qs.length, s.id).toBe(s.id === "steps" ? 6 : 5); // 서술형은 3묶음 × 2단계
      expect(new Set(qs.map(q => `${q.prompt}|${q.speak ?? ""}`)).size, s.id).toBe(qs.length);
    }
    expect(() => buildPractice("nope", seeded(1))).toThrow();
  });
  it("끝까지 풀면 학습 포인트가 쌓이고 연습 횟수가 올라간다", async () => {
    const show = vi.fn(async (_o: MathGateOptions) => result(true));
    const r = await runPractice({ username: "u", setId: "history", rng: seeded(2), show });
    expect(r).toEqual({ total: 5, correct: 5 });
    expect(show).toHaveBeenCalledTimes(5);
    expect(loadWallet("u").points).toBeGreaterThan(10);
    expect(loadCounters("u").practiceDone).toBe(1);
    await runPractice({ username: "u", setId: "brain", rng: seeded(3), show: async () => result(false) });
    expect(loadCounters("u").practiceDone).toBe(2);
  });
  it("틀리면 한 번에 맞힌 수에 반영된다", async () => {
    const r = await runPractice({
      username: "u",
      setId: "coding",
      rng: seeded(4),
      count: 3,
      show: async () => result(false),
    });
    expect(r).toEqual({ total: 3, correct: 0 });
  });
  it("박물관에 도서관 연습 횟수가 보인다", async () => {
    await runPractice({ username: "u", setId: "hanja", rng: seeded(5), show: async () => result(true) });
    const e = buildMuseum("u").find(x => x.name === "도서관 연습")!;
    expect(e.have).toBe(true);
    expect(e.note).toBe("1번");
  });
  it("게임 장면이 없으면 타입표를 못 얻는다(undefined), 있으면 실제 표를 준다", async () => {
    const saved = globalScene;
    try {
      // (다른 시험 파일이 남긴 게임 장면이 있을 수 있어서, 이 시험이 직접 없앴다가 되돌린다)
      initGlobalScene(undefined as unknown as BattleScene);
      expect(await gameTypeChart()).toBeUndefined();
      initGlobalScene({ gameMode: { challenges: [] } } as unknown as BattleScene);
      const mult = await gameTypeChart();
      expect(mult?.(10, 9)).toBe(2); // 물 → 불꽃
    } finally {
      initGlobalScene(saved);
    }
  });
});

describe("도서관 허브 화면", () => {
  beforeEach(installStorage);
  afterEach(() => {
    document.body.innerHTML = "";
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    vi.unstubAllGlobals();
  });
  const btn = (id: string) => document.querySelector<HTMLButtonElement>(`#${LIBRARY_OVERLAY_ID} [data-set="${id}"]`)!;
  const text = () => document.getElementById(LIBRARY_OVERLAY_ID)!.textContent!;

  it("세트 13개 버튼이 있고, 누르면 그 세트를 풀고 결과를 알려 준다", async () => {
    const run = vi.fn().mockResolvedValue({ total: 5, correct: 4 });
    void showLibrary({ username: "u", run });
    expect(document.querySelectorAll(`#${LIBRARY_OVERLAY_ID} [data-set]`)).toHaveLength(13);
    btn("history").click();
    await vi.waitFor(() => expect(run).toHaveBeenCalledWith({ username: "u", setId: "history" }));
    await vi.waitFor(() => expect(text()).toContain("한국사 연습 끝! 5문제 중 4문제"));
  });
  it("타입 상성은 게임 안에서만: 게임 장면이 없으면 안내만 한다", async () => {
    const saved = globalScene;
    try {
      initGlobalScene(undefined as unknown as BattleScene);
      const run = vi.fn();
      void showLibrary({ username: "u", run });
      btn("types").click();
      await vi.waitFor(() => expect(text()).toContain("게임 안에서만"));
      expect(run).not.toHaveBeenCalled();
    } finally {
      initGlobalScene(saved);
    }
  });
  it("게임 장면이 있으면 실제 타입표를 넘겨 연습을 시작한다", async () => {
    const saved = globalScene;
    try {
      initGlobalScene({ gameMode: { challenges: [] } } as unknown as BattleScene);
      const run = vi.fn().mockResolvedValue({ total: 5, correct: 5 });
      void showLibrary({ username: "u", run });
      btn("types").click();
      await vi.waitFor(() => expect(run).toHaveBeenCalled());
      expect(run.mock.calls[0][0]).toMatchObject({ username: "u", setId: "types" });
      expect(typeof run.mock.calls[0][0].typeMult).toBe("function");
    } finally {
      initGlobalScene(saved);
    }
  });
});

describe("관문 화면: 그림 문제와 한국어 받아쓰기 소리", () => {
  const speakFn = vi.fn();
  beforeEach(() => {
    Object.defineProperty(window, "speechSynthesis", {
      value: { speak: speakFn, cancel: vi.fn() },
      configurable: true,
    });
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        lang = "";
        rate = 1;
        constructor(public text: string) {}
      },
    );
    localStorage.removeItem("pkr_edu_a11y");
  });
  afterEach(() => {
    speakFn.mockClear();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(window, "speechSynthesis");
    document.getElementById(OVERLAY_ID)?.remove();
  });
  const open = (q: ReturnType<typeof choiceQ>) =>
    showMathGate({ wave: 3, lang: "ko", names: [], streak: 0, bonus: 1, question: () => q, rng: seeded(1) });
  const base = { subject: "kor", kind: "x", category: "시험", level: 1 } as const;

  it("그림이 있는 문제는 문제 아래에 그림이 그려진다", () => {
    const q = {
      ...choiceQ(seeded(1), base, "몇 시일까요?", "3시", ["4시", "5시", "6시"], "힌트", "해설"),
      figure: { kind: "clock", hour: 3, minute: 0 } as const,
    };
    void open(q);
    expect(document.querySelector(`#${OVERLAY_ID} .mg-q .mg-figure svg`)).not.toBeNull();
    expect(document.querySelector(`#${OVERLAY_ID} .mg-q svg`)!.getAttribute("aria-label")).toBe("시계 3시 0분");
  });
  it("그림이 없는 문제에는 그림 칸이 없다", () => {
    void open(choiceQ(seeded(1), base, "1+1?", "2", ["1", "3", "4"], "힌트", "해설"));
    expect(document.querySelector(`#${OVERLAY_ID} .mg-figure`)).toBeNull();
  });
  it("한국어 낱말을 듣기 문제로 내면 한국어(ko-KR)로 읽어 준다", () => {
    const q = {
      ...choiceQ(seeded(1), base, "🔊 낱말을 듣고 고르세요.", "설거지", ["설겆이", "설거지이"], "힌트", "해설"),
      speak: "설거지",
    };
    void open(q);
    expect(speakFn.mock.calls[0][0]).toMatchObject({ text: "설거지", lang: "ko-KR" });
  });
});

describe("보강: 사회·과학·서술형 연습 세트(#4, #6)", () => {
  it("사회·과학 세트는 해당 과목 문제만 나온다", async () => {
    const { makePracticeQuestion } = await import("#app/edu/extra/practice-bank");
    for (let s = 1; s <= 60; s++) {
      expect(makePracticeQuestion("social", seeded(s)).category).toBe("사회");
      expect(makePracticeQuestion("science", seeded(s)).category).toBe("과학");
    }
  });
  it("서술형 세트: 2단계가 한 묶음으로 1단계 → 2단계 순서로 나오고, 2단계 문제는 앞 단계 답을 알려 준다", () => {
    for (let s = 1; s <= 50; s++) {
      const qs = buildPractice("steps", seeded(s), 5);
      expect(qs).toHaveLength(6); // 3묶음 × 2단계
      for (let i = 0; i < qs.length; i += 2) {
        expect(qs[i].prompt).toContain("[1단계]");
        expect(qs[i + 1].prompt).toContain("[2단계]");
        expect(qs[i + 1].prompt).toContain(String(qs[i].answer));
      }
      expect(new Set(qs.filter((_, i) => i % 2 === 0).map(q => q.prompt)).size).toBe(3); // 같은 묶음이 겹치지 않는다
    }
  });
});

describe("English UI: 도서관", () => {
  beforeEach(installStorage);
  afterEach(() => {
    document.body.innerHTML = "";
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    vi.unstubAllGlobals();
  });
  it("영어로 바꾸면 도서관 이름과 모든 연습 세트 이름이 영어로 보인다", async () => {
    const { setLang } = await import("#app/edu/i18n/lang");
    setLang("en");
    try {
      void showLibrary({ username: "u", run: vi.fn() });
      const t = document.getElementById(LIBRARY_OVERLAY_ID)!.textContent!;
      expect(t).toContain("Library");
      expect(t).toContain("Follow the robot");
      expect(t).not.toContain("로봇 명령");
      for (const name of [
        "Korean history",
        "Hanja",
        "Reading",
        "Dictation",
        "English spelling",
        "Thinking math",
        "Coding basics",
        "Figures & graphs",
        "Social studies",
        "Science",
        "Step-by-step problems",
        "Type matchups",
        "Weather & fields",
      ]) {
        expect(t, name).toContain(name);
      }
    } finally {
      setLang("ko");
    }
  });
});
