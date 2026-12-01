// CHANGELOG.md 를 패치 노트 페이지(notes.html)로 바꾼다. 필요한 만큼만 지원: ## 제목, ### 소제목, - 목록, **굵게**, `코드`.
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const inline = s =>
  esc(s)
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");

export function renderNotes(md) {
  const out = [];
  let inList = false;
  const closeList = () => {
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
  };
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (/^# /.test(line)) {
      continue; // 맨 위 제목은 페이지 제목으로 따로 쓴다
    }
    const h = /^(##|###) (.+)/.exec(line);
    if (h) {
      closeList();
      out.push(h[1] === "##" ? `<h2>${inline(h[2])}</h2>` : `<h3>${inline(h[2])}</h3>`);
    } else if (/^\s*- /.test(line)) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${inline(line.replace(/^\s*- /, ""))}</li>`);
    } else if (line.trim() === "") {
      closeList();
    } else {
      closeList();
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  closeList();
  return out.join("\n");
}

export function notesPage(md) {
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>패치 노트 · 포케로그 국영수</title>
<style>body{margin:0;background:#0f1424;color:#eef;font:16px/1.7 "Noto Sans KR","Malgun Gothic",sans-serif}
main{max-width:760px;margin:0 auto;padding:24px 16px 64px}a{color:#f8d030}h1{color:#f8d030}h2{margin-top:2em;border-bottom:1px solid #345;padding-bottom:4px}
h3{color:#9cd}code{background:#1c2540;padding:1px 5px;border-radius:4px}li{margin:4px 0}</style></head>
<body><main><p><a href="./">← 공식 사이트</a></p><h1>패치 노트</h1>
${renderNotes(md)}
</main></body></html>
`;
}
