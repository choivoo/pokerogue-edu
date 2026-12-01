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
  ["🧰 학습 도구", "🧰 Study Tools"],
  ["← 도구 목록", "← Tools"],
  ["📓 오답 노트", "📓 Wrong-answer notebook"],
  ["🗓️ 맞춤 플랜", "🗓️ My study plan"],
  ["📝 단원 평가", "📝 Unit test"],
  ["🎓 학기말 총정리", "🎓 Term summary"],
  ["📈 학습 분석", "📈 Study analysis"],
  ["🪪 기록 카드", "🪪 Record card"],
  ["🐷 저금통", "🐷 Piggy bank"],
  ["🎁 위시리스트", "🎁 Wish list"],
  ["🏆 시즌 패스", "🏆 Season pass"],
  ["🎂 기념일", "🎂 Anniversary"],
  ["🎒 진급", "🎒 Promotion"],
  ["⚙️ 설정", "⚙️ Settings"],
  ["♿ 편의·접근성", "♿ Accessibility"],
  ["📚 도서관", "📚 Library"],
  ["단원 평가 시작", "Start unit test"],
  ["다시 풀기(5개)", "Retry (5)"],
  ["기록 카드 저장", "Save record card"],
  ["모두 찾기", "Withdraw all"],
  ["50점 맡기기", "Deposit 50"],
  ["100점 맡기기", "Deposit 100"],
  ["10점 맡기기", "Deposit 10"],
  ["위시리스트에 담기", "Add to wish list"],
  ["위시리스트 비우기", "Clear wish list"],
  ["받을 보상 모두 받기", "Claim all rewards"],
  ["저장", "Save"],
  ["지우기", "Clear"],
  ["색약 모드 바꾸기", "Change color-blind mode"],
  ["저학년 모드 켜기", "Turn on junior mode"],
  ["저학년 모드 끄기", "Turn off junior mode"],
  ["지원 모드 켜기", "Turn on support mode"],
  ["지원 모드 끄기", "Turn off support mode"],
  ["야간 모드 켜기", "Turn on night mode"],
  ["야간 모드 끄기", "Turn off night mode"],
  ["읽기 쉬운 글꼴 켜기", "Turn on easy-read font"],
  ["읽기 쉬운 글꼴 끄기", "Turn off easy-read font"],
  ["터치 영역 크기 바꾸기", "Change touch size"],
  ["도움말 열기", "Open help"],
  ["자동 보정 켜기", "Turn on auto level"],
  ["자동 보정 끄기", "Turn off auto level"],
  ["도움말", "Help"],
  ["📚 도서관", "📚 Library"],
  ["우리 역사 인물과 사건", "People and events in Korean history"],
  ["기초 한자의 뜻과 소리", "Meaning and sound of basic Hanja"],
  ["짧은 글을 읽고 풀기", "Read a short text and answer"],
  ["소리를 듣고 바른 표기 고르기", "Listen and choose the correct spelling"],
  ["뜻을 보고 바른 철자 고르기", "Choose the correct English spelling"],
  ["규칙 찾기와 생각하는 문제", "Patterns and thinking problems"],
  ["로봇 명령을 따라가 보기", "Follow the robot's commands"],
  ["그래프·도형·시계 읽기", "Read graphs, shapes, and clocks"],
  ["우리나라와 세계, 생활 속 사회", "Korea, the world, and everyday society"],
  ["생물·지구·소리·빛 같은 과학", "Science: living things, Earth, sound, light"],
  ["한 문제를 2단계로 나누어 풀기 (3묶음, 6단계)", "Solve one problem in 2 steps (3 sets, 6 steps)"],
  ["포켓몬 타입표로 과학 연습", "Practice with the Pokémon type chart"],
  ["게임 속 날씨와 필드 효과", "Weather and field effects in the game"],
  ["연습 세트", "Practice sets"],
  ["🌟 이번 달 MVP", "🌟 MVP of the month"],
  ["테마 색", "Theme colors"],
  ["아바타", "Avatars"],
  ["시즌", "Season"],
  ["비밀", "Secrets"],
  ["📖 한국사", "📖 Korean history"],
  ["📜 한국사", "📜 Korean history"],
  ["🈶 한자", "🈶 Hanja"],
  ["📖 독서", "📖 Reading"],
  ["✏️ 받아쓰기", "✏️ Dictation"],
  ["🔤 영어 철자", "🔤 English spelling"],
  ["🧠 사고력 수학", "🧠 Thinking math"],
  ["🤖 코딩 기초", "🤖 Coding basics"],
  ["📊 그림·그래프", "📊 Figures & graphs"],
  ["🗺️ 사회", "🗺️ Social studies"],
  ["🔬 과학", "🔬 Science"],
  ["🧩 서술형(단계 풀이)", "🧩 Step-by-step problems"],
  ["⚡ 타입 상성", "⚡ Type matchups"],
  ["🌦️ 날씨·필드", "🌦️ Weather & fields"],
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
