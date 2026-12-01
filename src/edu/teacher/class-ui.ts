/** 교사용 반 현황 화면: 우리 반 학생별 점수·푼 문제·정답률을 표로 보고 CSV 로 저장한다. */

import { describeClass, type LearnerProfile } from "#app/edu/profile";
import { SUBJECTS } from "#app/edu/question";
import { fetchRanking, type RankRow } from "#app/edu/ranking";
import { classCsv, summarizeClass } from "#app/edu/teacher/class-view";
import { baseCss, closeOverlay, el, isolateKeys } from "#app/edu/ui-kit";

export const CLASS_OVERLAY_ID = "edu-class-overlay";

const CSS = `${baseCss(CLASS_OVERLAY_ID, "#a8f878", "#40a060")}
#${CLASS_OVERLAY_ID} table{width:100%;border-collapse:collapse;font-size:calc(24 * var(--s) * var(--f))}
#${CLASS_OVERLAY_ID} th,#${CLASS_OVERLAY_ID} td{padding:calc(4 * var(--s)) calc(8 * var(--s));text-align:right;border-bottom:1px solid #4a5a88}
#${CLASS_OVERLAY_ID} th:nth-child(-n+2),#${CLASS_OVERLAY_ID} td:nth-child(-n+2){text-align:left}
`;

export async function showClassView(opts: {
  profile: LearnerProfile;
  load?: (subject: (typeof SUBJECTS)[number]) => Promise<RankRow[]>;
}): Promise<void> {
  document.getElementById(CLASS_OVERLAY_ID)?.remove();
  const { profile } = opts;
  const load = opts.load ?? (s => fetchRanking("class", profile, s));
  const root = el("div", { attrs: { id: CLASS_OVERLAY_ID, role: "dialog", "aria-modal": "true" } });
  root.appendChild(el("style", { text: CSS }));
  const card = el("div", { class: "ek-card" });
  root.appendChild(card);
  isolateKeys(root);
  card.append(
    el("div", { class: "ek-title", text: "👩‍🏫 우리 반 현황" }),
    el("div", { class: "ek-sub", text: describeClass(profile) }),
  );
  const body = el("div", {});
  const msg = el("div", { class: "ek-msg" });
  card.append(body, msg);
  const close = el("button", { class: "go", text: "닫기", attrs: { type: "button" } });
  const csvBtn = el("button", { class: "ghost", text: "CSV로 저장", attrs: { type: "button" } });
  csvBtn.disabled = true;
  const finish = () => closeOverlay(root, () => {});
  close.addEventListener("click", finish);
  card.append(el("div", { class: "ek-row grow" }, csvBtn, close));
  document.body.appendChild(root);

  body.textContent = "불러오는 중…";
  try {
    const rows = (await Promise.all(SUBJECTS.map(s => load(s)))).flat();
    const sum = summarizeClass(rows);
    if (sum.students.length === 0) {
      body.textContent = "아직 랭킹에 참여한 학생이 없어요. (랭킹에 동의한 학생만 보여요)";
      return;
    }
    const table = el("table", {});
    table.append(
      el("tr", {}, ...["번호", "별명", "점수", "푼 문제", "정답률", "최고 층"].map(t => el("th", { text: t }))),
      ...sum.students.map(s =>
        el(
          "tr",
          {},
          ...[
            s.studentNo,
            s.nickname || "-",
            s.points,
            s.solved,
            `${Math.round(s.perfectRate * 100)}%`,
            s.bestWave,
          ].map(v => el("td", { text: String(v) })),
        ),
      ),
    );
    body.replaceChildren(
      table,
      el("div", {
        class: "ek-note",
        text: `학생 ${sum.students.length}명 · 점수 합계 ${sum.totalPoints} · 푼 문제 합계 ${sum.totalSolved}`,
      }),
    );
    csvBtn.disabled = false;
    csvBtn.addEventListener("click", () => {
      const url = URL.createObjectURL(new Blob([`﻿${classCsv(sum)}`], { type: "text/csv" }));
      const a = el("a", { attrs: { href: url, download: "class-records.csv" } });
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      msg.className = "ek-msg ok";
      msg.textContent = "CSV를 저장했어요. 학생 정보가 들어 있으니 안전하게 보관하세요.";
    });
  } catch {
    body.textContent = "서버에 연결하지 못했어요. 잠시 뒤 다시 열어 주세요.";
  }
}
