import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { notesPage, renderNotes } from "../../../scripts/pages/notes.mjs";

describe("패치 노트 페이지 (#86)", () => {
  it("제목·목록·굵게·코드를 바꾸고, 태그는 이스케이프한다", () => {
    const html = renderNotes("# 맨위\n\n## 1.0\n\n### 추가\n- **굵게** 와 `코드`\n- <script>x</script>\n\n문단");
    expect(html).toContain("<h2>1.0</h2>");
    expect(html).toContain("<h3>추가</h3>");
    expect(html).toContain("<li><b>굵게</b> 와 <code>코드</code></li>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("맨위");
    expect(html).toContain("<p>문단</p>");
    expect(html.match(/<ul>/g)).toHaveLength(1);
    expect(html.match(/<\/ul>/g)).toHaveLength(1);
  });
  it("실제 CHANGELOG.md 로 완전한 페이지가 만들어진다", () => {
    const page = notesPage(readFileSync("CHANGELOG.md", "utf8"));
    expect(page).toContain("<!doctype html>");
    expect(page).toContain("1.2.0");
    expect(page.match(/<ul>/g)?.length).toBe(page.match(/<\/ul>/g)?.length);
  });
});

describe("안내 페이지 (#63, #90)", () => {
  for (const f of ["parents.html", "teachers.html"]) {
    it(`${f}: 완전한 문서이고 외부 스크립트가 없으며 태그가 짝이 맞는다`, () => {
      const html = readFileSync(`site/${f}`, "utf8");
      expect(html).toContain("<!doctype html>");
      expect(html).not.toMatch(/<script/i);
      expect(html).not.toMatch(/https?:\/\//);
      for (const tag of ["ul", "ol", "li", "h2", "b"]) {
        expect(html.match(new RegExp(`<${tag}[ >]`, "g"))?.length ?? 0, `${f} <${tag}>`).toBe(
          html.match(new RegExp(`</${tag}>`, "g"))?.length ?? 0,
        );
      }
    });
  }
  it("조립 스크립트가 두 페이지 링크를 넣는다", () => {
    expect(readFileSync("scripts/pages/assemble-site.mjs", "utf8")).toMatch(/parents\.html[\s\S]*teachers\.html/);
  });
});
