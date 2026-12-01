/**
 * 스토리 (#111, #112, #115): 10층마다 "한소리 선생님"이 짧은 이야기와 공부 요령을 알려 준다.
 * 게임 진행을 막지 않는 작은 안내 카드이고, 눌러서 닫거나 12초 뒤에 사라진다.
 */
export interface Chapter {
  floor: number;
  title: string;
  text: string;
}

export const NPC_NAME = "한소리 선생님";

const TIPS = [
  "틀린 문제는 실패가 아니라 '다음에 맞힐 문제'예요. 해설을 천천히 읽어 봐요.",
  "문제를 끝까지 읽고, 모르는 낱말에 밑줄을 그어 보세요.",
  "계산은 천천히 해도 괜찮아요. 정확하게 푸는 것이 먼저예요.",
  "어려운 문제는 그림이나 표로 바꿔 보면 길이 보여요.",
  "하루에 조금씩, 매일 하는 것이 몰아서 하는 것보다 오래 남아요.",
  "친구에게 설명해 보면 내가 아는 것과 모르는 것이 보여요.",
  "쉬는 시간도 공부의 일부예요. 눈과 손을 잠깐 쉬어 주세요.",
  "복습 문제가 나오면 반가워하세요. 기억에 도장을 한 번 더 찍는 거예요.",
  "힌트를 쓰는 건 부끄러운 게 아니에요. 어디서 막혔는지 알려 주는 신호예요.",
  "끝까지 해낸 나를 칭찬해 주세요. 정말 대단해요!",
];

const PLACES = [
  "숲속 마을",
  "푸른 호숫가",
  "바람 부는 언덕",
  "오래된 도서관",
  "반짝이는 동굴",
  "붉은 사막",
  "눈 덮인 산길",
  "별빛 천문대",
  "파도치는 항구",
  "하늘 위 정원",
];

/** 10, 20, … 200층의 이야기 */
export const CHAPTERS: Chapter[] = Array.from({ length: 20 }, (_, i) => {
  const floor = (i + 1) * 10;
  const place = PLACES[i % PLACES.length];
  const tip = TIPS[i % TIPS.length];
  const last = floor === 200;
  return {
    floor,
    title: last ? "마지막 층, 그리고 새로운 시작" : `${floor}층 — ${place}`,
    text: last
      ? `여기까지 오다니! 200층을 모두 올랐어요. 그동안 푼 문제들이 모두 여러분의 힘이 되었답니다. ${tip}`
      : `${place}에 도착했어요. ${tip}`,
  };
});

export const chapterFor = (floor: number): Chapter | undefined => CHAPTERS.find(c => c.floor === floor);

/** 계절 이야기 (#116): 지금 계절에 맞는 한 줄 */
export type Season = "spring" | "summer" | "autumn" | "winter";
export const seasonOf = (now: Date): Season => {
  const m = now.getMonth() + 1;
  return m >= 3 && m <= 5 ? "spring" : m >= 6 && m <= 8 ? "summer" : m >= 9 && m <= 11 ? "autumn" : "winter";
};
export const SEASON_LINES: Record<Season, string> = {
  spring: "🌸 봄이에요. 새싹이 돋듯 오늘 배운 것도 쑥쑥 자랄 거예요.",
  summer: "🌻 여름이에요. 더우니 물도 자주 마시고, 쉬는 시간도 꼭 가져요.",
  autumn: "🍁 가을이에요. 열매를 거두듯 지금까지 푼 문제들이 힘이 되어 돌아와요.",
  winter: "⛄ 겨울이에요. 따뜻하게 입고, 한 문제씩 차근차근 해 봐요.",
};

export const STORY_OVERLAY_ID = "edu-story-card";
export const STORY_SECONDS = 12;

/** 안내 카드를 띄운다. 이미 열려 있으면 바꾼다. 띄웠으면 true. */
export function showStory(floor: number, now: Date = new Date()): boolean {
  const ch = chapterFor(floor);
  if (!ch || typeof document === "undefined") {
    return false;
  }
  document.getElementById(STORY_OVERLAY_ID)?.remove();
  const box = document.createElement("div");
  box.id = STORY_OVERLAY_ID;
  box.setAttribute("role", "status");
  const title = document.createElement("b");
  title.textContent = `📖 ${ch.title}`;
  const who = document.createElement("div");
  who.textContent = `${NPC_NAME}:`;
  const text = document.createElement("div");
  text.textContent = ch.text;
  const season = document.createElement("div");
  season.textContent = SEASON_LINES[seasonOf(now)];
  box.append(title, who, text, season);
  box.style.cssText =
    "position:fixed;left:50%;top:3vh;transform:translateX(-50%);z-index:2147483050;max-width:min(92vw,640px);padding:12px 18px;border-radius:12px;"
    + "background:#283048;color:#f8f8f8;border:4px solid #78d8f8;font:600 18px/1.45 'Noto Sans KR','Malgun Gothic',sans-serif;cursor:pointer";
  const remove = () => box.remove();
  box.addEventListener("click", remove);
  setTimeout(remove, STORY_SECONDS * 1000);
  document.body.appendChild(box);
  return true;
}
