/**
 * 학습 지역과 보스 (#33): 25층마다 지역이 바뀌고, 지역의 마지막 층(25, 50, …, 200)에는 보스 퀴즈가 나온다.
 * 지역의 그림과 음악은 원본 게임에 이미 있는 바이옴 음악을 이름만 붙여서 쓴다. 보스를 못 이겨도 게임은 계속된다.
 */
export interface Zone {
  no: number;
  name: string;
  emoji: string;
  /** 이 지역에서 나오는 원본 게임 음악 이름(assets/audio/bgm) */
  bgm: string;
  tip: string;
  boss: { name: string; emoji: string };
}

export const ZONE_SIZE = 25;

export const ZONES: readonly Zone[] = [
  {
    no: 1,
    name: "속삭이는 숲",
    emoji: "🌲",
    bgm: "forest",
    tip: "문제를 천천히 끝까지 읽는 연습을 해요.",
    boss: { name: "이끼 대장", emoji: "🐛" },
  },
  {
    no: 2,
    name: "거울 호수",
    emoji: "🏞️",
    bgm: "lake",
    tip: "답을 쓰기 전에 한 번 더 확인해 봐요.",
    boss: { name: "물방울 마녀", emoji: "💧" },
  },
  {
    no: 3,
    name: "영어 도시",
    emoji: "🏙️",
    bgm: "metropolis",
    tip: "영어 단어는 소리 내어 읽으면 오래 남아요.",
    boss: { name: "간판 도깨비", emoji: "🪧" },
  },
  {
    no: 4,
    name: "불꽃 연구소",
    emoji: "🌋",
    bgm: "laboratory",
    tip: "실수한 문제는 해설을 꼭 읽어 봐요.",
    boss: { name: "플라스크 박사", emoji: "🧪" },
  },
  {
    no: 5,
    name: "잊힌 유적",
    emoji: "🏛️",
    bgm: "ruins",
    tip: "어려운 문제는 그림으로 바꿔 보세요.",
    boss: { name: "돌기둥 수문장", emoji: "🗿" },
  },
  {
    no: 6,
    name: "눈꽃 산마루",
    emoji: "🏔️",
    bgm: "mountain",
    tip: "하루에 조금씩이 몰아서 하는 것보다 좋아요.",
    boss: { name: "눈사람 대왕", emoji: "⛄" },
  },
  {
    no: 7,
    name: "별빛 천문대",
    emoji: "🔭",
    bgm: "space",
    tip: "복습은 기억에 도장을 한 번 더 찍는 거예요.",
    boss: { name: "유성 요정", emoji: "☄️" },
  },
  {
    no: 8,
    name: "하늘 신전",
    emoji: "⛩️",
    bgm: "temple",
    tip: "여기까지 온 나를 칭찬해 주세요!",
    boss: { name: "탑의 주인", emoji: "👑" },
  },
];

/** 층(1~)이 속한 지역. 200층 너머(무한 모드)는 마지막 지역. */
export function zoneFor(floor: number): Zone {
  const i = Math.min(ZONES.length - 1, Math.max(0, Math.floor((Math.max(1, floor) - 1) / ZONE_SIZE)));
  return ZONES[i];
}

export const isZoneStart = (floor: number): boolean =>
  floor >= 1 && floor <= ZONES.length * ZONE_SIZE && (floor - 1) % ZONE_SIZE === 0;
export const isBossFloor = (floor: number): boolean =>
  floor >= ZONE_SIZE && floor <= ZONES.length * ZONE_SIZE && floor % ZONE_SIZE === 0;

/** 보스 문제 수: 지역이 올라갈수록 늘어난다 (3~5문제) */
export const bossQuestionCount = (zone: Zone): number => 3 + Math.floor((zone.no - 1) / 3);
/** 보스 격파 기준: 한 번에 맞힌 문제가 60% 이상 */
export const bossPassCount = (n: number): number => Math.ceil(n * 0.6);
/** 보스를 이기면 받는 학습 포인트 */
export const bossReward = (zone: Zone): number => zone.no * 20;

/** 이 층까지 도달했을 때 만난 지역 번호 목록 */
export function zonesReached(bestFloor: number): number[] {
  return ZONES.filter(z => bestFloor >= (z.no - 1) * ZONE_SIZE + 1).map(z => z.no);
}
