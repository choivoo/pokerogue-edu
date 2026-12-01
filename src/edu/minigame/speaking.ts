/**
 * 영어 말하기 (#8): 단어를 마이크로 따라 읽으면 얼마나 비슷한지 별(0~3)로 알려 준다.
 * 브라우저의 음성 인식(SpeechRecognition)을 쓰며, 지원하지 않는 기기에서는 쓸 수 없다고 안내한다.
 * 소리는 서버로 보내지 않고, 인식된 글자만 이 화면에서 비교한다. (인식은 브라우저/기기 제공자가 처리할 수 있다)
 */
import { WORDS } from "#app/edu/bank-english";
import { baseCss, closeOverlay, el, isolateKeys } from "#app/edu/ui-kit";
import { pick, type Rng } from "#app/math/math-problems";

/** 편집 거리 */
export function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) {
    dp[0][j] = j;
  }
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

const norm = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** 0~1: 1 이면 똑같이 읽음 */
export function similarity(target: string, heard: string): number {
  const a = norm(target);
  const b = norm(heard);
  if (!a || !b) {
    return 0;
  }
  return Math.max(0, 1 - editDistance(a, b) / Math.max(a.length, b.length));
}

/** 별 0~3: 90%↑ 3개, 70%↑ 2개, 40%↑ 1개 */
export function stars(sim: number): 0 | 1 | 2 | 3 {
  return sim >= 0.9 ? 3 : sim >= 0.7 ? 2 : sim >= 0.4 ? 1 : 0;
}

/** 여러 후보 중 가장 비슷한 것으로 채점 */
export function bestOf(target: string, candidates: readonly string[]): number {
  return Math.max(0, ...candidates.map(c => similarity(target, c)));
}

interface RecognitionLike {
  lang: string;
  maxAlternatives: number;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}
type RecognitionCtor = new () => RecognitionLike;

export function recognitionCtor(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** 한 번 듣고 후보 글자들을 돌려준다. 실패하면 빈 목록. */
export function listenOnce(): Promise<string[]> {
  return new Promise(resolve => {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      resolve([]);
      return;
    }
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.maxAlternatives = 3;
    rec.interimResults = false;
    let done = false;
    const end = (list: string[]) => {
      if (!done) {
        done = true;
        resolve(list);
      }
    };
    rec.onresult = e => end(Array.from(e.results[0] ?? [], a => a.transcript));
    rec.onerror = () => end([]);
    rec.onend = () => end([]);
    try {
      rec.start();
    } catch {
      end([]);
    }
  });
}

export const SPEAKING_OVERLAY_ID = "edu-speaking-overlay";
const CSS = `${baseCss(SPEAKING_OVERLAY_ID, "#f8d878", "#a08030")}
#${SPEAKING_OVERLAY_ID} .sp-word{font-size:calc(70 * var(--s) * var(--f));text-align:center;margin:calc(10 * var(--s)) 0}
`;

export function showSpeaking(opts: { rng?: Rng; listen?: () => Promise<string[]> } = {}): Promise<number> {
  return new Promise(resolve => {
    document.getElementById(SPEAKING_OVERLAY_ID)?.remove();
    const listen = opts.listen ?? listenOnce;
    const rng = opts.rng ?? Math.random;
    const root = el("div", { attrs: { id: SPEAKING_OVERLAY_ID, role: "dialog", "aria-modal": "true" } });
    root.appendChild(el("style", { text: CSS }));
    const card = el("div", { class: "ek-card" });
    root.appendChild(card);
    isolateKeys(root);
    const word = el("div", { class: "sp-word" });
    const meaning = el("div", { class: "ek-sub" });
    const msg = el("div", { class: "ek-msg" });
    const mic = el("button", { class: "go", text: "🎤 말하기", attrs: { type: "button" } });
    const next = el("button", { class: "ghost", text: "다음 단어", attrs: { type: "button" } });
    const close = el("button", { class: "ghost", text: "그만하기", attrs: { type: "button" } });
    let current = pick(rng, WORDS);
    let total = 0;
    let rounds = 0;
    const setWord = () => {
      current = pick(rng, WORDS);
      word.textContent = current.en;
      meaning.textContent = `뜻: ${current.ko}`;
      msg.textContent = "";
    };
    mic.addEventListener("click", async () => {
      if (!recognitionCtor() && !opts.listen) {
        msg.className = "ek-msg";
        msg.textContent = "이 기기(브라우저)는 음성 인식을 지원하지 않아요. 크롬 같은 브라우저에서 해 보세요.";
        return;
      }
      msg.className = "ek-msg ok";
      msg.textContent = "듣고 있어요… 단어를 말해 보세요!";
      mic.disabled = true;
      const heard = await listen();
      mic.disabled = false;
      if (heard.length === 0) {
        msg.className = "ek-msg";
        msg.textContent = "소리를 못 들었어요. 마이크 허용을 확인하고 다시 해 보세요.";
        return;
      }
      const s = stars(bestOf(current.en, heard));
      total += s;
      rounds++;
      msg.className = "ek-msg ok";
      msg.textContent = `${"⭐".repeat(s)}${"☆".repeat(3 - s)}  들린 말: ${heard[0]}`;
    });
    next.addEventListener("click", setWord);
    close.addEventListener("click", () => closeOverlay(root, () => resolve(total)));
    card.append(
      el("div", { class: "ek-title", text: "🎤 영어 말하기" }),
      el("div", { class: "ek-sub", text: "단어를 소리 내어 읽어 보세요. 얼마나 비슷한지 별로 알려 줘요." }),
      word,
      meaning,
      msg,
      el("div", { class: "ek-row grow" }, mic, next, close),
    );
    document.body.appendChild(root);
    setWord();
    void rounds;
  });
}
