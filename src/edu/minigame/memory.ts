/** 짝 맞추기 (#191): 영어 단어와 뜻의 짝을 찾는 카드 게임. 규칙(순수 함수)과 화면을 나눴다. */
import { WORDS } from "#app/edu/bank-english";
import { baseCss, closeOverlay, el, isolateKeys } from "#app/edu/ui-kit";
import { pick, type Rng, randInt } from "#app/math/math-problems";

export interface Card {
  id: number;
  /** 같은 pair 끼리 짝 */
  pair: number;
  text: string;
  lang: "en" | "ko";
}

export interface MemoryState {
  cards: Card[];
  /** 짝을 맞춘 카드 id */
  matched: Set<number>;
  /** 지금 뒤집혀 있는(짝을 못 맞춘) 카드 id, 최대 2장 */
  open: number[];
  moves: number;
}

export function newGame(rng: Rng, pairs = 6): MemoryState {
  const words = new Map<string, { en: string; ko: string }>();
  while (words.size < pairs) {
    const w = pick(rng, WORDS);
    if (![...words.values()].some(x => x.ko === w.ko)) {
      words.set(w.en.toLowerCase(), w);
    }
  }
  const cards: Card[] = [...words.values()].flatMap((w, pair) => [
    { id: 0, pair, text: w.en, lang: "en" as const },
    { id: 0, pair, text: w.ko, lang: "ko" as const },
  ]);
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randInt(rng, 0, i);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  cards.forEach((c, i) => {
    c.id = i;
  });
  return { cards, matched: new Set(), open: [], moves: 0 };
}

/** 카드를 뒤집는다. 두 장이 열려 있었으면 먼저 닫고(안 맞았던 것) 새로 연다. */
export function flip(state: MemoryState, id: number): MemoryState {
  if (state.matched.has(id) || state.open.includes(id) || !state.cards[id]) {
    return state;
  }
  const open = state.open.length >= 2 ? [] : [...state.open];
  open.push(id);
  if (open.length < 2) {
    return { ...state, open };
  }
  const [a, b] = open.map(i => state.cards[i]);
  const matched = new Set(state.matched);
  let rest = open;
  if (a.pair === b.pair && a.lang !== b.lang) {
    matched.add(a.id);
    matched.add(b.id);
    rest = [];
  }
  return { ...state, matched, open: rest.length > 0 ? open : [], moves: state.moves + 1 };
}

export const isWon = (s: MemoryState): boolean => s.matched.size === s.cards.length;

const KEY = "pkr_edu_memory:";
export const loadBestMoves = (username: string): number | null => {
  try {
    const n = Number(localStorage.getItem(KEY + username));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
};

export const MEMORY_OVERLAY_ID = "edu-memory-overlay";
const CSS = `${baseCss(MEMORY_OVERLAY_ID, "#78f8d8", "#30a090")}
#${MEMORY_OVERLAY_ID} .mm-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:calc(10 * var(--s))}
#${MEMORY_OVERLAY_ID} .mm-card{min-height:calc(110 * var(--s));font-size:calc(28 * var(--s) * var(--f))}
#${MEMORY_OVERLAY_ID} .mm-card.done{background:#38a048;box-shadow:inset 0 calc(-5 * var(--s)) 0 #206028}
`;

export function showMemory(opts: { username: string; rng?: Rng }): Promise<{ moves: number; best: number }> {
  return new Promise(resolve => {
    document.getElementById(MEMORY_OVERLAY_ID)?.remove();
    let state = newGame(opts.rng ?? Math.random);
    const root = el("div", { attrs: { id: MEMORY_OVERLAY_ID, role: "dialog", "aria-modal": "true" } });
    root.appendChild(el("style", { text: CSS }));
    const card = el("div", { class: "ek-card" });
    root.appendChild(card);
    isolateKeys(root);
    const info = el("div", { class: "ek-sub" });
    const grid = el("div", { class: "mm-grid" });
    const msg = el("div", { class: "ek-msg" });
    const close = el("button", { class: "go", text: "닫기", attrs: { type: "button" } });
    let best = loadBestMoves(opts.username) ?? 0;
    const finish = () => closeOverlay(root, () => resolve({ moves: state.moves, best }));
    close.addEventListener("click", finish);
    const draw = () => {
      info.textContent = `영어 단어와 뜻의 짝을 찾아요 · 뒤집은 횟수 ${state.moves}${best ? ` · 최고 기록 ${best}번` : ""}`;
      grid.replaceChildren(
        ...state.cards.map(c => {
          const shown = state.matched.has(c.id) || state.open.includes(c.id);
          const b = el("button", {
            class: `ghost mm-card${state.matched.has(c.id) ? " done" : ""}`,
            text: shown ? c.text : "❓",
            attrs: { type: "button", "data-id": String(c.id) },
          });
          b.addEventListener("click", () => {
            state = flip(state, c.id);
            if (isWon(state)) {
              const record = best === 0 || state.moves < best;
              if (record) {
                best = state.moves;
                try {
                  localStorage.setItem(KEY + opts.username, String(best));
                } catch {
                  // 저장 못 하면 이번 접속 동안만
                }
              }
              msg.className = "ek-msg ok";
              msg.textContent = `모두 맞혔어요! ${state.moves}번 만에 끝${record ? " — 새 기록!" : ""}`;
            }
            draw();
          });
          return b;
        }),
      );
    };
    card.append(
      el("div", { class: "ek-title", text: "🃏 짝 맞추기" }),
      info,
      grid,
      msg,
      el("div", { class: "ek-row" }, close),
    );
    document.body.appendChild(root);
    draw();
  });
}
