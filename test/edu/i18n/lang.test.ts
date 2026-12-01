import { EN, getLang, setLang, tr, translateTree } from "#app/edu/i18n/lang";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("다국어 UI", () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("기본은 한국어이고, 영어로 바꾸면 기억한다", () => {
    expect(getLang()).toBe("ko");
    setLang("en");
    expect(getLang()).toBe("en");
    setLang("ko");
    expect(getLang()).toBe("ko");
  });
  it("한국어에서는 글을 바꾸지 않는다", () => {
    expect(tr("닫기", "ko")).toBe("닫기");
    expect(tr("없는 글", "en")).toBe("없는 글");
  });
  it("영어: 정확히 일치하는 글과 숫자만 다른 글을 바꾼다", () => {
    expect(tr("닫기", "en")).toBe("Close");
    expect(tr("글자 크기 ×1.5", "en")).toBe("Font size ×1.5");
    expect(tr("쉬는 알림 45분", "en")).toBe("Break reminder 45 min");
    expect(tr("학습 포인트 12점", "en")).toBe("Learning points 12");
    expect(tr("다시 도전권 (30점)", "en")).toBe("Retry ticket (30 pts)");
  });
  it("사전의 영어 글이 비어 있지 않고 서로 겹치는 한국어 키가 없다", () => {
    expect(EN.size).toBeGreaterThan(30);
    for (const [ko, en] of EN) {
      expect(ko.length).toBeGreaterThan(0);
      expect(en.trim().length, ko).toBeGreaterThan(0);
    }
  });
  it("화면 안의 글만 바꾸고 입력 칸 같은 것은 건드리지 않는다", () => {
    const root = document.createElement("div");
    root.innerHTML = '<button>닫기</button><div>🏛️ 박물관</div><div><b>섞인</b> 글</div><input value="닫기">';
    expect(translateTree(root, "en")).toBe(2);
    expect(root.querySelector("button")!.textContent).toBe("Close");
    expect(root.textContent).toContain("Museum");
    expect(root.querySelector("input")!.value).toBe("닫기");
    expect(translateTree(root, "ko")).toBe(0);
  });
});
