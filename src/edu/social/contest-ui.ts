/** 주간 반 대항전 화면 (#23): 우리 학교의 이번 주 반별 점수를 1인당 평균 순서로 보여 준다. */
import type { LearnerProfile } from "#app/edu/profile";
import { classLabel } from "#app/edu/profile";
import { type MvpRow, monthMvp, type WeeklyRow, weeklyTotals } from "#app/edu/server/extras-api";
import { goalProgress } from "#app/edu/social/social";
import { baseCss, closeOverlay, el, isolateKeys } from "#app/edu/ui-kit";

export const CONTEST_OVERLAY_ID = "edu-contest-overlay";
/** 학교 전체 공동 목표: 이번 주 학생 1명당 평균 200점 */
export const WEEKLY_GOAL_PER_STUDENT = 200;

const CSS = `${baseCss(CONTEST_OVERLAY_ID, "#f8a8c8", "#a05080")}
#${CONTEST_OVERLAY_ID} .ct-row{display:grid;grid-template-columns:calc(60 * var(--s)) 1fr calc(150 * var(--s)) calc(130 * var(--s));gap:calc(8 * var(--s));align-items:center;background:#202840;border-radius:calc(8 * var(--s));padding:calc(8 * var(--s)) calc(12 * var(--s));margin:calc(4 * var(--s)) 0;font-size:calc(26 * var(--s) * var(--f))}
#${CONTEST_OVERLAY_ID} .ct-row.me{background:#305830;outline:calc(3 * var(--s)) solid #58d068}
#${CONTEST_OVERLAY_ID} .ct-row.head{background:none;color:#9fb0e8;font-size:calc(22 * var(--s) * var(--f))}
#${CONTEST_OVERLAY_ID} .ct-bar{height:calc(16 * var(--s));background:#303858;border-radius:calc(8 * var(--s));overflow:hidden;margin-top:calc(8 * var(--s))}
#${CONTEST_OVERLAY_ID} .ct-bar i{display:block;height:100%;background:#f8d030}
`;

export async function showContest(opts: {
  profile: LearnerProfile;
  load?: (schoolCode: string) => Promise<{ ok: boolean; error?: string; data?: { week: string; rows: WeeklyRow[] } }>;
  loadMvp?: (schoolCode: string) => Promise<{ ok: boolean; data?: { month: string; rows: MvpRow[] } }>;
}): Promise<void> {
  document.getElementById(CONTEST_OVERLAY_ID)?.remove();
  const { profile } = opts;
  const load = opts.load ?? weeklyTotals;
  const loadMvp = opts.loadMvp ?? monthMvp;
  const root = el("div", { attrs: { id: CONTEST_OVERLAY_ID, role: "dialog", "aria-modal": "true" } });
  root.appendChild(el("style", { text: CSS }));
  const card = el("div", { class: "ek-card" });
  root.appendChild(card);
  isolateKeys(root);
  const body = el("div", {});
  const close = el("button", { class: "go", text: "닫기", attrs: { type: "button" } });
  close.addEventListener("click", () => closeOverlay(root, () => {}));
  card.append(
    el("div", { class: "ek-title", text: "🏅 이번 주 반 대항전" }),
    el("div", { class: "ek-sub", text: `${profile.school?.name ?? "학교 미설정"} · 1인당 평균 점수 순서` }),
    body,
    el("div", { class: "ek-row" }, close),
  );
  document.body.appendChild(root);
  if (!profile.school) {
    body.textContent = "먼저 학습 설정에서 학교를 골라 주세요.";
    return;
  }
  body.textContent = "불러오는 중…";
  const r = await load(profile.school.code).catch(() => ({ ok: false, error: "connection failed" }) as const);
  const data = "data" in r ? r.data : undefined;
  if (!r.ok || !data) {
    body.textContent =
      r.error === "no server" ? "서버가 연결되어 있지 않아요." : "불러오지 못했어요. 잠시 뒤 다시 열어 주세요.";
    return;
  }
  if (data.rows.length === 0) {
    body.textContent = "이번 주에는 아직 점수가 없어요. 문제를 풀면 우리 반 점수가 올라가요!";
    return;
  }
  const head = el(
    "div",
    { class: "ct-row head" },
    ...["순위", "반", "1인당 평균", "합계 · 인원"].map(t => el("div", { text: t })),
  );
  const rows = data.rows.map((c, i) => {
    const mine = c.grade === profile.grade && c.class_name === profile.className.trim();
    return el(
      "div",
      { class: `ct-row${mine ? " me" : ""}` },
      el("div", { text: String(i + 1) }),
      el("div", { text: `${c.grade}학년 ${classLabel(c.class_name)}` }),
      el("div", { text: c.average.toLocaleString() }),
      el("div", { text: `${c.points.toLocaleString()} · ${c.students}명` }),
    );
  });
  const totalPoints = data.rows.reduce((n, c) => n + c.points, 0);
  const totalStudents = data.rows.reduce((n, c) => n + c.students, 0);
  const pct = goalProgress(totalPoints, totalStudents * WEEKLY_GOAL_PER_STUDENT);
  const bar = el("div", { class: "ct-bar" }, el("i", {}));
  (bar.firstElementChild as HTMLElement).style.width = `${pct}%`;
  body.replaceChildren(
    head,
    ...rows,
    el("div", { class: "ek-note", text: `우리 학교 공동 목표(학생 1명당 ${WEEKLY_GOAL_PER_STUDENT}점): ${pct}%` }),
    bar,
    el("div", { class: "ek-note", text: `주차 ${data.week}` }),
  );
  // 이번 달 MVP (반별 1등)
  const mvp = await loadMvp(profile.school.code).catch(() => ({ ok: false }) as const);
  const mvpData = "data" in mvp ? mvp.data : undefined;
  if (mvp.ok && mvpData && mvpData.rows.length > 0) {
    body.append(
      el("div", { class: "ek-h", text: `🌟 이번 달 MVP (${mvpData.month})` }),
      ...mvpData.rows.map(r =>
        el(
          "div",
          { class: `ct-row${r.grade === profile.grade && r.class_name === profile.className.trim() ? " me" : ""}` },
          el("div", { text: "🌟" }),
          el("div", { text: `${r.grade}학년 ${classLabel(r.class_name)}` }),
          el("div", { text: `${r.student_no ?? "?"}번 ${r.nickname || ""}`.trim() }),
          el("div", { text: `${r.points.toLocaleString()}점` }),
        ),
      ),
    );
  }
}
