// GitHub Pages 배포용으로 폴더를 정리한다.
//   dist/            ← 공식 소개 사이트 (site/)
//   dist/play/       ← 포케로그 국영수 게임 (회원가입·로그인 화면부터 시작)
// 게임 주소가 바뀌어도 계정·세이브는 같은 브라우저 저장소(같은 도메인)를 쓰므로 그대로 이어진다.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { playManifest } from "./manifest.mjs";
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
      '<script src="./news.js"></script>\n<script src="./event-clock.js"></script>\n<script src="./events.js"></script>\n<script src="./quiz.js"></script>\n<p style="text-align:center;padding:16px"><a href="./notes.html" style="color:#f8d030">패치 노트</a> · <a href="./parents.html" style="color:#f8d030">보호자 안내</a> · <a href="./teachers.html" style="color:#f8d030">교사 안내</a> · <a href="./world.html" style="color:#f8d030">세계관</a> · <a href="./guide.html" style="color:#f8d030">학습 가이드</a> · <a href="./gallery.html" style="color:#f8d030">갤러리</a></p>\n</body>',
    ),
  );
}
// 패치 노트 페이지 (CHANGELOG.md 에서 만든다)
writeFileSync(join(DIST, "notes.html"), notesPage(readFileSync("CHANGELOG.md", "utf8")));
// 설치할 수 있는 앱(PWA) 정보: 게임(/play/)에 manifest 를 붙인다 (오프라인 저장은 하지 않는다)
writeFileSync(join(PLAY, "manifest.webmanifest"), JSON.stringify(playManifest(), null, 2));
const playIndex = join(PLAY, "index.html");
if (existsSync(playIndex)) {
  const html = readFileSync(playIndex, "utf8");
  if (!html.includes("manifest.webmanifest")) {
    // 오프라인 캐시: 서비스 워커 등록 (주소에 ?nosw 가 있으면 등록하지 않고, 이미 있던 것은 지운다)
    const register =
      "<script>if('serviceWorker' in navigator){if(location.search.indexOf('nosw')>=0){navigator.serviceWorker.getRegistrations().then(function(r){r.forEach(function(x){x.unregister()})})}else{addEventListener('load',function(){navigator.serviceWorker.register('./sw.js').catch(function(){})})}}</script>";
    writeFileSync(
      playIndex,
      html.replace("</head>", `<link rel="manifest" href="./manifest.webmanifest">\n${register}\n</head>`),
    );
  }
  const buildId = (process.env.GITHUB_SHA ?? String(Date.now())).slice(0, 12);
  writeFileSync(
    join(PLAY, "sw.js"),
    readFileSync(join("scripts", "pages", "sw.js"), "utf8").replaceAll("__BUILD_ID__", buildId),
  );
}
writeFileSync(join(DIST, ".nojekyll"), "");
console.log("소개 사이트(/)와 게임(/play/)으로 정리했습니다.");
