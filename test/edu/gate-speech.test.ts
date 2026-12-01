import { choiceQ } from "#app/edu/question";
import { OVERLAY_ID, showMathGate } from "#app/math/math-gate-ui";
import { seeded } from "#test/math/seeded-rng";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const base = { subject: "eng", kind: "eng-listen", category: "듣기", level: 1 } as const;
const speakBtn = () => document.querySelector<HTMLButtonElement>(`#${OVERLAY_ID} .mg-speak`);

describe("관문 화면: 읽어 주기(듣기)", () => {
  const speakFn = vi.fn();
  const cancel = vi.fn();
  beforeEach(() => {
    localStorage.removeItem("pkr_edu_a11y");
    Object.defineProperty(window, "speechSynthesis", { value: { speak: speakFn, cancel }, configurable: true });
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        lang = "";
        rate = 1;
        constructor(public text: string) {}
      },
    );
  });
  afterEach(() => {
    speakFn.mockClear();
    cancel.mockClear();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(window, "speechSynthesis");
    document.getElementById(OVERLAY_ID)?.remove();
    localStorage.removeItem("pkr_edu_a11y");
  });
  const open = (q: ReturnType<typeof choiceQ>) =>
    showMathGate({ wave: 3, lang: "ko", names: [], streak: 0, bonus: 1, question: () => q, rng: seeded(1) });

  it("듣기 문제는 열리자마자 영어 단어를 읽어 주고, 화면에는 단어가 없으며, 버튼으로 다시 듣는다", () => {
    const q = {
      ...choiceQ(
        seeded(1),
        base,
        "🔊 버튼을 눌러 단어를 듣고 뜻을 고르세요.",
        "사과",
        ["배", "귤", "감"],
        "다시 들어요",
        "apple = 사과",
      ),
      speak: "apple",
    };
    void open(q);
    expect(speakFn).toHaveBeenCalledTimes(1);
    expect(speakFn.mock.calls[0][0]).toMatchObject({ text: "apple", lang: "en-US" });
    expect(document.querySelector(`#${OVERLAY_ID} .mg-q`)!.textContent).not.toContain("apple");
    speakBtn()!.click();
    expect(speakFn).toHaveBeenCalledTimes(2);
  });
  it("일반 문제는 자동으로 읽지 않고 버튼을 눌러야 읽는다(한국어)", () => {
    void open(choiceQ(seeded(1), base, "'크다'의 반대말은?", "작다", ["높다", "길다", "많다"], "힌트", "해설"));
    expect(speakFn).not.toHaveBeenCalled();
    speakBtn()!.click();
    expect(speakFn.mock.calls[0][0]).toMatchObject({ lang: "ko-KR" });
    expect(speakFn.mock.calls[0][0].text).toContain("반대말");
  });
  it("설정에서 자동 읽기를 켜면 일반 문제도 자동으로 읽는다", () => {
    localStorage.setItem("pkr_edu_a11y", JSON.stringify({ autoRead: true }));
    void open(choiceQ(seeded(1), base, "'크다'의 반대말은?", "작다", ["높다", "길다", "많다"], "힌트", "해설"));
    expect(speakFn).toHaveBeenCalledTimes(1);
  });
  it("음성 합성이 없는 기기에서는 버튼이 없고 오류도 없다", () => {
    Reflect.deleteProperty(window, "speechSynthesis");
    void open(choiceQ(seeded(1), base, "'크다'의 반대말은?", "작다", ["높다", "길다", "많다"], "힌트", "해설"));
    expect(speakBtn()).toBeNull();
  });
});
