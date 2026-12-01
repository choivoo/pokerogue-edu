import { canSpeak, speak, speechLang, speechText } from "#app/edu/care/speech";
import { byKind } from "#app/edu/learn/analysis";
import { dailyCounts, growthChart, kindChart } from "#app/edu/learn/charts";
import type { Attempt } from "#app/edu/learn/history";
import { afterEach, describe, expect, it, vi } from "vitest";

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 10, 12).getTime();
const at = (t: number, perfect: boolean, kind = "a"): Attempt => ({
  at: t,
  subject: "math",
  kind,
  level: 1,
  perfect,
  misses: 0,
  hints: 0,
  ms: 0,
});

describe("리포트 그래프", () => {
  it("날짜별 집계: 14일, 오래된 날부터, 기록 없는 날은 0", () => {
    const d = dailyCounts([at(NOW, true), at(NOW - 1000, false), at(NOW - 2 * DAY, true)], NOW);
    expect(d).toHaveLength(14);
    expect(d[13]).toMatchObject({ day: "2026-12-10", solved: 2, perfect: 1 });
    expect(d[11]).toMatchObject({ day: "2026-12-08", solved: 1, perfect: 1 });
    expect(d[0].solved).toBe(0);
    expect(d[0].day < d[13].day).toBe(true);
  });
  it("성장 그래프: 막대 28개(푼 문제/맞힌 문제), 접근성 이름이 있다", () => {
    const svg = growthChart([at(NOW, true)], NOW);
    expect(svg.getAttribute("role")).toBe("img");
    expect(svg.getAttribute("aria-label")).toContain("14일");
    expect(svg.querySelectorAll("rect")).toHaveLength(28);
    const bars = [...svg.querySelectorAll("rect")];
    expect(Number(bars[26].getAttribute("height"))).toBeGreaterThan(0); // 오늘 푼 문제 막대
    expect(Number(bars[0].getAttribute("height"))).toBe(0);
  });
  it("유형 그래프: 낮은 순으로 최대 6개, 70% 미만은 주황색, 글자는 텍스트로만 들어간다", () => {
    const list = [
      ...[true, false, false].map(p => at(1, p, "약함")),
      ...[true, true, true].map(p => at(2, p, "<b>강함</b>")),
      ...Array.from({ length: 7 }, (_, i) => at(3 + i, true, `k${i}`)),
    ];
    const svg = kindChart(byKind(list));
    expect(svg.querySelectorAll("text").length).toBe(12); // 6줄 × (이름 + 비율)
    expect(svg.querySelector("b")).toBeNull();
    const fills = [...svg.querySelectorAll("rect")].map(r => r.getAttribute("fill"));
    expect(fills).toContain("#e0a020");
    expect(svg.textContent).toContain("약함");
  });
  it("기록이 없어도 그려진다", () => {
    expect(kindChart([]).querySelectorAll("rect")).toHaveLength(0);
    expect(growthChart([], NOW).querySelectorAll("rect")).toHaveLength(28);
  });
});

describe("읽어 주기", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(window, "speechSynthesis");
  });
  it("글을 읽기 좋게 다듬고 언어를 고른다", () => {
    expect(speechText("[1단계] 3 + □ = 7\n답은?")).toBe("3 + 빈칸 = 7. 답은?");
    expect(speechLang("안녕")).toBe("ko-KR");
    expect(speechLang("apple")).toBe("en-US");
  });
  it("음성 합성이 없으면 아무것도 하지 않는다", () => {
    expect(canSpeak()).toBe(false);
    expect(speak("안녕")).toBe(false);
  });
  it("있으면 이전 소리를 멈추고 새로 읽는다", () => {
    const speakFn = vi.fn();
    const cancel = vi.fn();
    Object.defineProperty(window, "speechSynthesis", { value: { speak: speakFn, cancel }, configurable: true });
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        lang = "";
        rate = 1;
        constructor(public text: string) {}
      },
    );
    expect(speak("apple", "en-US")).toBe(true);
    expect(cancel).toHaveBeenCalled();
    const u = speakFn.mock.calls[0][0];
    expect(u).toMatchObject({ text: "apple", lang: "en-US" });
    expect(speak("   ")).toBe(false);
  });
});
