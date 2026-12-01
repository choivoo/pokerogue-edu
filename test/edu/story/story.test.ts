import { CHAPTERS, chapterFor, NPC_NAME, STORY_OVERLAY_ID, STORY_SECONDS, showStory } from "#app/edu/story/story";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("스토리", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });
  it("10층부터 200층까지 10층마다 20장, 마지막은 엔딩", () => {
    expect(CHAPTERS.map(c => c.floor)).toEqual(Array.from({ length: 20 }, (_, i) => (i + 1) * 10));
    expect(new Set(CHAPTERS.map(c => c.title)).size).toBe(20);
    expect(CHAPTERS.every(c => c.text.length > 20)).toBe(true);
    expect(chapterFor(200)!.title).toContain("새로운 시작");
    expect(chapterFor(15)).toBeUndefined();
  });
  it("해당 층에서만 카드가 뜨고, 눌러서 닫거나 12초 뒤 사라지며, 새 카드는 이전 것을 바꾼다", () => {
    expect(showStory(9)).toBe(false);
    expect(document.getElementById(STORY_OVERLAY_ID)).toBeNull();
    expect(showStory(10)).toBe(true);
    expect(document.getElementById(STORY_OVERLAY_ID)!.textContent).toContain(NPC_NAME);
    showStory(20);
    expect(document.querySelectorAll(`#${STORY_OVERLAY_ID}`)).toHaveLength(1);
    expect(document.getElementById(STORY_OVERLAY_ID)!.textContent).toContain("20층");
    document.getElementById(STORY_OVERLAY_ID)!.click();
    expect(document.getElementById(STORY_OVERLAY_ID)).toBeNull();
    showStory(30);
    vi.advanceTimersByTime(STORY_SECONDS * 1000 + 10);
    expect(document.getElementById(STORY_OVERLAY_ID)).toBeNull();
  });
  it("글자는 텍스트로만 들어간다(태그 주입 없음)", () => {
    showStory(10);
    expect(document.querySelector(`#${STORY_OVERLAY_ID} script, #${STORY_OVERLAY_ID} img`)).toBeNull();
  });
});
