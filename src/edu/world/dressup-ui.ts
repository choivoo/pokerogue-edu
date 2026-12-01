/** 꾸미기 가게: 학습 포인트로 테마 색과 아바타를 사고, 고른다. */
import { loadWallet } from "#app/edu/game/wallet";
import { translateTree } from "#app/edu/i18n/lang";
import { baseCss, closeOverlay, el, isolateKeys } from "#app/edu/ui-kit";
import {
  AVATARS,
  type BuyResult,
  buyAvatar,
  buyTheme,
  equipAvatar,
  equipTheme,
  THEMES,
} from "#app/edu/world/cosmetics";
import { loadCounters } from "#app/edu/world/counters";

export const DRESSUP_OVERLAY_ID = "edu-dressup-overlay";
const CSS = `${baseCss(DRESSUP_OVERLAY_ID, "#f8a8c8", "#a05080")}
#${DRESSUP_OVERLAY_ID} .du-grid{display:flex;flex-wrap:wrap;gap:calc(8 * var(--s))}
#${DRESSUP_OVERLAY_ID} .du-grid button{min-width:calc(150 * var(--s))}
`;

const MSG: Record<BuyResult, string> = {
  ok: "샀어요!",
  owned: "이미 가지고 있어요.",
  poor: "학습 포인트가 모자라요.",
  unknown: "알 수 없는 물건이에요.",
};

export function showDressUp(opts: { username: string }): Promise<void> {
  return new Promise(resolve => {
    document.getElementById(DRESSUP_OVERLAY_ID)?.remove();
    const { username } = opts;
    const root = el("div", { attrs: { id: DRESSUP_OVERLAY_ID, role: "dialog", "aria-modal": "true" } });
    root.appendChild(el("style", { text: CSS }));
    const card = el("div", { class: "ek-card" });
    root.appendChild(card);
    isolateKeys(root);
    const sub = el("div", { class: "ek-sub" });
    const themes = el("div", { class: "du-grid" });
    const avatars = el("div", { class: "du-grid" });
    const msg = el("div", { class: "ek-msg" });
    const say = (t: string, ok: boolean) => {
      msg.className = `ek-msg${ok ? " ok" : ""}`;
      msg.textContent = t;
    };
    const draw = () => {
      const c = loadCounters(username);
      sub.textContent = `학습 포인트 ${loadWallet(username).points}점 · 아바타 ${c.avatar}`;
      themes.replaceChildren(
        ...THEMES.map(t => {
          const owned = c.themesOwned.includes(t.id);
          const b = el("button", {
            class: c.theme === t.id ? "ghost on" : "ghost",
            text: owned ? (c.theme === t.id ? `✔ ${t.name}` : `${t.name} 쓰기`) : `${t.name} (${t.cost}점)`,
            attrs: { type: "button", "data-theme": t.id },
          });
          b.addEventListener("click", () => {
            if (owned) {
              equipTheme(username, t.id);
              say(`${t.name} 테마를 쓰고 있어요.`, true);
            } else {
              const r = buyTheme(username, t.id);
              say(MSG[r], r === "ok");
              if (r === "ok") {
                equipTheme(username, t.id);
              }
            }
            draw();
          });
          return b;
        }),
      );
      avatars.replaceChildren(
        ...AVATARS.map(a => {
          const owned = c.avatarsOwned.includes(a.id);
          const b = el("button", {
            class: c.avatar === a.id ? "ghost on" : "ghost",
            text: owned ? `${a.id} ${c.avatar === a.id ? "✔" : "쓰기"}` : `${a.id} (${a.cost}점)`,
            attrs: { type: "button", "data-avatar": a.id },
          });
          b.addEventListener("click", () => {
            if (owned) {
              equipAvatar(username, a.id);
              say(`${a.name} 아바타를 쓰고 있어요.`, true);
            } else {
              const r = buyAvatar(username, a.id);
              say(MSG[r], r === "ok");
              if (r === "ok") {
                equipAvatar(username, a.id);
              }
            }
            draw();
          });
          return b;
        }),
      );
    };
    const close = el("button", { class: "go", text: "닫기", attrs: { type: "button" } });
    close.addEventListener("click", () => closeOverlay(root, resolve));
    card.append(
      el("div", { class: "ek-title", text: "🎨 꾸미기" }),
      sub,
      el("div", { class: "ek-h", text: "테마 색" }),
      themes,
      el("div", { class: "ek-h", text: "아바타" }),
      avatars,
      msg,
      el("div", { class: "ek-row" }, close),
    );
    translateTree(root);
    document.body.appendChild(root);
    draw();
  });
}
