/**
 * 도움말 · 튜토리얼 (#170 다문화 학생용 쉬운 한국어 도움말, #70 첫 플레이 안내).
 * 쉬운 낱말과 짧은 문장으로 쓰고, 영어 뜻을 함께 적었다.
 */
import { baseCss, closeOverlay, el, isolateKeys } from "#app/edu/ui-kit";

export interface Term {
  word: string;
  easy: string;
  en: string;
}

export const GLOSSARY: readonly Term[] = [
  {
    word: "층",
    easy: "게임에서 올라가는 칸이에요. 층이 높을수록 어려워요.",
    en: "floor — a level you climb in the game",
  },
  {
    word: "문제 관문",
    easy: "층과 층 사이에 있는 문이에요. 문제를 풀면 열려요.",
    en: "question gate — solve the question to open the door",
  },
  { word: "정답", easy: "맞는 답이에요.", en: "correct answer" },
  { word: "오답", easy: "틀린 답이에요. 괜찮아요, 다시 해 봐요.", en: "wrong answer — it's okay, try again" },
  { word: "힌트", easy: "문제를 풀 때 도와주는 작은 도움말이에요.", en: "hint — a little help" },
  { word: "해설", easy: "답이 왜 그런지 알려 주는 설명이에요.", en: "explanation — why the answer is right" },
  { word: "복습", easy: "틀린 문제를 다시 한 번 풀어 보는 것이에요.", en: "review — practice a missed question again" },
  { word: "단원", easy: "교과서에서 한 가지 주제를 배우는 부분이에요.", en: "unit — one topic in the textbook" },
  {
    word: "학습 포인트",
    easy: "문제를 풀면 모이는 점수예요. 꾸미기나 상점에서 써요.",
    en: "learning points — collect them and spend them in the shop",
  },
  {
    word: "보스",
    easy: "지역의 마지막 층에서 만나는 퀴즈 상대예요. 져도 괜찮아요.",
    en: "boss — a quiz challenge at the end of a zone; it's okay to lose",
  },
  { word: "연속 정답", easy: "틀리지 않고 계속 맞히는 것이에요.", en: "streak — getting answers right in a row" },
  {
    word: "랭킹",
    easy: "같은 반 친구들과 점수를 견주는 표예요. 동의해야 올라가요.",
    en: "ranking — a score table with classmates (only with consent)",
  },
  { word: "백업", easy: "내 기록을 파일로 따로 저장해 두는 것이에요.", en: "backup — save your records as a file" },
  {
    word: "학습 설정",
    easy: "과목, 학년, 학기를 고르는 곳이에요.",
    en: "learning settings — choose subject, grade, and term",
  },
];

export const TUTORIAL: readonly { title: string; text: string }[] = [
  { title: "1. 게임을 시작해요", text: "포켓몬과 함께 탑을 올라가요. 싸움에서 이기면 문제 관문이 나와요." },
  {
    title: "2. 문제를 풀어요",
    text: "숫자를 누르거나 보기를 골라요. 틀려도 괜찮아요. 해설을 읽으면 다음에 맞힐 수 있어요.",
  },
  { title: "3. 보상을 받아요", text: "문제를 맞히면 보상이 열려요. 한 번에 맞히면 보상이 더 좋아요." },
  {
    title: "4. 메뉴에서 학습 리포트를 열어요",
    text: "메뉴의 「학습 리포트」에서 내 기록, 오답 노트, 도서관, 꾸미기를 볼 수 있어요.",
  },
  {
    title: "5. 매일 조금씩 해요",
    text: "하루에 한 번 「오늘의 도전」을 하면 연속 학습 보너스를 받아요. 쉬는 시간도 꼭 가져요!",
  },
];

const DONE_KEY = "pkr_edu_tutorial_done";
export const isTutorialDone = (): boolean => {
  try {
    return localStorage.getItem(DONE_KEY) === "1";
  } catch {
    return true; // 저장소를 못 쓰면 귀찮게 하지 않는다
  }
};
export const markTutorialDone = (): void => {
  try {
    localStorage.setItem(DONE_KEY, "1");
  } catch {
    // 저장 못 하면 이번 접속 동안만
  }
};

export const HELP_OVERLAY_ID = "edu-help-overlay";
const CSS = `${baseCss(HELP_OVERLAY_ID, "#a8f8c8", "#40a070")}
#${HELP_OVERLAY_ID} .hp-item{background:#202840;border-radius:calc(8 * var(--s));padding:calc(8 * var(--s)) calc(12 * var(--s));margin:calc(4 * var(--s)) 0;font-size:calc(26 * var(--s) * var(--f))}
#${HELP_OVERLAY_ID} .hp-item b{color:#f8d030}
#${HELP_OVERLAY_ID} .hp-item small{display:block;color:#9fb0e8;font-size:calc(22 * var(--s) * var(--f))}
`;

function frame(id: string, title: string): { root: HTMLElement; card: HTMLElement } {
  document.getElementById(id)?.remove();
  const root = el("div", { attrs: { id, role: "dialog", "aria-modal": "true" } });
  root.appendChild(el("style", { text: CSS }));
  const card = el("div", { class: "ek-card" });
  root.appendChild(card);
  isolateKeys(root);
  card.append(el("div", { class: "ek-title", text: title }));
  return { root, card };
}

/** 쉬운 낱말 도움말 */
export function showHelp(opts: { onTutorial?: () => void } = {}): Promise<void> {
  return new Promise(resolve => {
    const { root, card } = frame(HELP_OVERLAY_ID, "❓ 도움말 · Help");
    card.append(el("div", { class: "ek-sub", text: "어려운 낱말을 쉽게 설명해요. (English meanings included)" }));
    for (const t of GLOSSARY) {
      card.append(
        el("div", { class: "hp-item" }, el("b", { text: t.word }), ` — ${t.easy}`, el("small", { text: t.en })),
      );
    }
    const tut = el("button", { class: "ghost", text: "처음 안내 다시 보기", attrs: { type: "button" } });
    tut.addEventListener("click", () => {
      closeOverlay(root, () => {
        opts.onTutorial?.();
        resolve();
      });
    });
    const close = el("button", { class: "go", text: "닫기", attrs: { type: "button" } });
    close.addEventListener("click", () => closeOverlay(root, resolve));
    card.append(el("div", { class: "ek-row grow" }, tut, close));
    document.body.appendChild(root);
  });
}

/** 처음 안내: 5장. 끝까지 보거나 건너뛰면 다시 자동으로 뜨지 않는다. */
export function showTutorial(): Promise<void> {
  return new Promise(resolve => {
    const { root, card } = frame("edu-tutorial-overlay", "🎮 처음 오셨나요?");
    let i = 0;
    const step = el("div", { class: "hp-item" });
    const dots = el("div", { class: "ek-sub" });
    const next = el("button", { class: "go", text: "다음", attrs: { type: "button" } });
    const skip = el("button", { class: "ghost", text: "건너뛰기", attrs: { type: "button" } });
    const draw = () => {
      const s = TUTORIAL[i];
      step.replaceChildren(el("b", { text: s.title }), el("div", { text: s.text }));
      dots.textContent = `${i + 1} / ${TUTORIAL.length}`;
      next.textContent = i === TUTORIAL.length - 1 ? "시작하기" : "다음";
    };
    const finish = () => {
      markTutorialDone();
      closeOverlay(root, resolve);
    };
    next.addEventListener("click", () => {
      if (i >= TUTORIAL.length - 1) {
        finish();
        return;
      }
      i++;
      draw();
    });
    skip.addEventListener("click", finish);
    card.append(dots, step, el("div", { class: "ek-row grow" }, skip, next));
    document.body.appendChild(root);
    draw();
  });
}
