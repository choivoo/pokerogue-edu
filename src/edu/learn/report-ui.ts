/**
 * 내 학습 리포트 화면: 이번 주 풀이 · 정확도와 속도 · 약한 유형 · 오늘 복습할 유형 · 난이도 제안,
 * 그리고 백업 내려받기 / 불러오기 / 이 기기의 내 학습 데이터 지우기.
 */
import { applyA11y, loadA11y, nextFontScale, saveA11y } from "#app/edu/care/a11y-store";
import { makeBackup, parseBackup } from "#app/edu/infra/backup";
import { eraseLocalData } from "#app/edu/infra/erase";
import { speedAndAccuracy, weakest } from "#app/edu/learn/analysis";
import { loadAttempts } from "#app/edu/learn/history";
import { buildReviewQueue, dueNow } from "#app/edu/learn/review";
import { recommendGrade, weekProgress } from "#app/edu/learn/tuning";
import { type LearnerProfile, loadProfile, setActiveProfile } from "#app/edu/profile";
import { loadStats, saveStats } from "#app/edu/stats";
import { baseCss, closeOverlay, el, isolateKeys } from "#app/edu/ui-kit";

export const REPORT_OVERLAY_ID = "edu-report-overlay";
export const WEEKLY_GOAL = 20;

const CSS = `${baseCss(REPORT_OVERLAY_ID, "#78d8f8", "#3878a0")}
#${REPORT_OVERLAY_ID} .rp-line{font-size:calc(28 * var(--s) * var(--f));margin:calc(4 * var(--s)) 0}
#${REPORT_OVERLAY_ID} .rp-line b{color:#f8d030}
#${REPORT_OVERLAY_ID} ul{margin:calc(4 * var(--s)) 0;padding-left:calc(26 * var(--s));font-size:calc(26 * var(--s) * var(--f))}
`;

const ADVICE = {
  up: "잘하고 있어요! 학년이나 난이도를 올려 봐도 좋아요.",
  down: "조금 어려운가 봐요. 난이도를 낮춰서 차근차근 해 봐요.",
  keep: "지금 난이도가 알맞아요.",
};

export function showReport(opts: { username: string; now?: number }): void {
  document.getElementById(REPORT_OVERLAY_ID)?.remove();
  const { username } = opts;
  const attempts = loadAttempts(username);
  const now = opts.now ?? Date.now();
  const week = weekProgress(attempts, { perWeek: WEEKLY_GOAL }, now);
  const sa = speedAndAccuracy(attempts);
  const weak = weakest(attempts);
  const due = dueNow(buildReviewQueue(attempts), now);

  const root = el("div", { attrs: { id: REPORT_OVERLAY_ID, role: "dialog", "aria-modal": "true" } });
  root.appendChild(el("style", { text: CSS }));
  const card = el("div", { class: "ek-card" });
  root.appendChild(card);
  isolateKeys(root);

  const list = (items: string[], empty: string): HTMLElement =>
    items.length > 0
      ? el("ul", {}, ...items.map(t => el("li", { text: t })))
      : el("div", { class: "ek-note", text: empty });

  card.append(
    el("div", { class: "ek-title", text: "📚 내 학습 리포트" }),
    el("div", { class: "ek-sub", text: "이 기기에 저장된 풀이 기록으로 만들어요." }),
    el(
      "div",
      { class: "rp-line" },
      "이번 주 푼 문제 ",
      el("b", { text: `${week.done} / ${WEEKLY_GOAL}` }),
      week.reached ? " 🎉 목표 달성!" : "",
    ),
    el(
      "div",
      { class: "rp-line" },
      "한 번에 맞힌 비율 ",
      el("b", { text: `${Math.round(sa.accuracy * 100)}%` }),
      sa.avgMs ? `  평균 ${(sa.avgMs / 1000).toFixed(1)}초` : "",
    ),
    el("div", { class: "rp-line", text: ADVICE[recommendGrade(attempts)] }),
    el("div", { class: "ek-h", text: "더 연습하면 좋은 유형" }),
    list(
      weak.map(w => `${w.kind} — 한 번에 맞힌 비율 ${Math.round(w.perfectRate * 100)}% (${w.tries}번 풀었어요)`),
      "아직 약한 유형이 없어요.",
    ),
    el("div", { class: "ek-h", text: "오늘 복습할 유형" }),
    list(
      due.map(d => d.kind),
      "오늘 복습할 것이 없어요.",
    ),
  );

  const msg = el("div", { class: "ek-msg" });
  const setMsg = (t: string, ok = true) => {
    msg.textContent = t;
    msg.className = `ek-msg${ok ? " ok" : ""}`;
  };

  const exportBtn = el("button", { class: "ghost", text: "백업 받기", attrs: { type: "button" } });
  exportBtn.addEventListener("click", () => {
    const text = makeBackup(loadProfile(username), loadStats(username), now);
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const a = el("a", { attrs: { href: url, download: "pokerogue-edu-backup.json" } });
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setMsg("백업 파일을 저장했어요. 이름·학교가 들어 있으니 안전하게 보관하세요.");
  });

  const file = el("input", { attrs: { type: "file", accept: "application/json,.json" } });
  file.style.display = "none";
  file.addEventListener("change", async () => {
    const f = file.files?.[0];
    if (!f) {
      return;
    }
    const r = parseBackup(await f.text());
    if (!r.ok) {
      setMsg(r.error, false);
      return;
    }
    saveStats(username, r.stats);
    if (r.profile) {
      setActiveProfile(username, r.profile as LearnerProfile);
    }
    setMsg("백업을 불러왔어요.");
  });
  const importBtn = el("button", { class: "ghost", text: "백업 불러오기", attrs: { type: "button" } });
  importBtn.addEventListener("click", () => file.click());

  let armed = false;
  const eraseBtn = el("button", { class: "ghost", text: "내 학습 데이터 지우기", attrs: { type: "button" } });
  eraseBtn.addEventListener("click", () => {
    if (!armed) {
      armed = true;
      eraseBtn.textContent = "정말 지울까요? 한 번 더 누르세요";
      return;
    }
    const n = eraseLocalData(localStorage, username);
    armed = false;
    eraseBtn.textContent = "내 학습 데이터 지우기";
    setMsg(`이 기기의 학습 데이터 ${n}개를 지웠어요. (서버에 올라간 기록은 선생님께 문의하세요)`);
  });

  let a11y = loadA11y();
  applyA11y(a11y);
  const fontBtn = el("button", { class: "ghost", text: `글자 크기 ×${a11y.fontScale}`, attrs: { type: "button" } });
  fontBtn.addEventListener("click", () => {
    a11y = saveA11y({ ...a11y, fontScale: nextFontScale(a11y.fontScale) });
    fontBtn.textContent = `글자 크기 ×${a11y.fontScale}`;
  });
  const contrastBtn = el("button", {
    class: a11y.highContrast ? "ghost on" : "ghost",
    text: "고대비",
    attrs: { type: "button" },
  });
  contrastBtn.addEventListener("click", () => {
    a11y = saveA11y({ ...a11y, highContrast: !a11y.highContrast });
    contrastBtn.classList.toggle("on", a11y.highContrast);
  });
  const close = el("button", { class: "go", text: "닫기", attrs: { type: "button" } });
  const onKey = (e: KeyboardEvent) => {
    if (!root.isConnected) {
      window.removeEventListener("keydown", onKey, true);
      return;
    }
    e.stopImmediatePropagation();
    e.preventDefault();
    if (!e.repeat && (e.key === "Escape" || e.key === "Enter" || e.key.toLowerCase() === "x")) {
      finish();
    }
  };
  function finish() {
    window.removeEventListener("keydown", onKey, true);
    closeOverlay(root, () => {});
  }
  window.addEventListener("keydown", onKey, true);
  close.addEventListener("click", finish);

  const row = el("div", { class: "ek-row grow" }, exportBtn, importBtn, eraseBtn);
  const a11yRow = el("div", { class: "ek-row grow" }, fontBtn, contrastBtn);
  a11yRow.style.marginTop = "calc(8 * var(--s))";
  row.style.marginTop = "calc(12 * var(--s))";
  card.append(a11yRow, row, file, msg, el("div", { class: "ek-row" }, close));
  document.body.appendChild(root);
}
