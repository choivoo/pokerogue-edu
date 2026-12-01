import { existsSync, readFileSync } from "node:fs";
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

describe("세계관 페이지와 설치 정보(PWA)", () => {
  it("world.html 은 완전한 문서이고 외부 스크립트가 없다", () => {
    const html = readFileSync("site/world.html", "utf8");
    expect(html).toContain("한소리 선생님");
    expect(html).not.toMatch(/<script/i);
    for (const tag of ["ul", "li", "h2", "b"]) {
      expect(html.match(new RegExp(`<${tag}[ >]`, "g"))?.length ?? 0).toBe(
        html.match(new RegExp(`</${tag}>`, "g"))?.length ?? 0,
      );
    }
  });
  it("manifest: 상대 경로, standalone, 128·512 아이콘, 실제 에셋 파일이 있다", async () => {
    const { playManifest } = await import("../../../scripts/pages/manifest.mjs");
    const m = playManifest();
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("./");
    expect(m.scope).toBe("./");
    expect(m.icons.map((i: { sizes: string }) => i.sizes)).toEqual(["128x128", "512x512"]);
    for (const i of m.icons as { src: string }[]) {
      expect(i.src.startsWith("./")).toBe(true);
      expect(existsSync(`assets/${i.src.slice(2)}`), i.src).toBe(true);
    }
  });
  it("조립 스크립트가 manifest 와 세계관 링크를 넣는다", () => {
    const s = readFileSync("scripts/pages/assemble-site.mjs", "utf8");
    expect(s).toContain("manifest.webmanifest");
    expect(s).toContain("world.html");
  });
});

describe("오프라인 캐시 조립", () => {
  it("조립 스크립트가 서비스 워커를 만들고 등록 코드(와 ?nosw 끄기)를 넣는다", () => {
    const s = readFileSync("scripts/pages/assemble-site.mjs", "utf8");
    expect(s).toContain('"sw.js"');
    expect(s).toContain("serviceWorker.register('./sw.js')");
    expect(s).toContain("nosw");
    expect(s).toContain("__BUILD_ID__");
    expect(readFileSync("scripts/pages/sw.js", "utf8")).toContain("__BUILD_ID__");
  });
});
