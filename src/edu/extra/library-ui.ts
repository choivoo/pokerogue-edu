/** 도서관 허브 (#118): 연습 세트를 한곳에서 고른다. */
import { gameTypeChart, runPractice } from "#app/edu/extra/practice";
import { PRACTICE_SETS } from "#app/edu/extra/practice-bank";
import { translateTree } from "#app/edu/i18n/lang";
import { baseCss, closeOverlay, el, isolateKeys } from "#app/edu/ui-kit";
import { loadCounters } from "#app/edu/world/counters";

export const LIBRARY_OVERLAY_ID = "edu-library-overlay";
const CSS = `${baseCss(LIBRARY_OVERLAY_ID, "#a8d8f8", "#4878a0")}
#${LIBRARY_OVERLAY_ID} .lb-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:calc(8 * var(--s))}
#${LIBRARY_OVERLAY_ID} .lb-grid button{text-align:left;padding:calc(8 * var(--s)) calc(12 * var(--s));min-height:calc(86 * var(--s))}
#${LIBRARY_OVERLAY_ID} .lb-grid small{display:block;font-size:calc(20 * var(--s) * var(--f));color:#cfe0ff}
`;

export function showLibrary(opts: { username: string; run?: typeof runPractice }): Promise<void> {
  return new Promise(resolve => {
    document.getElementById(LIBRARY_OVERLAY_ID)?.remove();
    const run = opts.run ?? runPractice;
    const root = el("div", { attrs: { id: LIBRARY_OVERLAY_ID, role: "dialog", "aria-modal": "true" } });
    root.appendChild(el("style", { text: CSS }));
    const card = el("div", { class: "ek-card" });
    root.appendChild(card);
    isolateKeys(root);
    const sub = el("div", { class: "ek-sub" });
    const msg = el("div", { class: "ek-msg" });
    const grid = el("div", { class: "lb-grid" });
    const refresh = () => {
      sub.textContent = `연습 세트 ${PRACTICE_SETS.length}개 · 지금까지 ${loadCounters(opts.username).practiceDone}번 연습했어요 · 한 세트에 5문제`;
    };
    for (const s of PRACTICE_SETS) {
      const b = el(
        "button",
        { class: "ghost", attrs: { type: "button", "data-set": s.id } },
        el("span", { text: `${s.emoji} ${s.name}` }),
        el("small", { text: s.desc }),
      );
      b.addEventListener("click", async () => {
        root.style.display = "none";
        try {
          const typeMult = s.id === "types" ? await gameTypeChart() : undefined;
          if (s.id === "types" && !typeMult) {
            msg.className = "ek-msg";
            msg.textContent = "타입 상성은 게임 안에서만 열 수 있어요.";
            return;
          }
          const r = await run({ username: opts.username, setId: s.id, ...(typeMult ? { typeMult } : {}) });
          msg.className = "ek-msg ok";
          msg.textContent = `${s.name} 연습 끝! ${r.total}문제 중 ${r.correct}문제를 한 번에 맞혔어요.`;
          refresh();
        } finally {
          root.style.display = "";
        }
      });
      grid.append(b);
    }
    const close = el("button", { class: "go", text: "닫기", attrs: { type: "button" } });
    close.addEventListener("click", () => closeOverlay(root, resolve));
    card.append(
      el("div", { class: "ek-title", text: "📚 도서관" }),
      sub,
      grid,
      msg,
      el("div", { class: "ek-row" }, close),
    );
    translateTree(root);
    document.body.appendChild(root);
    refresh();
  });
}
