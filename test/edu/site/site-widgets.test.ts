import { validMonthDay } from "#app/edu/tools/rewards";
import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

/** 사이트 스크립트를 그대로 실행한다 (가짜 fetch 와 가짜 날짜) */
async function run(file: string, data: unknown, html: string, now?: Date): Promise<void> {
  document.body.innerHTML = html;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ json: async () => data })),
  );
  if (now) {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
  }
  new Function(readFileSync(file, "utf8"))();
  // fetch → json → then 체인이 끝나도록 기다린다
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}
const NEWS =
  '<section id="news"><div class="wrap"><div class="news"></div></div></section><section id="faq"></section>';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("학습 일정 (#91)", () => {
  const events = JSON.parse(readFileSync("site/data/events.json", "utf8")) as { md: string; title: string }[];
  it("events.json: 월-일 형식이 맞고 실제로 있는 날짜이며 제목이 있다", () => {
    expect(events.length).toBeGreaterThanOrEqual(8);
    for (const e of events) {
      const m = /^(\d{2})-(\d{2})$/.exec(e.md);
      expect(m, e.md).not.toBeNull();
      expect(validMonthDay(Number(m![1]), Number(m![2])), e.md).toBe(true);
      expect(e.title.trim().length, e.md).toBeGreaterThan(1);
      expect(e.title.length).toBeLessThanOrEqual(80);
    }
    expect(new Set(events.map(e => e.md)).size).toBe(events.length);
    // 공휴일·기념일 날짜가 맞다
    const byMd = new Map(events.map(e => [e.md, e.title]));
    expect(byMd.get("03-01")).toContain("삼일절");
    expect(byMd.get("08-15")).toContain("광복절");
    expect(byMd.get("10-09")).toContain("한글날");
    expect(byMd.get("05-05")).toContain("어린이날");
    expect(byMd.get("10-03")).toContain("개천절");
  });
  it("오늘부터 가까운 3개를 D-일수와 함께 보여 준다 (12월 9일 기준)", async () => {
    await run("site/events.js", events, NEWS, new Date(2026, 11, 9, 12));
    const lis = [...document.querySelectorAll("#events li")].map(l => l.textContent);
    expect(lis).toHaveLength(3);
    expect(lis[0]).toContain("12월 25일 (D-16)");
    expect(lis[1]).toContain("1월 1일 (D-23)"); // 해가 바뀌어도 이어진다
    expect(lis[2]).toContain("3월 1일");
    expect(document.querySelector("#events h3")!.textContent).toContain("학습 일정");
  });
  it("오늘이 그날이면 '오늘', 지난 날은 내년으로 넘어간다", async () => {
    await run("site/events.js", events, NEWS, new Date(2026, 9, 9, 8));
    expect(document.querySelector("#events li")!.textContent).toContain("10월 9일 (오늘)");
    await run("site/events.js", [{ md: "03-01", title: "삼일절" }], NEWS, new Date(2026, 4, 1));
    expect(document.querySelector("#events li")!.textContent).toContain("3월 1일 (D-");
    expect(document.querySelector("#events li")!.textContent).not.toContain("D--");
  });
  it("잘못된 항목은 걸러내고, 모두 잘못이거나 형식이 틀리면 아무것도 만들지 않는다", async () => {
    await run(
      "site/events.js",
      [
        { md: "02-30", title: "없는 날" },
        { md: "13-01", title: "x" },
        { md: "05-05", title: "" },
        { md: "5-5", title: "x" },
        null,
        { md: "05-05", title: "어린이날" },
      ],
      NEWS,
      new Date(2026, 0, 2),
    );
    expect([...document.querySelectorAll("#events li")]).toHaveLength(1);
    await run("site/events.js", "not an array", NEWS, new Date(2026, 0, 2));
    expect(document.getElementById("events")).toBeNull();
    await run("site/events.js", [], NEWS, new Date(2026, 0, 2));
    expect(document.getElementById("events")).toBeNull();
  });
  it("소식 자리가 없거나 fetch 가 실패해도 오류 없이 끝난다", async () => {
    await run("site/events.js", events, "<div></div>");
    expect(document.getElementById("events")).toBeNull();
    document.body.innerHTML = NEWS;
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(() => new Function(readFileSync("site/events.js", "utf8"))()).not.toThrow();
  });
  it("제목은 글자로만 들어간다(태그 주입 없음)", async () => {
    await run("site/events.js", [{ md: "05-05", title: "<img src=x onerror=alert(1)>" }], NEWS, new Date(2026, 0, 2));
    expect(document.querySelector("#events img")).toBeNull();
    expect(document.querySelector("#events li")!.textContent).toContain("<img");
  });
});

describe("퀴즈 위젯 (#200)", () => {
  const bank = JSON.parse(readFileSync("site/data/quiz.json", "utf8")) as { q: string; c: string[]; a: number }[];
  it("quiz.json: 문제 20개, 선택지 4개가 서로 다르고 정답 번호가 범위 안이며 같은 문제가 없다", () => {
    expect(bank.length).toBeGreaterThanOrEqual(20);
    expect(new Set(bank.map(b => b.q)).size).toBe(bank.length);
    for (const b of bank) {
      expect(b.c, b.q).toHaveLength(4);
      expect(new Set(b.c).size, b.q).toBe(4);
      expect(Number.isInteger(b.a) && b.a >= 0 && b.a < 4, b.q).toBe(true);
      expect(b.q.length).toBeLessThanOrEqual(80);
      expect(b.c.every(c => c.length > 0 && c.length <= 40)).toBe(true);
    }
    // 정답이 선택지 번호에 고르게 퍼져 있다(항상 같은 번호가 아니다)
    expect(new Set(bank.map(b => b.a)).size).toBe(4);
  });
  it("위젯이 자주 묻는 질문 앞에 들어가고, 정답을 누르면 ✔, 오답이면 정답을 알려 준다", async () => {
    await run("site/quiz.js", bank, NEWS);
    const sec = document.getElementById("quiz")!;
    expect(sec.nextElementSibling?.id).toBe("faq");
    const q = sec.querySelector("p")!.textContent!;
    const item = bank.find(b => b.q === q)!;
    const buttons = [...sec.querySelectorAll<HTMLButtonElement>(".quiz-choices button")];
    expect(buttons).toHaveLength(4);
    const wrong = buttons[(item.a + 1) % 4];
    wrong.click();
    expect(sec.querySelector(".quiz-msg")!.textContent).toContain(`정답은 ${item.a + 1}번 「${item.c[item.a]}」`);
    expect(wrong.classList.contains("wrong")).toBe(true);
    buttons[item.a].click(); // 한 번 답하면 더 못 바꾼다
    expect(buttons[item.a].classList.contains("right")).toBe(false);
  });
  it("정답을 바로 누르면 정답 메시지", async () => {
    await run("site/quiz.js", bank, NEWS);
    const sec = document.getElementById("quiz")!;
    const item = bank.find(b => b.q === sec.querySelector("p")!.textContent)!;
    sec.querySelectorAll<HTMLButtonElement>(".quiz-choices button")[item.a].click();
    expect(sec.querySelector(".quiz-msg")!.textContent).toContain("✔ 정답");
  });
  it("'다른 문제'는 같은 문제를 연달아 내지 않는다 (30번)", async () => {
    await run("site/quiz.js", bank, NEWS);
    let prev = document.querySelector("#quiz p")!.textContent;
    for (let i = 0; i < 30; i++) {
      [...document.querySelectorAll<HTMLButtonElement>("#quiz > .wrap > button")]
        .find(b => b.textContent === "다른 문제")!
        .click();
      const cur = document.querySelector("#quiz p")!.textContent;
      expect(cur).not.toBe(prev);
      prev = cur;
    }
  });
  it("잘못된 문제는 거르고, 하나도 없으면 위젯을 만들지 않는다, 글자는 태그로 해석되지 않는다", async () => {
    const good = { q: "<b>굵게</b>?", c: ["<i>1</i>", "2", "3", "4"], a: 0 };
    await run(
      "site/quiz.js",
      [
        { q: "x", c: ["a", "a", "b", "c"], a: 0 },
        { q: "y", c: ["a", "b", "c"], a: 0 },
        { q: "z", c: ["a", "b", "c", "d"], a: 9 },
        good,
      ],
      NEWS,
    );
    expect(document.querySelector("#quiz p")!.textContent).toBe("<b>굵게</b>?");
    expect(document.querySelector("#quiz b, #quiz i")).toBeNull();
    await run("site/quiz.js", [{ q: "x", c: ["a", "a", "b", "c"], a: 0 }], NEWS);
    expect(document.getElementById("quiz")).toBeNull();
    await run("site/quiz.js", { not: "array" }, NEWS);
    expect(document.getElementById("quiz")).toBeNull();
  });
  it("자주 묻는 질문 자리가 없어도 본문 끝에 들어간다", async () => {
    await run("site/quiz.js", bank, "<div id='x'></div>");
    expect(document.body.lastElementChild!.id).toBe("quiz");
  });
});

describe("학습 가이드(#87)와 갤러리(#88) 페이지", () => {
  const tagsBalanced = (html: string) => {
    for (const tag of ["ul", "ol", "li", "h2", "b", "figure", "figcaption", "div"]) {
      expect(html.match(new RegExp(`<${tag}[ >]`, "g"))?.length ?? 0, tag).toBe(
        html.match(new RegExp(`</${tag}>`, "g"))?.length ?? 0,
      );
    }
  };
  it("가이드: 완전한 문서, 외부 스크립트 없음, 실제 기능 이름이 맞고, 링크한 페이지가 모두 있다", () => {
    const html = readFileSync("site/guide.html", "utf8");
    expect(html).toContain("<!doctype html>");
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/https?:\/\//);
    tagsBalanced(html);
    for (const feature of [
      "학습 설정",
      "오늘의 도전",
      "오답 노트",
      "맞춤 플랜",
      "단원 평가",
      "학습 분석",
      "학기말 총정리",
      "도서관",
      "놀이터",
      "학습 포인트",
      "저금통",
      "쉬는 알림",
      "연속 학습 보너스",
      "선생님 문제",
    ]) {
      expect(html, feature).toContain(feature);
    }
    // 링크한 페이지는 site/ 에 있거나, 조립 스크립트가 빌드할 때 만들어 주는 것이어야 한다 (notes.html)
    const assemble = readFileSync("scripts/pages/assemble-site.mjs", "utf8");
    for (const [, href] of html.matchAll(/href="([^"#]+\.html)"/g)) {
      expect(existsSync(`site/${href}`) || assemble.includes(`"${href}"`), href).toBe(true);
    }
  });
  it("갤러리: 모든 그림이 docs/images 에 있고, 설명(alt)과 캡션이 있다", () => {
    const html = readFileSync("site/gallery.html", "utf8");
    tagsBalanced(html);
    expect(html).not.toMatch(/<script/i);
    const imgs = [...html.matchAll(/<img src="\.\/media\/([\w.-]+)" alt="([^"]+)"/g)];
    expect(imgs).toHaveLength(7);
    for (const [, file, alt] of imgs) {
      expect(existsSync(`docs/images/${file}`), file).toBe(true);
      expect(alt.length).toBeGreaterThan(3);
    }
    expect((html.match(/<figcaption>/g) ?? []).length).toBe(7);
  });
  it("조립 스크립트가 새 스크립트와 링크를 넣는다", () => {
    const s = readFileSync("scripts/pages/assemble-site.mjs", "utf8");
    for (const f of ["events.js", "quiz.js", "guide.html", "gallery.html"]) {
      expect(s, f).toContain(f);
    }
  });
});
