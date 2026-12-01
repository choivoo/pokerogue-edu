/**
 * 도서관 연습 세트의 문제 은행과 생성기 (#5 한국사·한자, #101 사고력, #102 코딩, #103 독서, #104 받아쓰기,
 * #106 그림·그래프, #108 영어 철자, #122 타입 상성, #127 날씨·필드).
 * 계산으로 만드는 문제는 정답을 직접 계산하고, 읽는 문제는 정답이 글에서 바로 나오도록 썼다.
 */
import { WORDS } from "#app/edu/bank-english";
import { multiStep, scienceQuestion, socialQuestion } from "#app/edu/extra/bank";
import type { Figure } from "#app/edu/extra/figure";
import { choiceQ, numQ, type Question, type QuestionBase } from "#app/edu/question";
import { pick, type Rng, randInt } from "#app/math/math-problems";

const base = (
  subject: QuestionBase["subject"],
  kind: string,
  category: string,
  level: QuestionBase["level"] = 2,
): QuestionBase => ({ subject, kind, category, level });

type Item = [q: string, a: string, wrong: [string, string, string], hint: string, exp: string];
const fromItems = (list: readonly Item[], b: QuestionBase, rng: Rng): Question => {
  const [q, a, w, hint, exp] = pick(rng, list);
  return choiceQ(rng, b, q, a, w, hint, exp);
};

// #region 한국사 (#5)
export const HISTORY: readonly Item[] = [
  [
    "훈민정음(한글)을 만든 임금은?",
    "세종대왕",
    ["정조", "태종", "영조"],
    "집현전 학자들과 함께 만들었어요.",
    "세종대왕이 훈민정음을 만들었어요.",
  ],
  [
    "거북선을 만들어 왜군과 싸운 장군은?",
    "이순신",
    ["강감찬", "을지문덕", "김유신"],
    "임진왜란 때 바다에서 크게 이겼어요.",
    "이순신 장군은 거북선으로 왜군을 물리쳤어요.",
  ],
  [
    "임진왜란이 일어난 해는?",
    "1592년",
    ["1392년", "1492년", "1692년"],
    "조선 선조 때 일어났어요.",
    "임진왜란은 1592년에 일어났어요.",
  ],
  [
    "조선을 세운 사람은?",
    "이성계",
    ["왕건", "주몽", "궁예"],
    "고려의 장군이었다가 새 나라를 세웠어요.",
    "이성계가 1392년에 조선을 세웠어요.",
  ],
  [
    "고구려를 세운 사람은?",
    "주몽",
    ["온조", "박혁거세", "대조영"],
    "동명성왕이라고도 불러요.",
    "주몽(동명성왕)이 고구려를 세웠어요.",
  ],
  [
    "백제를 세운 사람은?",
    "온조",
    ["주몽", "박혁거세", "왕건"],
    "주몽의 아들이라고 전해져요.",
    "온조가 백제를 세웠다고 전해져요.",
  ],
  [
    "신라를 세운 사람은?",
    "박혁거세",
    ["온조", "주몽", "견훤"],
    "알에서 태어났다는 이야기가 전해져요.",
    "박혁거세가 신라를 세웠다고 전해져요.",
  ],
  [
    "삼국을 통일한 나라는?",
    "신라",
    ["고구려", "백제", "발해"],
    "당나라와 힘을 합쳐 백제와 고구려를 멸망시켰어요.",
    "신라가 삼국을 통일했어요(676년).",
  ],
  [
    "발해를 세운 사람은?",
    "대조영",
    ["왕건", "이성계", "궁예"],
    "고구려 사람들이 중심이 되어 세웠어요.",
    "대조영이 발해를 세웠어요(698년).",
  ],
  [
    "고려를 세운 사람은?",
    "왕건",
    ["이성계", "대조영", "견훤"],
    "후삼국을 통일했어요.",
    "왕건이 고려를 세웠어요(918년).",
  ],
  [
    "훈민정음이 널리 알려진(반포된) 해는?",
    "1446년",
    ["1392년", "1592년", "1910년"],
    "세종 28년이에요.",
    "훈민정음은 1446년에 반포되었어요.",
  ],
  [
    "광개토대왕은 어느 나라의 왕이었을까요?",
    "고구려",
    ["백제", "신라", "가야"],
    "넓은 땅을 차지한 힘센 나라였어요.",
    "광개토대왕은 고구려의 왕이에요.",
  ],
  [
    "을지문덕이 살수대첩에서 물리친 나라는?",
    "수나라",
    ["당나라", "거란", "몽골"],
    "고구려 때 일이에요.",
    "을지문덕은 수나라 군대를 물리쳤어요.",
  ],
  [
    "강감찬이 귀주대첩에서 물리친 나라는?",
    "거란",
    ["수나라", "왜", "청나라"],
    "고려 때 일이에요.",
    "강감찬은 거란군을 물리쳤어요.",
  ],
  [
    "3·1 운동이 일어난 해는?",
    "1919년",
    ["1910년", "1945년", "1950년"],
    "독립 만세를 외친 운동이에요.",
    "3·1 운동은 1919년에 일어났어요.",
  ],
  [
    "우리나라가 광복을 맞은 해는?",
    "1945년",
    ["1919년", "1948년", "1950년"],
    "8월 15일이에요.",
    "1945년 8월 15일에 광복을 맞았어요.",
  ],
  [
    "6·25 전쟁이 일어난 해는?",
    "1950년",
    ["1945년", "1948년", "1953년"],
    "6월 25일에 시작되었어요.",
    "6·25 전쟁은 1950년에 일어났어요.",
  ],
  [
    "안중근 의사가 하얼빈에서 처단한 사람은?",
    "이토 히로부미",
    ["이완용", "도요토미 히데요시", "원세개"],
    "독립운동가예요.",
    "안중근 의사는 이토 히로부미를 처단했어요.",
  ],
  [
    "유관순 열사가 참여한 독립운동은?",
    "3·1 운동",
    ["6·10 만세 운동", "광주 학생 운동", "국채 보상 운동"],
    "아우내 장터에서 만세를 불렀어요.",
    "유관순 열사는 3·1 운동에 참여했어요.",
  ],
  [
    "팔만대장경을 보관한 절은?",
    "해인사",
    ["불국사", "통도사", "송광사"],
    "경상남도 합천에 있어요.",
    "팔만대장경은 해인사에 보관되어 있어요.",
  ],
  [
    "석굴암과 불국사가 지어진 시기는?",
    "통일 신라",
    ["고구려", "고려", "조선"],
    "경주에 있어요.",
    "석굴암과 불국사는 통일 신라 때 지어졌어요.",
  ],
  [
    "가장 오래된 금속 활자본 「직지」를 만든 나라는?",
    "고려",
    ["조선", "신라", "백제"],
    "청주 흥덕사에서 찍었어요.",
    "「직지심체요절」은 고려 때 만들어졌어요.",
  ],
  [
    "장영실이 측우기를 만들 때의 임금은?",
    "세종대왕",
    ["태조", "정조", "영조"],
    "비가 온 양을 재는 도구예요.",
    "세종대왕 때 측우기가 만들어졌어요.",
  ],
  [
    "조선 시대의 수도는?",
    "한양",
    ["개경", "평양", "경주"],
    "지금의 서울이에요.",
    "조선의 수도는 한양(지금의 서울)이에요.",
  ],
];

type Hanja = [char: string, meaning: string];
export const HANJA: readonly Hanja[] = [
  ["日", "날 일"],
  ["月", "달 월"],
  ["火", "불 화"],
  ["水", "물 수"],
  ["木", "나무 목"],
  ["金", "쇠 금"],
  ["土", "흙 토"],
  ["山", "메 산"],
  ["川", "내 천"],
  ["人", "사람 인"],
  ["大", "큰 대"],
  ["小", "작을 소"],
  ["中", "가운데 중"],
  ["上", "윗 상"],
  ["下", "아래 하"],
  ["左", "왼 좌"],
  ["右", "오른 우"],
  ["門", "문 문"],
  ["口", "입 구"],
  ["目", "눈 목"],
  ["手", "손 수"],
  ["足", "발 족"],
  ["王", "임금 왕"],
  ["子", "아들 자"],
  ["國", "나라 국"],
  ["學", "배울 학"],
  ["校", "학교 교"],
  ["先", "먼저 선"],
  ["生", "날 생"],
  ["年", "해 년"],
];

export function hanjaQuestion(rng: Rng): Question {
  const [ch, mean] = pick(rng, HANJA);
  const others = HANJA.filter(([, m]) => m !== mean).map(([, m]) => m);
  const wrong = new Set<string>();
  while (wrong.size < 3) {
    wrong.add(pick(rng, others));
  }
  return choiceQ(
    rng,
    base("kor", "hanja", "한자"),
    `'${ch}' 자의 뜻과 소리(훈음)는?`,
    mean,
    [...wrong],
    "요일에 쓰는 글자(日月火水木金土)도 있어요.",
    `'${ch}' 는 '${mean}' 이에요.`,
  );
}
export const historyQuestion = (rng: Rng): Question => fromItems(HISTORY, base("kor", "history", "한국사"), rng);
// #endregion

// #region 독서 (#103): 짧은 글을 읽고 푼다
interface Passage {
  text: string;
  qs: { q: string; a: string; wrong: [string, string, string]; hint: string; exp: string }[];
}
export const PASSAGES: readonly Passage[] = [
  {
    text: "개미는 작지만 힘이 아주 세요. 자기 몸무게보다 수십 배 무거운 먹이도 옮길 수 있어요. 개미들은 서로 힘을 합쳐 먹이를 집으로 나른답니다.",
    qs: [
      {
        q: "개미가 먹이를 집으로 나르는 방법은?",
        a: "서로 힘을 합친다",
        wrong: ["혼자서만 옮긴다", "새에게 부탁한다", "바람에 날려 보낸다"],
        hint: "글의 마지막 문장을 보세요.",
        exp: "개미들은 서로 힘을 합쳐 먹이를 나른다고 했어요.",
      },
      {
        q: "이 글의 중심 내용으로 알맞은 것은?",
        a: "개미는 작지만 힘이 세다",
        wrong: ["개미는 집이 없다", "개미는 먹이를 먹지 않는다", "개미는 크기가 크다"],
        hint: "첫 문장에 중심 생각이 있어요.",
        exp: "첫 문장 '개미는 작지만 힘이 아주 세요.'가 중심 내용이에요.",
      },
    ],
  },
  {
    text: "달은 스스로 빛을 내지 못해요. 우리가 밤에 보는 달빛은 태양의 빛이 달에 부딪혀 우리에게 오는 것이에요. 그래서 달의 모습은 날마다 조금씩 달라 보여요.",
    qs: [
      {
        q: "달이 밝게 보이는 까닭은?",
        a: "태양의 빛이 달에 부딪혀 오기 때문",
        wrong: ["달이 스스로 빛을 내기 때문", "별이 달을 비추기 때문", "지구가 빛을 내기 때문"],
        hint: "둘째 문장을 읽어 보세요.",
        exp: "태양의 빛이 달에 부딪혀 우리에게 와요.",
      },
      {
        q: "글에 따르면 달의 모습은 어떻게 보일까요?",
        a: "날마다 조금씩 달라 보인다",
        wrong: ["늘 똑같아 보인다", "한 달에 한 번만 보인다", "낮에만 보인다"],
        hint: "마지막 문장에 나와요.",
        exp: "달의 모습은 날마다 조금씩 달라 보인다고 했어요.",
      },
    ],
  },
  {
    text: "양치를 할 때 물을 틀어 놓지 않고 컵에 받아서 쓰면 물을 많이 아낄 수 있어요. 작은 습관 하나가 지구를 지키는 첫걸음이에요.",
    qs: [
      {
        q: "글에서 말한 물을 아끼는 방법은?",
        a: "양치할 때 컵에 물을 받아 쓴다",
        wrong: ["양치를 하지 않는다", "물을 계속 틀어 둔다", "비누를 쓰지 않는다"],
        hint: "첫 문장을 읽어 보세요.",
        exp: "컵에 받아서 쓰면 물을 아낄 수 있다고 했어요.",
      },
    ],
  },
  {
    text: "꿀벌은 꽃이 있는 곳을 찾으면 집으로 돌아와 8자 모양으로 춤을 춰요. 이 춤을 보고 다른 꿀벌들이 꽃이 어디에 있는지 알 수 있어요.",
    qs: [
      {
        q: "꿀벌이 8자 모양으로 춤을 추는 까닭은?",
        a: "꽃이 있는 곳을 알려 주려고",
        wrong: ["기분이 좋아서", "적을 쫓으려고", "잠을 자려고"],
        hint: "둘째 문장을 보세요.",
        exp: "춤을 보고 다른 꿀벌들이 꽃이 있는 곳을 알아요.",
      },
    ],
  },
  {
    text: "민수는 비가 오는 날 우산이 없는 친구에게 자기 우산을 함께 씌워 주었어요. 둘은 어깨가 젖었지만 웃으며 걸었어요.",
    qs: [
      {
        q: "민수의 마음으로 알맞은 것은?",
        a: "친구를 돕고 싶은 따뜻한 마음",
        wrong: ["친구를 놀리고 싶은 마음", "혼자 가고 싶은 마음", "비가 싫은 마음"],
        hint: "민수가 한 행동을 떠올려 보세요.",
        exp: "우산을 함께 씌워 준 것은 친구를 돕고 싶은 마음이에요.",
      },
      {
        q: "둘은 비를 맞으면서 어떻게 걸었나요?",
        a: "웃으며 걸었다",
        wrong: ["울면서 걸었다", "싸우면서 걸었다", "뛰어서 갔다"],
        hint: "마지막 문장을 보세요.",
        exp: "어깨가 젖었지만 웃으며 걸었다고 했어요.",
      },
    ],
  },
  {
    text: "종이, 플라스틱, 유리는 따로 모아서 버려야 해요. 종류별로 모아야 다시 쓸 수 있는 새 물건으로 만들 수 있기 때문이에요.",
    qs: [
      {
        q: "쓰레기를 종류별로 따로 모으는 까닭은?",
        a: "다시 쓸 수 있는 물건으로 만들 수 있어서",
        wrong: ["쓰레기통이 작아서", "냄새가 나서", "색이 예뻐서"],
        hint: "마지막 문장에 까닭이 있어요.",
        exp: "종류별로 모아야 새 물건으로 다시 만들 수 있어요.",
      },
    ],
  },
  {
    text: "한글은 세종대왕이 백성들이 쉽게 배우고 쓸 수 있도록 만든 글자예요. 자음과 모음을 합쳐 소리를 적기 때문에 배우기가 쉬워요.",
    qs: [
      {
        q: "세종대왕이 한글을 만든 까닭은?",
        a: "백성들이 쉽게 배우고 쓰게 하려고",
        wrong: ["다른 나라에 팔려고", "글자를 없애려고", "그림을 그리려고"],
        hint: "첫 문장을 읽어 보세요.",
        exp: "백성들이 쉽게 배우고 쓸 수 있도록 만들었다고 했어요.",
      },
      {
        q: "한글이 배우기 쉬운 까닭은?",
        a: "자음과 모음을 합쳐 소리를 적기 때문",
        wrong: ["글자가 하나뿐이어서", "그림으로 되어 있어서", "소리가 나지 않아서"],
        hint: "둘째 문장을 보세요.",
        exp: "자음과 모음을 합쳐 소리를 적기 때문에 쉬워요.",
      },
    ],
  },
  {
    text: "봄에는 꽃이 피고, 여름에는 비가 많이 와요. 가을에는 단풍이 들고 열매를 거두어요. 겨울에는 눈이 내리고 날씨가 추워요.",
    qs: [
      {
        q: "글에서 가을에 볼 수 있는 모습은?",
        a: "단풍이 들고 열매를 거둔다",
        wrong: ["꽃이 핀다", "눈이 내린다", "비가 많이 온다"],
        hint: "'가을에는'으로 시작하는 문장을 찾아보세요.",
        exp: "가을에는 단풍이 들고 열매를 거둔다고 했어요.",
      },
    ],
  },
];

export function readingQuestion(rng: Rng): Question {
  const p = pick(rng, PASSAGES);
  const it = pick(rng, p.qs);
  return choiceQ(
    rng,
    base("kor", "reading", "독서", 2),
    `[글을 읽어요]\n${p.text}\n\n${it.q}`,
    it.a,
    it.wrong,
    it.hint,
    it.exp,
  );
}
// #endregion

// #region 받아쓰기 (#104): 소리를 듣고 바르게 쓴 것을 고른다 (한국어 음성 합성)
export const DICTATION: readonly { right: string; wrong: [string, string]; exp: string }[] = [
  { right: "설거지", wrong: ["설겆이", "설거지이"], exp: "'설거지'가 바른 표기예요." },
  { right: "어떡해", wrong: ["어떻해", "어떡게"], exp: "'어떻게 해'가 줄어든 말은 '어떡해'예요." },
  { right: "왠지", wrong: ["웬지", "왼지"], exp: "'왜 그런지'가 줄어든 말은 '왠지'예요." },
  { right: "며칠", wrong: ["몇일", "며츨"], exp: "날수를 물을 때는 '며칠'이라고 써요." },
  { right: "금세", wrong: ["금새", "금셰"], exp: "'금방'과 같은 뜻의 '금세'가 바른 표기예요." },
  { right: "희한하다", wrong: ["희안하다", "히한하다"], exp: "'희한하다'가 바른 표기예요." },
  { right: "깨끗이", wrong: ["깨끗히", "깨끗이이"], exp: "'깨끗이'로 써요." },
  { right: "역할", wrong: ["역활", "역핧"], exp: "'역할'이 바른 표기예요." },
  { right: "육개장", wrong: ["육계장", "육게장"], exp: "'육개장'이 바른 표기예요." },
  { right: "곰곰이", wrong: ["곰곰히", "곰곰이이"], exp: "'곰곰이'로 써요." },
  { right: "번번이", wrong: ["번번히", "번번이이"], exp: "'번번이'로 써요." },
  { right: "일일이", wrong: ["일일히", "일일이이"], exp: "'일일이'로 써요." },
  { right: "낭떠러지", wrong: ["낭떨어지", "낭떠러찌"], exp: "'낭떠러지'가 바른 표기예요." },
  { right: "베개", wrong: ["베게", "배개"], exp: "'베개'가 바른 표기예요." },
  { right: "바람", wrong: ["바램", "발암"], exp: "'소원'의 뜻으로는 '바람'이 바른 표기예요." },
  { right: "아니에요", wrong: ["아니예요", "아니애요"], exp: "'아니에요'가 바른 표기예요." },
  { right: "오랜만", wrong: ["오랫만", "오랜안"], exp: "'오랜만'이 바른 표기예요." },
  { right: "건드리다", wrong: ["건들이다", "건디리다"], exp: "'건드리다'가 바른 표기예요." },
];

export function dictationQuestion(rng: Rng): Question {
  const d = pick(rng, DICTATION);
  const q = choiceQ(
    rng,
    base("kor", "dictation", "받아쓰기", 1),
    "🔊 버튼을 눌러 낱말을 듣고, 바르게 쓴 것을 고르세요.",
    d.right,
    d.wrong,
    "다시 들으려면 🔊 버튼을 눌러요.",
    `${d.exp} 정답: ${d.right}`,
  );
  return { ...q, speak: d.right };
}
// #endregion

// #region 영어 철자 (#108): 뜻을 보고 바른 철자를 고른다
const mutate = (w: string, rng: Rng): string => {
  const i = randInt(rng, 1, w.length - 2);
  switch (randInt(rng, 0, 2)) {
    case 0:
      return w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2); // 두 글자 바꿈
    case 1:
      return w.slice(0, i) + w.slice(i + 1); // 한 글자 빠짐
    default:
      return w.slice(0, i) + w[i] + w.slice(i); // 한 글자 겹침
  }
};
const REAL = new Set(WORDS.map(w => w.en.toLowerCase()));

export function spellingQuestion(rng: Rng): Question {
  const pool = WORDS.filter(w => /^[a-z]{4,10}$/.test(w.en));
  const w = pick(rng, pool);
  const wrong = new Set<string>();
  let guard = 0;
  while (wrong.size < 3 && guard++ < 200) {
    const m = mutate(w.en, rng);
    if (m !== w.en && !REAL.has(m)) {
      wrong.add(m);
    }
  }
  return choiceQ(
    rng,
    base("eng", "spelling", "영어 철자", 2),
    `'${w.ko}'을(를) 영어로 바르게 쓴 것은?`,
    w.en,
    [...wrong],
    "글자가 빠지거나 바뀐 것을 찾아봐요.",
    `'${w.ko}' = ${w.en}`,
  );
}
// #endregion

// #region 사고력 수학 (#101)
export function brainQuestion(rng: Rng): Question {
  const b = base("math", "brain", "사고력", 3);
  switch (randInt(rng, 0, 6)) {
    case 0: {
      const a = randInt(rng, 1, 20);
      const d = randInt(rng, 2, 9);
      const seq = [a, a + d, a + 2 * d, a + 3 * d];
      return numQ(
        b,
        `규칙을 찾아 □ 안에 알맞은 수를 써요.\n${seq.join(", ")}, □`,
        a + 4 * d,
        "",
        "이웃한 두 수의 차가 일정해요.",
        `${d}씩 커지므로 ${seq[3]} 다음은 ${a + 4 * d}`,
      );
    }
    case 1: {
      const a = randInt(rng, 1, 5);
      const m = randInt(rng, 2, 3);
      const seq = [a, a * m, a * m * m, a * m ** 3];
      return numQ(
        b,
        `규칙을 찾아 □ 안에 알맞은 수를 써요.\n${seq.join(", ")}, □`,
        a * m ** 4,
        "",
        `앞의 수에 ${m}을(를) 곱해요.`,
        `${m}배씩 커지므로 ${a * m ** 4}`,
      );
    }
    case 2: {
      const n = randInt(rng, 1, 5);
      return numQ(
        b,
        `규칙을 찾아 □ 안에 알맞은 수를 써요.\n${[n, n + 1, n + 2, n + 3].map(x => x * x).join(", ")}, □`,
        (n + 4) ** 2,
        "",
        "같은 수를 두 번 곱한 수예요.",
        `${n + 4} × ${n + 4} = ${(n + 4) ** 2}`,
      );
    }
    case 3: {
      const father = randInt(rng, 35, 48);
      const me = randInt(rng, 8, 12);
      const years = randInt(rng, 2, 9);
      return numQ(
        b,
        `지금 아버지는 ${father}살, 나는 ${me}살이에요.\n${years}년 뒤 아버지와 나의 나이를 더하면 몇 살일까요?`,
        father + me + years * 2,
        "살",
        "두 사람 모두 같은 햇수만큼 나이를 먹어요.",
        `${father} + ${me} + ${years}×2 = ${father + me + years * 2}`,
      );
    }
    case 4: {
      const n = randInt(rng, 3, 8);
      return numQ(
        b,
        `${n}명이 서로 한 번씩 모두 악수를 하면 악수는 모두 몇 번일까요?`,
        (n * (n - 1)) / 2,
        "번",
        "한 사람이 (나머지 사람 수)번씩 하고, 두 번 센 것을 나눠요.",
        `${n} × ${n - 1} ÷ 2 = ${(n * (n - 1)) / 2}`,
      );
    }
    case 5: {
      const n = randInt(rng, 3, 7);
      const ways = [1, 1];
      for (let i = 2; i <= n; i++) {
        ways.push(ways[i - 1] + ways[i - 2]);
      }
      return numQ(
        b,
        `계단 ${n}칸을 한 번에 1칸 또는 2칸씩 올라가요. 올라가는 방법은 모두 몇 가지일까요?`,
        ways[n],
        "가지",
        "(n-1칸까지 방법 수) + (n-2칸까지 방법 수)예요.",
        `1칸: 1, 2칸: 2 에서 시작해 더해 가면 ${n}칸은 ${ways[n]}가지`,
      );
    }
    default: {
      const total = randInt(rng, 12, 40);
      const diff = randInt(rng, 2, 8);
      const even = (total + diff) % 2 === 0 ? total : total + 1;
      const big = (even + diff) / 2;
      return numQ(
        b,
        `두 수의 합은 ${even}이고 차는 ${diff}예요. 큰 수는 얼마일까요?`,
        big,
        "",
        "(합 + 차) ÷ 2 가 큰 수예요.",
        `(${even} + ${diff}) ÷ 2 = ${big}`,
      );
    }
  }
}
// #endregion

// #region 코딩 기초 (#102): 로봇 명령어를 따라가 보기
const ARROWS: Record<string, [number, number]> = { "→": [1, 0], "←": [-1, 0], "↑": [0, 1], "↓": [0, -1] };

export function simulate(cmds: string, start: [number, number] = [2, 2]): [number, number] {
  let [x, y] = start;
  for (const c of cmds) {
    const d = ARROWS[c];
    if (d) {
      x += d[0];
      y += d[1];
    }
  }
  return [x, y];
}

export function codingQuestion(rng: Rng): Question {
  const b = base("math", "coding", "코딩", 2);
  if (randInt(rng, 0, 2) === 0) {
    const a = randInt(rng, 2, 4);
    const c = randInt(rng, 1, 3);
    return numQ(
      b,
      `로봇이 명령을 실행해요.\n→ 를 ${a}번, ↑ 를 ${c}번 실행하면 로봇은 모두 몇 번 움직일까요?`,
      a + c,
      "번",
      "두 가지 명령의 횟수를 더해요.",
      `${a} + ${c} = ${a + c}`,
    );
  }
  // 5×5 판의 가운데(2,2)에서 시작해 판 밖으로 나가지 않는 명령 만들기
  let cmds = "";
  let [x, y] = [2, 2];
  const len = randInt(rng, 4, 6);
  while (cmds.length < len) {
    const c = pick(rng, Object.keys(ARROWS));
    const [dx, dy] = ARROWS[c];
    if (x + dx < 0 || x + dx > 4 || y + dy < 0 || y + dy > 4) {
      continue;
    }
    x += dx;
    y += dy;
    cmds += c;
  }
  const loop = randInt(rng, 0, 2) === 0 && cmds.length <= 4;
  const shown = loop ? `(${cmds}) 를 2번 반복` : cmds.split("").join(" ");
  const full = loop ? cmds + cmds : cmds;
  const end = simulate(full);
  if (loop && (end[0] < 0 || end[0] > 4 || end[1] < 0 || end[1] > 4)) {
    return codingQuestion(rng); // 판 밖으로 나가면 다시 만든다
  }
  const fmt = (p: [number, number]) => `(${p[0]}, ${p[1]})`;
  const wrong = new Set<string>();
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, -1],
  ]) {
    const cand = fmt([end[0] + dx, end[1] + dy]);
    if (cand !== fmt(end)) {
      wrong.add(cand);
    }
  }
  const wrongList = [...wrong].sort(() => rng() - 0.5).slice(0, 3);
  return choiceQ(
    rng,
    b,
    `5×5 판 가운데 (2, 2)에서 로봇이 출발해요. (가로, 세로)\n→ 는 오른쪽, ↑ 는 위쪽으로 한 칸이에요.\n명령: ${shown}\n로봇이 도착하는 곳은?`,
    fmt(end),
    wrongList,
    "명령을 한 칸씩 따라가며 좌표를 바꿔요.",
    `차례대로 따라가면 ${fmt(end)} 에 도착해요.`,
  );
}
// #endregion

// #region 그림·그래프 (#106)
const FRUITS = ["사과", "배", "귤", "감", "포도", "딸기"];
export function figureQuestion(rng: Rng): Question {
  const t = randInt(rng, 0, 3);
  if (t === 0) {
    const labels = [...FRUITS].sort(() => rng() - 0.5).slice(0, 4);
    const values = labels.map(() => randInt(rng, 1, 9));
    const fig: Figure = { kind: "bar", labels, values, max: 10 };
    const maxV = Math.max(...values);
    if (values.filter(v => v === maxV).length > 1) {
      return figureQuestion(rng); // 가장 많은 것이 하나일 때만 낸다
    }
    const top = labels[values.indexOf(maxV)];
    const q = choiceQ(
      rng,
      base("math", "figure-bar", "그래프", 2),
      "과일별 개수를 나타낸 막대그래프예요.\n가장 많은 과일은?",
      top,
      labels.filter(l => l !== top),
      "막대가 가장 높은 것을 찾아요.",
      `가장 높은 막대는 ${top}(${maxV}개)예요.`,
    );
    return { ...q, figure: fig };
  }
  if (t === 1) {
    const labels = [...FRUITS].sort(() => rng() - 0.5).slice(0, 4);
    const values = labels.map(() => randInt(rng, 1, 9));
    const i = randInt(rng, 0, 3);
    const q = numQ(
      base("math", "figure-bar", "그래프", 1),
      `과일별 개수를 나타낸 막대그래프예요.\n${labels[i]}은(는) 몇 개일까요?`,
      values[i],
      "개",
      "막대 끝이 가리키는 눈금을 읽어요.",
      `${labels[i]}은(는) ${values[i]}개예요.`,
    );
    return { ...q, figure: { kind: "bar", labels, values, max: 10 } };
  }
  if (t === 2) {
    const kinds = ["circle", "square", "triangle"] as const;
    const items = Array.from({ length: randInt(rng, 7, 12) }, () => pick(rng, kinds));
    const target = pick(rng, kinds);
    const name = { circle: "원", square: "사각형", triangle: "삼각형" }[target];
    const count = items.filter(s => s === target).length;
    const q = numQ(
      base("math", "figure-shape", "도형", 1),
      `그림에서 ${name}은(는) 모두 몇 개일까요?`,
      count,
      "개",
      "빠뜨리지 않게 하나씩 세어요.",
      `${name}은(는) ${count}개예요.`,
    );
    return { ...q, figure: { kind: "shapes", items: [...items] } };
  }
  const hour = randInt(rng, 1, 12);
  const minute = pick(rng, [0, 15, 30, 45]);
  const fmt = (h: number, m: number) => `${h}시${m ? ` ${m}분` : ""}`;
  const wrong = new Set<string>();
  while (wrong.size < 3) {
    const h = hour + pick(rng, [-1, 0, 0, 1]);
    const m = pick(rng, [0, 15, 30, 45]);
    const text = fmt(((h + 11) % 12) + 1, m);
    if (text !== fmt(hour, minute)) {
      wrong.add(text);
    }
  }
  const q = choiceQ(
    rng,
    base("math", "figure-clock", "시계", 1),
    "시계가 가리키는 시각은?",
    fmt(hour, minute),
    [...wrong],
    "짧은바늘은 시, 긴바늘은 분을 가리켜요.",
    `짧은바늘이 ${hour}, 긴바늘이 ${minute / 5}에 있으면 ${fmt(hour, minute)}이에요.`,
  );
  return { ...q, figure: { kind: "clock", hour, minute } };
}
// #endregion

// #region 타입 상성 (#122): 게임의 실제 타입표로 낸다
export const TYPE_NAMES = [
  "노말",
  "격투",
  "비행",
  "독",
  "땅",
  "바위",
  "벌레",
  "고스트",
  "강철",
  "불꽃",
  "물",
  "풀",
  "전기",
  "에스퍼",
  "얼음",
  "드래곤",
  "악",
  "페어리",
] as const;
/** 공격 타입 번호와 방어 타입 번호(PokemonType 0~17) → 배율 */
export type TypeMultiplier = (attack: number, defend: number) => number;

const EFFECT: Record<number, { text: string; label: string }> = {
  2: { text: "효과가 굉장했다! (×2)", label: "×2" },
  0.5: { text: "효과가 별로인 듯하다 (×0.5)", label: "×0.5" },
  1: { text: "보통 효과 (×1)", label: "×1" },
  0: { text: "효과가 없다 (×0)", label: "×0" },
};

export function typeQuestion(rng: Rng, mult: TypeMultiplier): Question {
  // 효과가 있는 짝(×2, ×0.5, ×0)이 더 자주 나오게 한다
  let a = 0;
  let d = 0;
  let m = 1;
  for (let i = 0; i < 60; i++) {
    a = randInt(rng, 0, 17);
    d = randInt(rng, 0, 17);
    m = mult(a, d);
    if (m !== 1 || i > 40) {
      break;
    }
  }
  const correct = EFFECT[m].text;
  const wrong = Object.keys(EFFECT)
    .map(Number)
    .filter(x => x !== m)
    .map(x => EFFECT[x].text);
  return choiceQ(
    rng,
    base("kor", "type-chart", "타입 상성", 2),
    `${TYPE_NAMES[a]} 타입 기술을 ${TYPE_NAMES[d]} 타입 포켓몬에게 쓰면?`,
    correct,
    wrong,
    "포켓몬 게임의 타입 상성표를 떠올려 봐요. 게임 중 기술 정보에서도 볼 수 있어요.",
    `${TYPE_NAMES[a]} → ${TYPE_NAMES[d]}: ${EFFECT[m].label}`,
  );
}
// #endregion

// #region 날씨·필드 (#127): 게임 속 날씨와 필드 효과
export const FIELD: readonly Item[] = [
  [
    "'비'가 내리면 어떤 타입의 기술이 강해질까요?",
    "물 타입",
    ["불꽃 타입", "풀 타입", "전기 타입"],
    "빗물을 떠올려 봐요.",
    "비가 오면 물 타입 기술은 강해지고 불꽃 타입 기술은 약해져요.",
  ],
  [
    "'쾌청'(햇살이 강함) 상태에서 약해지는 타입의 기술은?",
    "물 타입",
    ["불꽃 타입", "풀 타입", "땅 타입"],
    "햇볕이 쨍쨍하면 물이 말라요.",
    "쾌청이면 불꽃 타입 기술은 강해지고 물 타입 기술은 약해져요.",
  ],
  [
    "'모래바람'이 불면 계속 피해를 받는 포켓몬은? (타입 기준)",
    "바위·땅·강철 타입이 아닌 포켓몬",
    ["물 타입 포켓몬", "비행 타입 포켓몬", "전기 타입 포켓몬"],
    "모래바람에서 버티는 타입들이 있어요.",
    "모래바람은 바위·땅·강철 타입이 아니면 매 턴 피해를 줘요.",
  ],
  [
    "'싸라기눈'(우박)이 내리면 계속 피해를 받는 포켓몬은?",
    "얼음 타입이 아닌 포켓몬",
    ["물 타입 포켓몬", "불꽃 타입 포켓몬", "풀 타입 포켓몬"],
    "얼음 타입은 추위에 강해요.",
    "싸라기눈은 얼음 타입이 아니면 매 턴 피해를 줘요.",
  ],
  [
    "'일렉트릭필드'에서 위력이 올라가는 기술의 타입은?",
    "전기 타입",
    ["물 타입", "풀 타입", "독 타입"],
    "필드 이름에 힌트가 있어요.",
    "일렉트릭필드에서는 전기 타입 기술이 강해지고 땅 위의 포켓몬은 잠들지 않아요.",
  ],
  [
    "'그래스필드'에서 위력이 올라가는 기술의 타입은?",
    "풀 타입",
    ["얼음 타입", "전기 타입", "불꽃 타입"],
    "필드 이름에 힌트가 있어요.",
    "그래스필드에서는 풀 타입 기술이 강해지고 땅 위의 포켓몬이 조금씩 회복해요.",
  ],
  [
    "'미스트필드'가 땅 위의 포켓몬에게 막아 주는 것은?",
    "상태 이상",
    ["물리 공격", "모든 기술", "교체"],
    "안개가 끼면 몸이 보호돼요.",
    "미스트필드는 땅 위의 포켓몬이 상태 이상에 걸리지 않게 해 줘요.",
  ],
  [
    "'사이코필드'에서 위력이 올라가는 기술의 타입은?",
    "에스퍼 타입",
    ["악 타입", "고스트 타입", "격투 타입"],
    "필드 이름에 힌트가 있어요.",
    "사이코필드에서는 에스퍼 타입 기술이 강해지고 땅 위의 포켓몬은 선제 기술을 맞지 않아요.",
  ],
];
// #endregion

export const fieldQuestion = (rng: Rng): Question => fromItems(FIELD, base("kor", "field", "날씨·필드", 2), rng);

export interface PracticeSet {
  id: string;
  name: string;
  emoji: string;
  desc: string;
  idea: string;
}

export const PRACTICE_SETS: readonly PracticeSet[] = [
  { id: "history", name: "한국사", emoji: "📜", desc: "우리 역사 인물과 사건", idea: "#5" },
  { id: "hanja", name: "한자", emoji: "🈶", desc: "기초 한자의 뜻과 소리", idea: "#5" },
  { id: "reading", name: "독서", emoji: "📖", desc: "짧은 글을 읽고 풀기", idea: "#103" },
  { id: "dictation", name: "받아쓰기", emoji: "✏️", desc: "소리를 듣고 바른 표기 고르기", idea: "#104" },
  { id: "spelling", name: "영어 철자", emoji: "🔤", desc: "뜻을 보고 바른 철자 고르기", idea: "#108" },
  { id: "brain", name: "사고력 수학", emoji: "🧠", desc: "규칙 찾기와 생각하는 문제", idea: "#101" },
  { id: "coding", name: "코딩 기초", emoji: "🤖", desc: "로봇 명령을 따라가 보기", idea: "#102" },
  { id: "figure", name: "그림·그래프", emoji: "📊", desc: "그래프·도형·시계 읽기", idea: "#106" },
  { id: "social", name: "사회", emoji: "🗺️", desc: "우리나라와 세계, 생활 속 사회", idea: "#4" },
  { id: "science", name: "과학", emoji: "🔬", desc: "생물·지구·소리·빛 같은 과학", idea: "#4" },
  {
    id: "steps",
    name: "서술형(단계 풀이)",
    emoji: "🧩",
    desc: "한 문제를 2단계로 나누어 풀기 (3묶음, 6단계)",
    idea: "#6",
  },
  { id: "types", name: "타입 상성", emoji: "⚡", desc: "포켓몬 타입표로 과학 연습", idea: "#122" },
  { id: "field", name: "날씨·필드", emoji: "🌦️", desc: "게임 속 날씨와 필드 효과", idea: "#127" },
];

export function makePracticeQuestion(id: string, rng: Rng, typeMult?: TypeMultiplier): Question {
  switch (id) {
    case "history":
      return historyQuestion(rng);
    case "hanja":
      return hanjaQuestion(rng);
    case "reading":
      return readingQuestion(rng);
    case "dictation":
      return dictationQuestion(rng);
    case "spelling":
      return spellingQuestion(rng);
    case "brain":
      return brainQuestion(rng);
    case "coding":
      return codingQuestion(rng);
    case "figure":
      return figureQuestion(rng);
    case "social":
      return socialQuestion(rng);
    case "science":
      return scienceQuestion(rng);
    case "steps":
      return multiStep(rng)[0];
    case "types":
      return typeQuestion(rng, typeMult ?? (() => 1));
    case "field":
      return fieldQuestion(rng);
    default:
      throw new Error(`알 수 없는 연습 세트: ${id}`);
  }
}
