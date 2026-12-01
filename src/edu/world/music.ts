/**
 * BGM 감상실 (#194): 원본 게임에 들어 있는 음악 중 학습 지역의 음악과 몇 곡을 골라 들어 본다.
 * 지역 음악은 그 지역에 닿아야 열린다. 새 음악 파일은 만들지 않았고, 이미 있는 음악의 이름만 붙였다.
 */

import { SUBJECTS } from "#app/edu/question";
import { loadStats } from "#app/edu/stats";
import { baseCss, closeOverlay, el, isolateKeys } from "#app/edu/ui-kit";
import { ZONES, zonesReached } from "#app/edu/world/zones";
import { audioManager } from "#app/global-audio-manager";

export interface Track {
  /** assets/audio/bgm 의 파일 이름(확장자 없이) */
  key: string;
  name: string;
  /** 이 지역에 닿아야 열린다 (없으면 처음부터 열림) */
  zone?: number;
}

export const FREE_TRACKS: readonly Track[] = [
  { key: "title", name: "타이틀" },
  { key: "menu", name: "메뉴" },
  { key: "town", name: "마을" },
  { key: "grass", name: "풀밭" },
  { key: "beach", name: "해변" },
  { key: "cave", name: "동굴" },
];

export const TRACKS: readonly Track[] = [
  ...FREE_TRACKS,
  ...ZONES.map(z => ({ key: z.bgm, name: `${z.emoji} ${z.name}`, zone: z.no })),
];

export function unlockedTracks(bestFloor: number): Track[] {
  const reached = new Set(zonesReached(bestFloor));
  return TRACKS.filter(t => t.zone === undefined || reached.has(t.zone));
}

export const MUSIC_OVERLAY_ID = "edu-music-overlay";
const CSS = `${baseCss(MUSIC_OVERLAY_ID, "#d8a8f8", "#7048a0")}
#${MUSIC_OVERLAY_ID} .ms-row{display:flex;justify-content:space-between;align-items:center;background:#202840;border-radius:calc(8 * var(--s));padding:calc(8 * var(--s)) calc(12 * var(--s));margin:calc(4 * var(--s)) 0;font-size:calc(26 * var(--s) * var(--f))}
#${MUSIC_OVERLAY_ID} .ms-row.lock{opacity:.5}
`;

export interface Player {
  play(key: string): void;
  stop(): void;
}

const defaultPlayer = (): Player => ({
  play: key => void audioManager?.playBgm(key, true),
  stop: () => audioManager?.fadeOutBgm(300, true),
});

export function showMusic(opts: { username: string; player?: Player }): Promise<void> {
  return new Promise(resolve => {
    document.getElementById(MUSIC_OVERLAY_ID)?.remove();
    const player = opts.player ?? defaultPlayer();
    const stats = loadStats(opts.username);
    const bestFloor = Math.max(0, ...SUBJECTS.map(s => stats[s].bestWave));
    const open = new Set(unlockedTracks(bestFloor).map(t => t.key));
    const root = el("div", { attrs: { id: MUSIC_OVERLAY_ID, role: "dialog", "aria-modal": "true" } });
    root.appendChild(el("style", { text: CSS }));
    const card = el("div", { class: "ek-card" });
    root.appendChild(card);
    isolateKeys(root);
    card.append(
      el("div", { class: "ek-title", text: "🎵 음악 감상실" }),
      el("div", {
        class: "ek-sub",
        text: `열린 곡 ${open.size} / ${TRACKS.length} · 지역에 닿으면 그 지역의 음악이 열려요`,
      }),
    );
    for (const t of TRACKS) {
      const unlocked = open.has(t.key);
      const row = el(
        "div",
        { class: `ms-row${unlocked ? "" : " lock"}` },
        el("span", { text: `${unlocked ? "🎶" : "🔒"} ${t.name}` }),
      );
      if (unlocked) {
        const b = el("button", { class: "ghost", text: "▶ 듣기", attrs: { type: "button", "data-key": t.key } });
        b.addEventListener("click", () => player.play(t.key));
        row.append(b);
      } else if (t.zone) {
        row.append(el("small", { text: `${(t.zone - 1) * 25 + 1}층` }));
      }
      card.append(row);
    }
    const stop = el("button", { class: "ghost", text: "■ 멈추기", attrs: { type: "button" } });
    stop.addEventListener("click", () => player.stop());
    const close = el("button", { class: "go", text: "닫기", attrs: { type: "button" } });
    close.addEventListener("click", () => {
      player.stop();
      closeOverlay(root, resolve);
    });
    card.append(el("div", { class: "ek-row grow" }, stop, close));
    document.body.appendChild(root);
  });
}
