/** 박물관 (#54): 모은 칭호 · 만난 지역 · 쓰러뜨린 보스 · 꾸미기 · 기록을 한곳에서 본다. */
import { TITLE_STEPS, titleFor } from "#app/edu/game/rules";
import { translateTree } from "#app/edu/i18n/lang";
import { byKind } from "#app/edu/learn/analysis";
import { loadAttempts } from "#app/edu/learn/history";
import { loadBest } from "#app/edu/minigame/gugu";
import { loadBestMoves } from "#app/edu/minigame/memory";
import { SUBJECTS } from "#app/edu/question";
import { loadStats } from "#app/edu/stats";
import { evaluateSecrets } from "#app/edu/tools/misc";
import { seasonState } from "#app/edu/tools/rewards";
import { baseCss, closeOverlay, el, isolateKeys } from "#app/edu/ui-kit";
import { AVATARS, THEMES } from "#app/edu/world/cosmetics";
import { loadCounters } from "#app/edu/world/counters";
import { ZONES, zonesReached } from "#app/edu/world/zones";

export interface MuseumEntry {
  section: "칭호" | "지역" | "보스" | "꾸미기" | "기록" | "비밀" | "시즌";
  name: string;
  have: boolean;
  note: string;
}

export function buildMuseum(username: string): MuseumEntry[] {
  const out: MuseumEntry[] = [];
  const attempts = loadAttempts(username);
  const stats = loadStats(username);
  const counters = loadCounters(username);
  // 칭호: 유형별로 한 번에 맞힌 횟수가 10 · 50 · 200 번이면 초보 · 달인 · 마스터
  for (const k of byKind(attempts)) {
    const perfects = Math.round(k.perfectRate * k.tries);
    TITLE_STEPS.forEach((step, i) => {
      out.push({
        section: "칭호",
        name: titleFor(k.kind, step) ?? `${k.kind} ${["초보", "달인", "마스터"][i]}`,
        have: perfects >= step,
        note: perfects >= step ? "얻었어요" : `${k.kind} 한 번에 ${step}번 (지금 ${perfects}번)`,
      });
    });
  }
  const bestFloor = Math.max(0, ...SUBJECTS.map(s => stats[s].bestWave));
  const reached = new Set(zonesReached(bestFloor));
  for (const z of ZONES) {
    out.push({
      section: "지역",
      name: `${z.emoji} ${z.name}`,
      have: reached.has(z.no),
      note: reached.has(z.no) ? z.tip : `${(z.no - 1) * 25 + 1}층에 닿으면 열려요`,
    });
    out.push({
      section: "보스",
      name: `${z.boss.emoji} ${z.boss.name}`,
      have: counters.bossesCleared.includes(z.no),
      note: counters.bossesCleared.includes(z.no) ? "물리쳤어요" : `${z.no * 25}층에서 만나요`,
    });
  }
  for (const t of THEMES) {
    out.push({
      section: "꾸미기",
      name: `테마 ${t.name}`,
      have: counters.themesOwned.includes(t.id),
      note: t.cost ? `${t.cost}점` : "기본",
    });
  }
  for (const a of AVATARS) {
    out.push({
      section: "꾸미기",
      name: `${a.id} ${a.name}`,
      have: counters.avatarsOwned.includes(a.id),
      note: a.cost ? `${a.cost}점` : "기본",
    });
  }
  const race = loadBest(username);
  const memory = loadBestMoves(username);
  out.push({
    section: "기록",
    name: "오늘의 도전 완료",
    have: counters.dailyDone > 0,
    note: `${counters.dailyDone}번`,
  });
  out.push({
    section: "기록",
    name: "도서관 연습",
    have: counters.practiceDone > 0,
    note: `${counters.practiceDone}번`,
  });
  out.push({
    section: "기록",
    name: "구구단 레이스 최고 기록",
    have: !!race,
    note: race ? `점수 ${race.score}` : "아직 기록이 없어요",
  });
  out.push({
    section: "기록",
    name: "짝 맞추기 최고 기록",
    have: !!memory,
    note: memory ? `${memory}번` : "아직 기록이 없어요",
  });
  out.push({
    section: "기록",
    name: "가장 높이 오른 층",
    have: bestFloor > 0,
    note: bestFloor > 0 ? `${bestFloor}층` : "아직 기록이 없어요",
  });
  // 비밀 업적: 얻기 전에는 이름과 조건을 숨긴다
  for (const { secret, have } of evaluateSecrets(attempts, counters)) {
    out.push({
      section: "비밀",
      name: have ? secret.name : "❓ ???",
      have,
      note: have ? "찾았어요!" : "비밀 업적이에요. 조건은 알려 주지 않아요.",
    });
  }
  // 시즌 배지: 한 달 시즌을 10단계까지 모두 받으면 얻는다
  for (const month of seasonState(username, attempts).badges) {
    out.push({ section: "시즌", name: `🏅 ${month} 시즌 완주`, have: true, note: "10단계를 모두 받았어요" });
  }
  return out;
}

export const MUSEUM_OVERLAY_ID = "edu-museum-overlay";
const CSS = `${baseCss(MUSEUM_OVERLAY_ID, "#f8d878", "#a08030")}
#${MUSEUM_OVERLAY_ID} .mu-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:calc(8 * var(--s))}
#${MUSEUM_OVERLAY_ID} .mu-item{background:#202840;border-radius:calc(8 * var(--s));padding:calc(8 * var(--s)) calc(12 * var(--s));font-size:calc(24 * var(--s) * var(--f))}
#${MUSEUM_OVERLAY_ID} .mu-item.lock{opacity:.5}
#${MUSEUM_OVERLAY_ID} .mu-item small{display:block;color:#9fb0e8;font-size:calc(20 * var(--s) * var(--f))}
`;

export function showMuseum(opts: { username: string }): Promise<void> {
  return new Promise(resolve => {
    document.getElementById(MUSEUM_OVERLAY_ID)?.remove();
    const entries = buildMuseum(opts.username);
    const root = el("div", { attrs: { id: MUSEUM_OVERLAY_ID, role: "dialog", "aria-modal": "true" } });
    root.appendChild(el("style", { text: CSS }));
    const card = el("div", { class: "ek-card" });
    root.appendChild(card);
    isolateKeys(root);
    const have = entries.filter(e => e.have).length;
    card.append(
      el("div", { class: "ek-title", text: "🏛️ 박물관" }),
      el("div", { class: "ek-sub", text: `모은 것 ${have} / ${entries.length}` }),
    );
    for (const section of ["칭호", "지역", "보스", "꾸미기", "기록", "비밀", "시즌"] as const) {
      const list = entries.filter(e => e.section === section);
      if (list.length === 0) {
        continue;
      }
      card.append(
        el("div", { class: "ek-h", text: `${section} (${list.filter(e => e.have).length}/${list.length})` }),
        el(
          "div",
          { class: "mu-grid" },
          ...list.map(e =>
            el(
              "div",
              { class: `mu-item${e.have ? "" : " lock"}` },
              `${e.have ? "✅" : "🔒"} ${e.name}`,
              el("small", { text: e.note }),
            ),
          ),
        ),
      );
    }
    const close = el("button", { class: "go", text: "닫기", attrs: { type: "button" } });
    close.addEventListener("click", () => closeOverlay(root, resolve));
    card.append(el("div", { class: "ek-row" }, close));
    translateTree(root);
    document.body.appendChild(root);
  });
}
