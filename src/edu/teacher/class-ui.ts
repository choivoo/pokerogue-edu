/**
 * 우리 반 화면.
 * - 학생: 같은 반 친구들의 점수 표 + 정해진 칭찬 문구 보내기 (랭킹에 올라 있는 친구만)
 * - 교사(서버에서 교사로 지정된 계정): 학생별 표 + CSV 저장 + 부적절한 별명 지우기
 */

import { describeClass, type LearnerProfile } from "#app/edu/profile";
import { SUBJECTS } from "#app/edu/question";
import { fetchRanking, type RankRow } from "#app/edu/ranking";
import {
  classReport,
  clearNickname,
  isUuid,
  praiseError,
  sendPraise,
  teacherClasses,
} from "#app/edu/server/extras-api";
import { SAFE_PHRASES } from "#app/edu/social/social";
import { getUid } from "#app/edu/stats";
import { classCsv, summarizeClass } from "#app/edu/teacher/class-view";
import { baseCss, closeOverlay, el, isolateKeys } from "#app/edu/ui-kit";

export const CLASS_OVERLAY_ID = "edu-class-overlay";

const CSS = `${baseCss(CLASS_OVERLAY_ID, "#a8f878", "#40a060")}
#${CLASS_OVERLAY_ID} table{width:100%;border-collapse:collapse;font-size:calc(24 * var(--s) * var(--f))}
#${CLASS_OVERLAY_ID} th,#${CLASS_OVERLAY_ID} td{padding:calc(4 * var(--s)) calc(8 * var(--s));text-align:right;border-bottom:1px solid #4a5a88}
#${CLASS_OVERLAY_ID} th:nth-child(-n+2),#${CLASS_OVERLAY_ID} td:nth-child(-n+2){text-align:left}
#${CLASS_OVERLAY_ID} td button{min-height:calc(40 * var(--s));font-size:calc(22 * var(--s) * var(--f))}
`;

export interface ClassViewDeps {
  /** 공개 랭킹 기록(과목별) */
  load?: (subject: (typeof SUBJECTS)[number]) => Promise<RankRow[]>;
  /** 교사인지 확인하고, 교사면 서버가 주는 학급 기록을 돌려준다. 교사가 아니면 null */
  teacherRows?: () => Promise<RankRow[] | null>;
  praise?: typeof sendPraise;
  clear?: typeof clearNickname;
  myUid?: string;
}

async function defaultTeacherRows(profile: LearnerProfile): Promise<RankRow[] | null> {
  const t = await teacherClasses();
  const mine = t.data?.classes?.some(
    c =>
      c.school_code === profile.school?.code && c.grade === profile.grade && c.class_name === profile.className.trim(),
  );
  if (!t.ok || !mine) {
    return null;
  }
  const r = await classReport(profile);
  return r.ok ? (r.data?.rows ?? []) : null;
}

export async function showClassView(opts: { profile: LearnerProfile } & ClassViewDeps): Promise<void> {
  document.getElementById(CLASS_OVERLAY_ID)?.remove();
  const { profile } = opts;
  const load = opts.load ?? (s => fetchRanking("class", profile, s));
  const getTeacherRows = opts.teacherRows ?? (() => defaultTeacherRows(profile));
  const praise = opts.praise ?? sendPraise;
  const clear = opts.clear ?? clearNickname;
  const me = opts.myUid ?? getUid();

  const root = el("div", { attrs: { id: CLASS_OVERLAY_ID, role: "dialog", "aria-modal": "true" } });
  root.appendChild(el("style", { text: CSS }));
  const card = el("div", { class: "ek-card" });
  root.appendChild(card);
  isolateKeys(root);
  const title = el("div", { class: "ek-title", text: "👫 우리 반" });
  card.append(title, el("div", { class: "ek-sub", text: describeClass(profile) }));
  const body = el("div", {});
  const msg = el("div", { class: "ek-msg" });
  const say = (t: string, ok = true) => {
    msg.textContent = t;
    msg.className = `ek-msg${ok ? " ok" : ""}`;
  };
  card.append(body, msg);
  const close = el("button", { class: "go", text: "닫기", attrs: { type: "button" } });
  const csvBtn = el("button", { class: "ghost", text: "CSV로 저장", attrs: { type: "button" } });
  csvBtn.style.display = "none";
  close.addEventListener("click", () => closeOverlay(root, () => {}));
  card.append(el("div", { class: "ek-row grow" }, csvBtn, close));
  document.body.appendChild(root);

  body.textContent = "불러오는 중…";
  try {
    const teacherRows = await getTeacherRows().catch(() => null);
    const isTeacher = teacherRows !== null;
    const rows = teacherRows ?? (await Promise.all(SUBJECTS.map(s => load(s)))).flat();
    if (isTeacher) {
      title.textContent = "👩‍🏫 우리 반 현황 (교사)";
    }
    const sum = summarizeClass(rows);
    if (sum.students.length === 0) {
      body.textContent = "아직 랭킹에 참여한 학생이 없어요. (랭킹에 동의한 학생만 보여요)";
      return;
    }
    // 학생 한 줄에 대응하는 서버 아이디 (같은 번호·별명의 첫 기록)
    const uidOf = new Map<number, string>();
    for (const r of rows) {
      if (!uidOf.has(r.student_no)) {
        uidOf.set(r.student_no, r.uid);
      }
    }
    const heads = ["번호", "별명", "점수", "푼 문제", "정답률", "최고 층", ""];
    const table = el("table", {});
    table.append(el("tr", {}, ...heads.map(t => el("th", { text: t }))));
    for (const s of sum.students) {
      const uid = uidOf.get(s.studentNo) ?? "";
      const act = el("td", {});
      if (isTeacher && uid) {
        const b = el("button", { class: "ghost", text: "별명 지우기", attrs: { type: "button" } });
        b.addEventListener("click", async () => {
          const r = await clear(uid);
          if (r.ok) {
            say("별명을 지웠어요.");
            b.disabled = true;
          } else {
            say("지우지 못했어요.", false);
          }
        });
        act.append(b);
      } else if (!isTeacher && isUuid(uid) && uid !== me) {
        const select = el("select", {});
        SAFE_PHRASES.forEach((p, i) => select.append(el("option", { text: p, attrs: { value: String(i) } })));
        const b = el("button", { class: "ghost", text: "👏 보내기", attrs: { type: "button" } });
        b.addEventListener("click", async () => {
          const r = await praise(uid, Number(select.value));
          say(r.ok ? "응원을 보냈어요!" : praiseError(r.error), r.ok);
        });
        act.append(select, b);
      }
      table.append(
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
          act,
        ),
      );
    }
    body.replaceChildren(
      table,
      el("div", {
        class: "ek-note",
        text: `학생 ${sum.students.length}명 · 점수 합계 ${sum.totalPoints} · 푼 문제 합계 ${sum.totalSolved}`,
      }),
    );
    if (isTeacher) {
      csvBtn.style.display = "";
      csvBtn.addEventListener("click", () => {
        const url = URL.createObjectURL(new Blob([`﻿${classCsv(sum)}`], { type: "text/csv" }));
        const a = el("a", { attrs: { href: url, download: "class-records.csv" } });
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        say("CSV를 저장했어요. 학생 정보가 들어 있으니 안전하게 보관하세요.");
      });
    }
  } catch {
    body.textContent = "서버에 연결하지 못했어요. 잠시 뒤 다시 열어 주세요.";
  }
}
