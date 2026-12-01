// GitHub Pages 배포용으로 폴더를 정리한다.
//   dist/            ← 공식 소개 사이트 (site/)
//   dist/play/       ← 포케로그 국영수 게임 (회원가입·로그인 화면부터 시작)
// 게임 주소가 바뀌어도 계정·세이브는 같은 브라우저 저장소(같은 도메인)를 쓰므로 그대로 이어진다.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { notesPage } from "./notes.mjs";

const DIST = "dist";
const PLAY = join(DIST, "play");
const KEEP_AT_ROOT = new Set([".nojekyll", "play"]);

if (!existsSync(join(DIST, "index.html"))) {
  console.error("dist/index.html 이 없습니다. 먼저 빌드(vite build)와 copy-assets 를 실행하세요.");
  process.exit(1);
}
if (existsSync(join(DIST, "play", "index.html"))) {
  console.log("이미 정리된 dist 입니다. (건너뜀)");
  process.exit(0);
}

mkdirSync(PLAY, { recursive: true });
for (const entry of readdirSync(DIST)) {
  if (!KEEP_AT_ROOT.has(entry)) {
    renameSync(join(DIST, entry), join(PLAY, entry));
  }
}

// 소개 사이트 파일과 스크린샷
cpSync("site", DIST, { recursive: true });
mkdirSync(join(DIST, "media"), { recursive: true });
cpSync(join("docs", "images"), join(DIST, "media"), { recursive: true });
// 소식 불러오기 스크립트(news.js)를 소개 사이트 끝에 붙인다
const indexPath = join(DIST, "index.html");
const indexHtml = readFileSync(indexPath, "utf8");
if (!indexHtml.includes("./news.js")) {
  writeFileSync(
    indexPath,
    indexHtml.replace(
      "</body>",
      '<script src="./news.js"></script>\n<p style="text-align:center;padding:16px"><a href="./notes.html" style="color:#f8d030">패치 노트</a> · <a href="./parents.html" style="color:#f8d030">보호자 안내</a> · <a href="./teachers.html" style="color:#f8d030">교사 안내</a></p>\n</body>',
    ),
  );
}
// 패치 노트 페이지 (CHANGELOG.md 에서 만든다)
writeFileSync(join(DIST, "notes.html"), notesPage(readFileSync("CHANGELOG.md", "utf8")));
writeFileSync(join(DIST, ".nojekyll"), "");
console.log("소개 사이트(/)와 게임(/play/)으로 정리했습니다.");
