import { parseNews, safeImg, upcoming } from "#app/edu/site/news";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("사이트 소식 JSON (#92)", () => {
  it("실제 site/data/news.json 의 모든 항목이 올바르다", () => {
    const raw = JSON.parse(readFileSync("site/data/news.json", "utf8"));
    const { news } = parseNews(raw);
    expect(news.length).toBe(raw.news.length);
    expect(news.length).toBeGreaterThan(0);
  });
  it("잘못된 항목은 걸러내고 최대 6개", () => {
    const ok = { tag: "공지", title: "제목", text: "내용", img: "./media/a.png" };
    const { news } = parseNews({
      news: [
        ok,
        { ...ok, img: "https://evil/x.png" },
        { ...ok, img: "./media/../x.png" },
        { ...ok, title: "" },
        null,
        ...new Array(8).fill(ok),
      ],
    });
    expect(news).toHaveLength(6);
    expect(parseNews("x")).toEqual({ news: [], events: [] });
  });
  it("이미지 경로 검사", () => {
    expect(safeImg("./media/mons/25.png")).toBe(true);
    expect(safeImg("javascript:alert(1)")).toBe(false);
  });
  it("이벤트는 날짜 순, 오늘 이후만 가까운 순으로", () => {
    const { events } = parseNews({
      events: [
        { date: "2026-12-20", title: "B" },
        { date: "2026-12-05", title: "A" },
        { date: "12/01", title: "X" },
        { date: "2026-11-01", title: "지남" },
      ],
    });
    expect(events.map(e => e.title)).toEqual(["지남", "A", "B"]);
    expect(upcoming(events, "2026-12-01").map(e => e.title)).toEqual(["A", "B"]);
  });
});
