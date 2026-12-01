/**
 * 내 학습 리포트 화면: 이번 주 풀이 · 정확도와 속도 · 약한 유형 · 오늘 복습할 유형 · 난이도 제안,
 * 그리고 백업 내려받기 / 불러오기 / 이 기기의 내 학습 데이터 지우기.
 */

import { runTeacherQuiz } from "#app/edu/bank/play";
import { applyA11y, loadA11y, nextFontScale, saveA11y } from "#app/edu/care/a11y-store";
import { guardianReport, toCsv } from "#app/edu/care/care";
import { loadLimit, nextLimit, saveLimit } from "#app/edu/care/rest-timer";
import { buyRetry, isDoneToday, runDaily } from "#app/edu/extra/daily";
import { showLibrary } from "#app/edu/extra/library-ui";
import { attendanceStreak, streakDayBonus, titleFor } from "#app/edu/game/rules";
import { buySkipReview, isReviewSkipped } from "#app/edu/game/shop";
import { loadWallet, RETRY_COST } from "#app/edu/game/wallet";
import { getLang, type Lang, setLang, tr, translateTree } from "#app/edu/i18n/lang";
import { makeBackup, parseBackup } from "#app/edu/infra/backup";
import { assessRecent } from "#app/edu/infra/cheat";
import { eraseLocalData } from "#app/edu/infra/erase";
import { byKind, speedAndAccuracy, weakest } from "#app/edu/learn/analysis";
import { growthChart, kindChart } from "#app/edu/learn/charts";
import { loadAttempts } from "#app/edu/learn/history";
import { buildReviewQueue, dueNow } from "#app/edu/learn/review";
import { recommendGrade, weekProgress } from "#app/edu/learn/tuning";
import { loadBest, runRace } from "#app/edu/minigame/gugu";
import { showMemory } from "#app/edu/minigame/memory";
import { showSpeaking } from "#app/edu/minigame/speaking";
import { type LearnerProfile, loadProfile, setActiveProfile } from "#app/edu/profile";
import { bankForMe, deleteAccount, myPraise, noticesForMe } from "#app/edu/server/extras-api";
import { showContest } from "#app/edu/social/contest-ui";
import { SAFE_PHRASES } from "#app/edu/social/social";
import { loadStats, saveStats } from "#app/edu/stats";
import { showClassView } from "#app/edu/teacher/class-ui";
import { showTools } from "#app/edu/tools/tools-ui";
import { baseCss, closeOverlay, el, isolateKeys } from "#app/edu/ui-kit";
import { applyTheme } from "#app/edu/world/cosmetics";
import { loadCounters } from "#app/edu/world/counters";
import { showDressUp } from "#app/edu/world/dressup-ui";
import { showMuseum } from "#app/edu/world/museum";
import { showMusic } from "#app/edu/world/music";
import { takePhoto } from "#app/edu/world/photo";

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

  // 칭호: 유형마다 한 번에 맞힌 횟수로
  const titles = byKind(attempts)
    .map(k => titleFor(k.kind, Math.round(k.perfectRate * k.tries)))
    .filter((t): t is string => !!t);
  // 연속 학습일: 풀이 기록이 있는 날짜로 센다
  const day = (t: number) => {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const days = attendanceStreak(
    attempts.map(a => day(a.at)),
    day(now),
  );
  // 너무 빠른 정답이 이어지면 안내만 한다 (벌점·차단 없음). 문제 길이는 모르므로 보통 길이(40자)로 본다.
  const cheat = assessRecent(
    attempts.filter(a => a.ms > 0).map(a => ({ promptLength: 40, ms: a.ms, correct: a.perfect })),
  );
  const weekStart = now - 7 * 86_400_000;
  const weekRows = attempts.filter(a => a.at >= weekStart);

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
    el("div", { class: "rp-line", text: `내 아바타 ${loadCounters(username).avatar}` }),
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
    el(
      "div",
      { class: "rp-line" },
      "연속 학습 ",
      el("b", { text: `${days}일` }),
      days > 0 ? ` 🔥 (보너스 +${streakDayBonus(days)})` : "",
    ),
    el("div", {
      class: "rp-line",
      text: titles.length > 0 ? `칭호: ${titles.join(" · ")}` : "칭호: 한 유형을 10번 한 번에 맞히면 첫 칭호를 얻어요.",
    }),
    el("div", { class: "rp-line" }, "학습 포인트 ", el("b", { text: String(loadWallet(username).points) }), "점"),
    cheat.suspicious ? el("div", { class: "ek-note", text: `⚠ ${cheat.reason} 문제를 천천히 읽고 풀어 봐요.` }) : "",
    el("div", { class: "ek-h", text: "최근 2주 (연한 막대: 푼 문제 · 초록: 한 번에 맞힌 문제)" }),
    growthChart(attempts, now),
    el("div", { class: "ek-h", text: "유형별 한 번에 맞힌 비율 (낮은 순)" }),
    kindChart(byKind(attempts)),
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
    msg.textContent = tr(t);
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

  const csvBtn = el("button", { class: "ghost", text: "기록 CSV", attrs: { type: "button" } });
  csvBtn.addEventListener("click", () => {
    const csv = toCsv(
      ["날짜", "과목", "유형", "수준", "한 번에 정답", "오답 수", "힌트", "걸린 시간(초)"],
      attempts.map(a => [
        day(a.at),
        a.subject,
        a.kind,
        a.level,
        a.perfect ? "예" : "아니오",
        a.misses,
        a.hints,
        Math.round(a.ms / 1000),
      ]),
    );
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv" }));
    const a = el("a", { attrs: { href: url, download: "pokerogue-edu-records.csv" } });
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setMsg("풀이 기록을 CSV로 저장했어요.");
  });
  const guardianBtn = el("button", { class: "ghost", text: "보호자 요약 보기", attrs: { type: "button" } });
  const guardianBox = el("pre", { class: "ek-note" });
  guardianBox.style.whiteSpace = "pre-wrap";
  guardianBtn.addEventListener("click", () => {
    guardianBox.textContent = guardianReport({
      solved: weekRows.length,
      perfect: weekRows.filter(a => a.perfect).length,
      days: new Set(weekRows.map(a => day(a.at))).size,
      weakKinds: weak.map(w => w.kind),
    });
  });
  const profileNow = loadProfile(username);
  const dailyBtn = el("button", { class: "go", text: "", attrs: { type: "button" } });
  const dailyLabel = () => (isDoneToday(username, now) ? "오늘의 도전 완료 ✔" : "오늘의 도전 시작");
  dailyBtn.textContent = dailyLabel();
  dailyBtn.addEventListener("click", async () => {
    if (!profileNow) {
      setMsg("먼저 학습 설정을 저장해 주세요.", false);
      return;
    }
    if (isDoneToday(username, now)) {
      setMsg(`이미 했어요. 학습 포인트 ${RETRY_COST}점으로 다시 도전권을 살 수 있어요.`, false);
      return;
    }
    root.style.display = "none";
    const r = await runDaily({ username, profile: profileNow, now });
    root.style.display = "";
    dailyBtn.textContent = dailyLabel();
    if (r.status === "done") {
      setMsg(`오늘의 도전 끝! ${r.total}문제 중 ${r.correct}문제를 한 번에 맞혔어요.`);
    }
  });
  const retryBtn = el("button", { class: "ghost", text: `다시 도전권 (${RETRY_COST}점)`, attrs: { type: "button" } });
  retryBtn.addEventListener("click", () => {
    if (buyRetry(username, now)) {
      dailyBtn.textContent = dailyLabel();
      setMsg("다시 도전권을 샀어요. 오늘의 도전을 한 번 더 할 수 있어요!");
    } else {
      setMsg(isDoneToday(username, now) ? "학습 포인트가 모자라요." : "오늘의 도전을 먼저 해 주세요.", false);
    }
  });
  const classBtn = el("button", { class: "ghost", text: "우리 반 · 응원 보내기", attrs: { type: "button" } });
  classBtn.addEventListener("click", () => {
    if (!profileNow) {
      setMsg("먼저 학습 설정을 저장해 주세요.", false);
      return;
    }
    void showClassView({ profile: profileNow });
  });
  // 놀이터: 미니게임 · 말하기 · 반 대항전 · 상점
  const guguBtn = el("button", { class: "ghost", text: "구구단 레이스", attrs: { type: "button" } });
  guguBtn.addEventListener("click", async () => {
    root.style.display = "none";
    const r = await runRace({ username });
    root.style.display = "";
    setMsg(
      `구구단 레이스 끝! ${r.seconds}초, 틀린 횟수 ${r.misses}번 → 점수 ${r.score}${r.newRecord ? " (새 기록!)" : ` (최고 ${loadBest(username)?.score})`}`,
    );
  });
  const memoryBtn = el("button", { class: "ghost", text: "짝 맞추기", attrs: { type: "button" } });
  memoryBtn.addEventListener("click", async () => {
    root.style.display = "none";
    const r = await showMemory({ username });
    root.style.display = "";
    setMsg(`짝 맞추기: ${r.moves}번 뒤집었어요 (최고 ${r.best || "-"}번)`);
  });
  const speakBtn2 = el("button", { class: "ghost", text: "영어 말하기", attrs: { type: "button" } });
  speakBtn2.addEventListener("click", async () => {
    root.style.display = "none";
    const stars = await showSpeaking();
    root.style.display = "";
    setMsg(`영어 말하기에서 별 ${stars}개를 모았어요!`);
  });
  const contestBtn = el("button", { class: "ghost", text: "반 대항전", attrs: { type: "button" } });
  contestBtn.addEventListener("click", () => {
    if (!profileNow) {
      setMsg("먼저 학습 설정을 저장해 주세요.", false);
      return;
    }
    void showContest({ profile: profileNow });
  });
  const skipBtn = el("button", { class: "ghost", text: "", attrs: { type: "button" } });
  const skipLabel = () => (isReviewSkipped(username, now) ? "오늘은 복습 쉬는 날 ✔" : "복습 쉬는 날 (20점)");
  skipBtn.textContent = skipLabel();
  skipBtn.addEventListener("click", () => {
    const r = buySkipReview(username, now);
    skipBtn.textContent = skipLabel();
    setMsg(
      r === "ok"
        ? "오늘은 복습 문제를 내지 않아요. 푹 쉬어요!"
        : r === "already"
          ? "오늘은 이미 복습 쉬는 날이에요."
          : "학습 포인트가 모자라요.",
      r === "ok",
    );
  });
  // 선생님 문제: 우리 반 문제 은행에서 5문제
  const bankBtn = el("button", { class: "ghost", text: "선생님 문제", attrs: { type: "button" } });
  bankBtn.addEventListener("click", async () => {
    const r = await bankForMe();
    if (!r.ok) {
      setMsg(
        r.error === "no server"
          ? "서버가 연결되어 있지 않아요."
          : "문제를 불러오지 못했어요. 로그인 상태를 확인해 주세요.",
        false,
      );
      return;
    }
    const items = r.data?.items ?? [];
    if (items.length === 0) {
      setMsg("아직 선생님이 올린 문제가 없어요.", false);
      return;
    }
    root.style.display = "none";
    const out = await runTeacherQuiz({ username, items });
    root.style.display = "";
    if (out.status === "done") {
      setMsg(`선생님 문제 끝! ${out.total}문제 중 ${out.correct}문제를 한 번에 맞혔어요.`);
    }
  });
  // 학급 공지 (서버가 연결되어 있을 때만)
  const noticeBox = el("div", { class: "ek-note" });
  void noticesForMe().then(r => {
    const items = r.data?.items ?? [];
    if (r.ok && items.length > 0) {
      noticeBox.textContent = `📢 학급 공지: ${items
        .slice(0, 3)
        .map(n => n.body)
        .join(" · ")}`;
    }
  });
  // 둘러보기: 박물관 · 음악 감상실 · 꾸미기 · 화면 저장 · 언어
  const extraBtn = (label: string, run: () => Promise<unknown> | unknown) => {
    const b = el("button", { class: "ghost", text: label, attrs: { type: "button" } });
    b.addEventListener("click", async () => {
      root.style.display = "none";
      try {
        await run();
      } finally {
        root.style.display = "";
      }
    });
    return b;
  };
  const photoBtn = el("button", { class: "ghost", text: "📷 화면 저장", attrs: { type: "button" } });
  photoBtn.addEventListener("click", async () => {
    root.style.display = "none"; // (안내 창은 화면 캔버스에 찍히지 않지만, 저장하는 동안 깔끔하게 숨긴다)
    const ok = await takePhoto();
    root.style.display = "";
    setMsg(
      ok ? "게임 화면을 그림 파일로 저장했어요." : "저장할 게임 화면이 없어요. 게임 중에 메뉴에서 열어 주세요.",
      ok,
    );
  });
  const langBtn = el("button", {
    class: "ghost",
    text: getLang() === "en" ? "언어: English" : "언어: 한국어",
    attrs: { type: "button" },
  });
  langBtn.addEventListener("click", () => {
    const next: Lang = getLang() === "en" ? "ko" : "en";
    setLang(next);
    showReport({ username, now }); // 새로 그려서 바로 적용
  });
  const worldRow = el(
    "div",
    { class: "ek-row grow" },
    extraBtn("🧰 학습 도구", () => showTools({ username })),
    extraBtn("📚 도서관", () => showLibrary({ username })),
    extraBtn("🏛️ 박물관", () => showMuseum({ username })),
    extraBtn("🎵 음악 감상실", () => showMusic({ username })),
    extraBtn("🎨 꾸미기", () => showDressUp({ username })),
    photoBtn,
    langBtn,
  );
  worldRow.style.marginTop = "calc(8 * var(--s))";
  let limit = loadLimit();
  const limitBtn = el("button", { class: "ghost", text: "", attrs: { type: "button" } });
  const limitLabel = () => (limit === 0 ? "쉬는 알림 꺼짐" : `쉬는 알림 ${limit}분`);
  limitBtn.textContent = limitLabel();
  limitBtn.addEventListener("click", () => {
    limit = nextLimit(limit);
    saveLimit(limit);
    limitBtn.textContent = limitLabel();
  });

  // 받은 응원 (서버가 연결되어 있을 때만)
  const praiseBox = el("div", { class: "ek-note" });
  void myPraise().then(r => {
    const items = r.data?.items ?? [];
    if (r.ok && items.length > 0) {
      praiseBox.textContent = `받은 응원: ${items
        .slice(0, 5)
        .map(i => `${i.nickname || `${i.student_no ?? "?"}번`}: ${SAFE_PHRASES[i.phrase] ?? ""}`)
        .join(" · ")}`;
    }
  });

  // 서버 계정 삭제: 비밀번호를 다시 입력해야 한다
  const delPw = el("input", { attrs: { type: "password", placeholder: "비밀번호", autocomplete: "current-password" } });
  delPw.style.display = "none";
  let delArmed = false;
  const delBtn = el("button", { class: "ghost", text: "서버 계정 삭제", attrs: { type: "button" } });
  delBtn.addEventListener("click", async () => {
    if (!delArmed) {
      delArmed = true;
      delPw.style.display = "";
      delBtn.textContent = "비밀번호 입력 후 한 번 더 누르면 계정이 영구 삭제돼요";
      return;
    }
    const r = await deleteAccount(delPw.value);
    if (r.ok) {
      eraseLocalData(localStorage, username);
      setMsg("서버 계정과 랭킹 기록을 모두 지웠어요. 이 기기의 기록도 지웠어요.");
    } else {
      setMsg(
        r.error === "password doesn't match"
          ? "비밀번호가 맞지 않아요."
          : r.error === "no server"
            ? "서버가 연결되어 있지 않아요."
            : "삭제하지 못했어요. 로그인 상태를 확인해 주세요.",
        false,
      );
    }
  });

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
  const readBtn = el("button", {
    class: a11y.autoRead ? "ghost on" : "ghost",
    text: "문제 자동 읽기",
    attrs: { type: "button" },
  });
  readBtn.addEventListener("click", () => {
    a11y = saveA11y({ ...a11y, autoRead: !a11y.autoRead });
    readBtn.classList.toggle("on", a11y.autoRead);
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
  const delRow = el("div", { class: "ek-row grow" }, delPw, delBtn);
  delRow.style.marginTop = "calc(8 * var(--s))";
  const a11yRow = el("div", { class: "ek-row grow" }, fontBtn, contrastBtn, readBtn, limitBtn);
  const shareRow = el("div", { class: "ek-row grow" }, csvBtn, guardianBtn);
  const playRow = el("div", { class: "ek-row grow" }, dailyBtn, retryBtn, classBtn);
  const funRow = el("div", { class: "ek-row grow" }, bankBtn, guguBtn, memoryBtn, speakBtn2, contestBtn, skipBtn);
  funRow.style.marginTop = "calc(8 * var(--s))";
  playRow.style.marginTop = "calc(8 * var(--s))";
  shareRow.style.marginTop = "calc(8 * var(--s))";
  a11yRow.style.marginTop = "calc(8 * var(--s))";
  row.style.marginTop = "calc(12 * var(--s))";
  card.append(
    noticeBox,
    praiseBox,
    playRow,
    funRow,
    worldRow,
    a11yRow,
    shareRow,
    guardianBox,
    row,
    delRow,
    file,
    msg,
    el("div", { class: "ek-row" }, close),
  );
  applyTheme(loadCounters(username).theme);
  translateTree(root);
  document.body.appendChild(root);
}
