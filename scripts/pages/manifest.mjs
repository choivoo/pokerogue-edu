// 게임(/play/) 설치용 manifest. 상대 경로만 써서 저장소 이름이 바뀌어도 동작한다.
export function playManifest() {
  return {
    name: "포케로그 국영수(초등)",
    short_name: "포케로그",
    description: "포켓몬을 키우며 국어·영어·수학을 푸는 학습 로그라이크",
    start_url: "./",
    scope: "./",
    display: "standalone",
    orientation: "any",
    background_color: "#0f1424",
    theme_color: "#0f1424",
    lang: "ko",
    icons: [
      { src: "./logo128.png", sizes: "128x128", type: "image/png" },
      { src: "./logo512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
