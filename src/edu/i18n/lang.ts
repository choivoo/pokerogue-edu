/**
 * 다국어 UI (#73): 학습 리포트·놀이터·박물관 같은 안내 화면의 주요 글자를 한국어 / English 로 바꾼다.
 * 문제 본문(국어·영어·수학 내용)과 원본 게임 메뉴는 바꾸지 않는다. 관문 화면의 버튼 글은 영어를 이미 지원한다.
 */
export type Lang = "ko" | "en";
const KEY = "pkr_edu_lang";

export function getLang(): Lang {
  try {
    return localStorage.getItem(KEY) === "en" ? "en" : "ko";
  } catch {
    return "ko";
  }
}

export function setLang(l: Lang): void {
  try {
    localStorage.setItem(KEY, l);
  } catch {
    // 저장 못 하면 이번 접속 동안만
  }
}

/** 한국어 글 → 영어 (정확히 같은 글일 때만 바꾼다) */
export const EN: ReadonlyMap<string, string> = new Map<string, string>([
  ["📚 내 학습 리포트", "📚 My Learning Report"],
  ["이 기기에 저장된 풀이 기록으로 만들어요.", "Made from the answers saved on this device."],
  ["닫기", "Close"],
  ["백업 받기", "Save backup"],
  ["백업 불러오기", "Load backup"],
  ["내 학습 데이터 지우기", "Erase my data"],
  ["서버 계정 삭제", "Delete server account"],
  ["기록 CSV", "Records CSV"],
  ["보호자 요약 보기", "Parent summary"],
  ["오늘의 도전 시작", "Start today's challenge"],
  ["오늘의 도전 완료 ✔", "Today's challenge done ✔"],
  ["구구단 레이스", "Times-table race"],
  ["짝 맞추기", "Match pairs"],
  ["영어 말하기", "English speaking"],
  ["반 대항전", "Class contest"],
  ["우리 반 · 응원 보내기", "My class · Cheers"],
  ["고대비", "High contrast"],
  ["문제 자동 읽기", "Read aloud"],
  ["더 연습하면 좋은 유형", "Types to practice more"],
  ["오늘 복습할 유형", "Review today"],
  ["아직 약한 유형이 없어요.", "No weak types yet."],
  ["오늘 복습할 것이 없어요.", "Nothing to review today."],
  [
    "최근 2주 (연한 막대: 푼 문제 · 초록: 한 번에 맞힌 문제)",
    "Last 2 weeks (light: solved · green: first-try correct)",
  ],
  ["유형별 한 번에 맞힌 비율 (낮은 순)", "First-try correct rate by type (lowest first)"],
  ["🏛️ 박물관", "🏛️ Museum"],
  ["🎵 음악 감상실", "🎵 Music Room"],
  ["📷 화면 저장", "📷 Save screenshot"],
  ["🎨 꾸미기", "🎨 Dress-up"],
  ["🏆 랭킹", "🏆 Ranking"],
  ["칭호", "Titles"],
  ["지역", "Zones"],
  ["보스", "Bosses"],
  ["꾸미기", "Dress-up"],
  ["기록", "Records"],
  ["▶ 듣기", "▶ Play"],
  ["■ 멈추기", "■ Stop"],
  ["언어: 한국어", "Language: 한국어"],
  ["언어: English", "Language: English"],
]);

/** 정확히 일치하거나, 숫자 같은 뒷부분만 다른 글을 영어로 */
const PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^글자 크기 ×(.+)$/, m => `Font size ×${m[1]}`],
  [/^쉬는 알림 꺼짐$/, () => "Break reminder off"],
  [/^쉬는 알림 (\d+)분$/, m => `Break reminder ${m[1]} min`],
  [/^학습 포인트 (\d+)점$/, m => `Learning points ${m[1]}`],
  [/^다시 도전권 \((\d+)점\)$/, m => `Retry ticket (${m[1]} pts)`],
  [/^복습 쉬는 날 \((\d+)점\)$/, m => `Review-free day (${m[1]} pts)`],
  [/^오늘은 복습 쉬는 날 ✔$/, () => "Review-free day today ✔"],
  [/^연속 학습 (\d+)일/, m => `Study streak ${m[1]} days`],
  [/^이번 주 푼 문제 (.+)$/, m => `Solved this week ${m[1]}`],
];

export function tr(ko: string, lang: Lang = getLang()): string {
  if (lang === "ko") {
    return ko;
  }
  const hit = EN.get(ko);
  if (hit !== undefined) {
    return hit;
  }
  for (const [re, f] of PATTERNS) {
    const m = ko.match(re);
    if (m) {
      return f(m);
    }
  }
  return ko;
}

/** 화면 안의 글(자식 요소가 없는 요소와 버튼)을 바꾼다. 바꾼 개수를 돌려준다. */
export function translateTree(root: HTMLElement, lang: Lang = getLang()): number {
  if (lang === "ko") {
    return 0;
  }
  let n = 0;
  for (const e of root.querySelectorAll<HTMLElement>("button, div, span, h1, h2, small, li")) {
    if (e.children.length === 0 && e.textContent) {
      const t = tr(e.textContent.trim(), lang);
      if (t !== e.textContent.trim()) {
        e.textContent = t;
        n++;
      }
    }
  }
  return n;
}
