import { applyA11y, effectiveRule, loadA11y, saveA11y } from "#app/edu/care/a11y-store";
import {
  COLORBLIND_NAMES,
  DEFAULT_A11Y,
  nextColorBlind,
  nextTouchScale,
  normalizeA11y,
  PALETTES,
  supportRule,
  TOUCH_STEPS,
} from "#app/edu/care/care";
import {
  GLOSSARY,
  HELP_OVERLAY_ID,
  isTutorialDone,
  markTutorialDone,
  showHelp,
  showTutorial,
  TUTORIAL,
} from "#app/edu/care/help";
import { DIFFICULTY_RULES } from "#app/edu/difficulty";
import { growthChart, hourChart, kindChart } from "#app/edu/learn/charts";
import { choiceQ } from "#app/edu/question";
import { baseCss } from "#app/edu/ui-kit";
import { bossQuestionCount } from "#app/edu/world/zones";
import { OVERLAY_ID, showMathGate } from "#app/math/math-gate-ui";
import { seeded } from "#test/math/seeded-rng";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function installStorage(): void {
  const m = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
  });
}
const reset = () => {
  document.documentElement.removeAttribute("style");
  document.documentElement.className = "";
  document.body.innerHTML = "";
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
  vi.unstubAllGlobals();
};

describe("색약 모드 (#68)", () => {
  it("모드마다 맞음·틀림 색이 서로 달라서 구별되고, 적록 색약은 초록/빨강을 쓰지 않는다", () => {
    for (const p of Object.values(PALETTES)) {
      expect(p.good).not.toBe(p.bad);
      expect(p.goodBg).not.toBe(p.badBg);
    }
    for (const mode of ["protan", "deutan"] as const) {
      const g = PALETTES[mode].good;
      const r = Number.parseInt(g.slice(1, 3), 16);
      const gr = Number.parseInt(g.slice(3, 5), 16);
      const b = Number.parseInt(g.slice(5, 7), 16);
      expect(b).toBeGreaterThan(r); // '맞음' 색이 파란 계열
      expect(b).toBeGreaterThan(gr);
    }
    expect(PALETTES.protan.good).not.toBe(PALETTES.none.good);
    expect(Object.keys(COLORBLIND_NAMES)).toEqual(["none", "protan", "deutan", "tritan"]);
  });
  it("순서대로 돌고 처음으로 돌아온다", () => {
    expect((["none", "protan", "deutan", "tritan"] as const).map(nextColorBlind)).toEqual([
      "protan",
      "deutan",
      "tritan",
      "none",
    ]);
  });
  it("설정이 화면 색 변수에 적용된다", () => {
    applyA11y({ ...DEFAULT_A11Y, colorBlind: "deutan" });
    const s = document.documentElement.style;
    expect(s.getPropertyValue("--edu-good")).toBe(PALETTES.deutan.good);
    expect(s.getPropertyValue("--edu-bad-bg")).toBe(PALETTES.deutan.badBg);
    applyA11y(DEFAULT_A11Y);
    expect(s.getPropertyValue("--edu-good")).toBe(PALETTES.none.good);
    reset();
  });
  it("차트가 색약 변수를 쓰고(색에만 기대지 않고 숫자·길이도 있다)", () => {
    const bar = kindChart([
      { subject: "math", kind: "약함", tries: 4, perfectRate: 0.25, avgMisses: 1, avgMs: 0 },
      { subject: "math", kind: "강함", tries: 4, perfectRate: 1, avgMisses: 0, avgMs: 0 },
    ]);
    const fills = [...bar.querySelectorAll("rect")].map(r => (r as SVGElement).style.fill);
    expect(fills.some(f => f.includes("--edu-warn"))).toBe(true);
    expect(fills.some(f => f.includes("--edu-good"))).toBe(true);
    expect(bar.textContent).toContain("25%");
    expect(growthChart([], Date.now()).innerHTML).toContain("edu-good");
    expect(
      hourChart(Array.from({ length: 24 }, (_, hour) => ({ hour, tries: hour === 3 ? 9 : 0, perfectRate: 1 })))
        .innerHTML,
    ).toContain("edu-good");
  });
});

describe("저장·적용: 야간·저학년·터치·고대비", () => {
  beforeEach(installStorage);
  afterEach(reset);
  it("저학년 모드는 글자·버튼을 키우고 끄면 되돌아간다", () => {
    expect(normalizeA11y({ juniorMode: true })).toMatchObject({ fontScale: 1.25, touchScale: 1.5 });
    expect(normalizeA11y({ juniorMode: true, fontScale: 2, touchScale: 2 })).toMatchObject({
      fontScale: 2,
      touchScale: 2,
    }); // 더 큰 값은 유지
    const a = saveA11y({ ...DEFAULT_A11Y, juniorMode: true });
    expect(document.documentElement.style.getPropertyValue("--edu-font")).toBe("1.25");
    expect(document.documentElement.style.getPropertyValue("--edu-touch")).toBe("1.5");
    expect(document.documentElement.classList.contains("edu-junior")).toBe(true);
    expect(loadA11y()).toEqual(a);
    saveA11y({ ...DEFAULT_A11Y });
    expect(document.documentElement.classList.contains("edu-junior")).toBe(false);
    expect(document.documentElement.style.getPropertyValue("--edu-touch")).toBe("1");
  });
  it("야간 모드는 클래스를 켜고 끈다", () => {
    saveA11y({ ...DEFAULT_A11Y, nightMode: true });
    expect(document.documentElement.classList.contains("edu-night")).toBe(true);
    saveA11y({ ...DEFAULT_A11Y, nightMode: false });
    expect(document.documentElement.classList.contains("edu-night")).toBe(false);
  });
  it("터치 크기: 1 → 1.25 → 1.5 → 2 → 1", () => {
    expect(TOUCH_STEPS.map(nextTouchScale)).toEqual([1.25, 1.5, 2, 1]);
    expect(nextTouchScale(1.3)).toBe(1.5);
  });
  it("안내 창의 CSS가 야간·터치·색 변수를 따른다", () => {
    const css = baseCss("x");
    expect(css).toContain(".edu-night #x");
    expect(css).toContain("var(--edu-touch,1)");
    expect(css).toContain("var(--edu-good");
  });
  it("관문 화면의 CSS 도 글자·터치·야간·색약 변수를 따르고 정답/오답에 ✔/✖ 표시가 있다", () => {
    const src = readFileSync("src/math/math-gate-ui.ts", "utf8");
    expect(src).toContain("--f:var(--edu-font,1)");
    expect(src).toContain("var(--edu-touch,1)");
    expect(src).toContain(".edu-night #${OVERLAY_ID}");
    expect(src).toContain("var(--edu-good-bg");
    expect(src).toContain("var(--edu-bad-bg");
    expect(src).toContain('content:"✔"');
    expect(src).toContain('content:"✖"');
  });
});

describe("지원 모드 (#162): 제한 시간 없음", () => {
  beforeEach(installStorage);
  afterEach(reset);
  it("켜면 제한 시간이 사라지고 오답을 2번 더 허용하며, 끄면 그대로", () => {
    const hard = DIFFICULTY_RULES.hard;
    expect(supportRule(hard, true)).toMatchObject({
      timeLimit: null,
      maxMisses: hard.maxMisses + 2,
      hints: hard.hints,
    });
    expect(supportRule(hard, false)).toBe(hard);
    expect(supportRule(DIFFICULTY_RULES.extreme, true)).toMatchObject({ timeLimit: null, maxMisses: 3 });
    expect(hard.timeLimit).toBe(60); // 원본 규칙은 바뀌지 않는다
  });
  it("설정에서 켠 상태가 저장되고 effectiveRule 에 반영된다", () => {
    expect(effectiveRule(DIFFICULTY_RULES.extreme).timeLimit).toBe(30);
    saveA11y({ ...DEFAULT_A11Y, supportMode: true });
    expect(effectiveRule(DIFFICULTY_RULES.extreme)).toMatchObject({ timeLimit: null, maxMisses: 3 });
    expect(loadA11y().supportMode).toBe(true);
  });
  it("관문 화면에 지원 모드 규칙을 넘기면 시간 표시줄이 없다(제한 시간이 있는 규칙과 비교)", () => {
    const base = { subject: "kor", kind: "x", category: "시험", level: 1 } as const;
    const q = choiceQ(seeded(1), base, "'크다'의 반대말은?", "작다", ["높다", "길다", "많다"], "힌트", "해설");
    void showMathGate({
      wave: 3,
      lang: "ko",
      names: [],
      streak: 0,
      bonus: 1,
      question: () => q,
      rule: DIFFICULTY_RULES.extreme,
      rng: seeded(1),
    });
    expect(document.querySelector(`#${OVERLAY_ID} .mg-timer`)!.classList.contains("hidden")).toBe(false);
    document.getElementById(OVERLAY_ID)!.remove();
    void showMathGate({
      wave: 3,
      lang: "ko",
      names: [],
      streak: 0,
      bonus: 1,
      question: () => q,
      rule: supportRule(DIFFICULTY_RULES.extreme, true),
      rng: seeded(1),
    });
    expect(document.querySelector(`#${OVERLAY_ID} .mg-timer`)!.classList.contains("hidden")).toBe(true);
    document.getElementById(OVERLAY_ID)!.remove();
    expect(bossQuestionCount).toBeDefined();
  });
});

describe("도움말과 튜토리얼 (#170, #70)", () => {
  beforeEach(installStorage);
  afterEach(reset);
  it("도움말: 낱말마다 쉬운 설명과 영어 뜻이 있다", () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(14);
    expect(new Set(GLOSSARY.map(g => g.word)).size).toBe(GLOSSARY.length);
    for (const g of GLOSSARY) {
      expect(g.easy.length, g.word).toBeGreaterThan(5);
      expect(g.en, g.word).toMatch(/[a-z]{3}/i);
    }
    void showHelp();
    const t = document.getElementById(HELP_OVERLAY_ID)!.textContent!;
    expect(t).toContain("문제 관문");
    expect(t).toContain("question gate");
    expect(document.querySelectorAll(`#${HELP_OVERLAY_ID} .hp-item`)).toHaveLength(GLOSSARY.length);
  });
  it("도움말의 '처음 안내 다시 보기'는 닫고 안내를 연다", async () => {
    const onTutorial = vi.fn();
    const done = showHelp({ onTutorial });
    [...document.querySelectorAll<HTMLButtonElement>(`#${HELP_OVERLAY_ID} button`)]
      .find(b => b.textContent?.includes("다시 보기"))!
      .click();
    await done;
    expect(onTutorial).toHaveBeenCalledTimes(1);
  });
  it("튜토리얼: 5장을 차례로 보고 끝내면 다시 뜨지 않게 기억한다", async () => {
    expect(isTutorialDone()).toBe(false);
    const done = showTutorial();
    const root = () => document.getElementById("edu-tutorial-overlay")!;
    const next = () => [...root().querySelectorAll<HTMLButtonElement>("button")].find(b => b.classList.contains("go"))!;
    expect(root().textContent).toContain("1 / 5");
    for (let i = 0; i < TUTORIAL.length - 1; i++) {
      next().click();
    }
    expect(root().textContent).toContain("5 / 5");
    expect(next().textContent).toBe("시작하기");
    expect(isTutorialDone()).toBe(false);
    next().click();
    await done;
    expect(isTutorialDone()).toBe(true);
  });
  it("건너뛰어도 다시 뜨지 않고, 저장소를 못 쓰면 귀찮게 하지 않는다", async () => {
    const done = showTutorial();
    [...document.querySelectorAll<HTMLButtonElement>("#edu-tutorial-overlay button")]
      .find(b => b.textContent === "건너뛰기")!
      .click();
    await done;
    expect(isTutorialDone()).toBe(true);
    markTutorialDone();
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("x");
      },
      setItem: () => {
        throw new Error("x");
      },
    });
    expect(isTutorialDone()).toBe(true);
    expect(() => markTutorialDone()).not.toThrow();
  });
  it("튜토리얼 문구가 모두 짧고 쉽다(한 장 120자 이하)", () => {
    for (const s of TUTORIAL) {
      expect(s.text.length).toBeLessThanOrEqual(120);
      expect(s.title.length).toBeGreaterThan(3);
    }
  });
});

describe("읽기 쉬운 글꼴 (#65 난독 친화)", () => {
  beforeEach(installStorage);
  afterEach(reset);
  it("켜면 클래스가 붙고 끄면 떨어지며 저장된다", () => {
    saveA11y({ ...DEFAULT_A11Y, dyslexiaFont: true });
    expect(document.documentElement.classList.contains("edu-dyslexia")).toBe(true);
    expect(loadA11y().dyslexiaFont).toBe(true);
    saveA11y({ ...DEFAULT_A11Y });
    expect(document.documentElement.classList.contains("edu-dyslexia")).toBe(false);
  });
  it("CSS: 안내 창과 관문 화면 모두 자간·단어 간격을 넓히고 픽셀 글꼴을 쓰지 않는다", () => {
    const css = baseCss("x");
    expect(css).toContain(".edu-dyslexia #x");
    expect(css).toMatch(/letter-spacing:\.06em/);
    expect(css).toMatch(/word-spacing:\.18em/);
    expect(css).toContain("line-height:1.6");
    const gate = readFileSync("src/math/math-gate-ui.ts", "utf8");
    expect(gate).toContain(".edu-dyslexia #${OVERLAY_ID}");
    expect(gate).toMatch(/word-spacing:\.18em/);
  });
});
