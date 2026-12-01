/** 학습 도구 허브: 오답 노트 · 맞춤 플랜 · 단원 평가 · 총정리 · 분석 · 기록 카드 · 저금통 · 위시리스트 · 시즌 패스 · 기념일 · 진급 · 설정 */

import { loadA11y, saveA11y } from "#app/edu/care/a11y-store";
import { COLORBLIND_NAMES, nextColorBlind, nextTouchScale } from "#app/edu/care/care";
import { showHelp, showTutorial } from "#app/edu/care/help";
import { DIFFICULTY_RULES } from "#app/edu/difficulty";
import { attendanceStreak, titleFor } from "#app/edu/game/rules";
import { loadWallet } from "#app/edu/game/wallet";
import { translateTree } from "#app/edu/i18n/lang";
import { byKind } from "#app/edu/learn/analysis";
import { heatmapChart, hourChart } from "#app/edu/learn/charts";
import { loadAttempts } from "#app/edu/learn/history";
import { getActiveProfile, setActiveProfile } from "#app/edu/profile";
import { SUBJECTS } from "#app/edu/question";
import { fetchRanking, type RankRow } from "#app/edu/ranking";
import { getUid, loadStats } from "#app/edu/stats";
import {
  bestHour,
  compareText,
  compareToClass,
  heatmapData,
  hourLabel,
  hourStats,
  termReport,
} from "#app/edu/tools/analytics";
import { saveCard } from "#app/edu/tools/card";
import { WEEKLY_GOAL_DEFAULT } from "#app/edu/tools/constants";
import { isAdaptive, isSharedPc, promoteProfile, setAdaptive, setSharedPc } from "#app/edu/tools/misc";
import { buildPlan } from "#app/edu/tools/plan";
import {
  ANNIV_GIFT,
  celebrate,
  claimSeason,
  clearAnniversary,
  deposit,
  getAnniversary,
  loadPiggy,
  PIGGY_MAX_WEEKS,
  piggyInterest,
  SEASON_MAX,
  seasonReward,
  seasonState,
  setAnniversary,
  setWish,
  wishCandidates,
  wishProgress,
  withdraw,
} from "#app/edu/tools/rewards";
import { dayKey } from "#app/edu/tools/store";
import { gradeOf, loadExams, runUnitExam } from "#app/edu/tools/unit-exam";
import { entryToQuestion, loadWrong, removeWrong } from "#app/edu/tools/wrongbook";
import { baseCss, closeOverlay, el, isolateKeys } from "#app/edu/ui-kit";
import { loadCounters } from "#app/edu/world/counters";
import { type MathGateOptions, type MathGateResult, showMathGate } from "#app/math/math-gate-ui";

export const TOOLS_OVERLAY_ID = "edu-tools-overlay";
const CSS = `${baseCss(TOOLS_OVERLAY_ID, "#f8c878", "#a07030")}
#${TOOLS_OVERLAY_ID} .tl-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:calc(8 * var(--s))}
#${TOOLS_OVERLAY_ID} .tl-item{background:#202840;border-radius:calc(8 * var(--s));padding:calc(8 * var(--s)) calc(12 * var(--s));margin:calc(4 * var(--s)) 0;font-size:calc(24 * var(--s) * var(--f))}
#${TOOLS_OVERLAY_ID} .tl-item small{display:block;color:#9fb0e8}
#${TOOLS_OVERLAY_ID} .tl-bar{height:calc(16 * var(--s));background:#303858;border-radius:calc(8 * var(--s));overflow:hidden;margin:calc(6 * var(--s)) 0}
#${TOOLS_OVERLAY_ID} .tl-bar i{display:block;height:100%;background:#f8d030}
#${TOOLS_OVERLAY_ID} svg{width:100%;height:auto}
#${TOOLS_OVERLAY_ID} select,#${TOOLS_OVERLAY_ID} input{font-size:calc(26 * var(--s) * var(--f))}
`;

export interface ToolsDeps {
  now?: number;
  show?: (o: MathGateOptions) => Promise<MathGateResult>;
  loadClass?: (subject: (typeof SUBJECTS)[number]) => Promise<RankRow[]>;
  save?: typeof saveCard;
}

type Panel = (box: HTMLElement, say: (t: string, ok?: boolean) => void, rerender: () => void) => void | Promise<void>;

export function showTools(opts: { username: string } & ToolsDeps): Promise<void> {
  return new Promise(resolve => {
    document.getElementById(TOOLS_OVERLAY_ID)?.remove();
    const { username } = opts;
    const now = opts.now ?? Date.now();
    const show = opts.show ?? showMathGate;
    const root = el("div", { attrs: { id: TOOLS_OVERLAY_ID, role: "dialog", "aria-modal": "true" } });
    root.appendChild(el("style", { text: CSS }));
    const card = el("div", { class: "ek-card" });
    root.appendChild(card);
    isolateKeys(root);
    const title = el("div", { class: "ek-title", text: "🧰 학습 도구" });
    const body = el("div", {});
    const msg = el("div", { class: "ek-msg" });
    const say = (t: string, ok = true) => {
      msg.className = `ek-msg${ok ? " ok" : ""}`;
      msg.textContent = t;
    };
    const profile = () => getActiveProfile(username);
    const attempts = () => loadAttempts(username);
    const item = (text: string, small?: string): HTMLElement =>
      el("div", { class: "tl-item" }, text, small ? el("small", { text: small }) : "");
    const bar = (percent: number): HTMLElement => {
      const b = el("div", { class: "tl-bar" }, el("i", {}));
      (b.firstElementChild as HTMLElement).style.width = `${percent}%`;
      return b;
    };
    const btn = (label: string, run: () => void | Promise<void>, cls = "ghost"): HTMLButtonElement => {
      const b = el("button", { class: cls, text: label, attrs: { type: "button" } });
      b.addEventListener("click", () => void run());
      return b;
    };

    // #region 패널들
    const wrongPanel: Panel = (box, _say, rerender) => {
      const list = loadWrong(username);
      if (list.length === 0) {
        box.append(item("오답 노트가 비어 있어요. 틀린 문제는 여기에 해설과 함께 모여요."));
        return;
      }
      box.append(el("div", { class: "ek-sub", text: `틀린 문제 ${list.length}개 (최근 순)` }));
      for (const e of [...list].reverse().slice(0, 8)) {
        box.append(
          item(
            `[${e.category}] ${(e.prompt.split("\n").at(-1) ?? "").slice(0, 60)}`,
            `정답: ${e.answer} · 해설: ${e.explanation}`,
          ),
        );
      }
      box.append(
        btn(
          "다시 풀기(5개)",
          async () => {
            root.style.display = "none";
            let ok = 0;
            const picked = [...list].reverse().slice(0, 5);
            for (const e of picked) {
              const r = await show({
                wave: 9,
                lang: "ko",
                names: [],
                streak: 0,
                bonus: 0,
                rule: DIFFICULTY_RULES.easy,
                question: () => entryToQuestion(e),
              });
              if (r.perfect) {
                ok++;
                removeWrong(username, e.prompt);
              }
            }
            root.style.display = "";
            say(`오답 다시 풀기: ${picked.length}개 중 ${ok}개를 한 번에 맞혀서 노트에서 지웠어요.`);
            rerender();
          },
          "go",
        ),
      );
    };
    const planPanel: Panel = box => {
      for (const p of buildPlan(attempts(), WEEKLY_GOAL_DEFAULT, now)) {
        box.append(item(`${p.now ? "👉" : "•"} ${p.text}`));
      }
    };
    const examPanel: Panel = (box, _s, rerender) => {
      const p = profile();
      if (!p) {
        box.append(item("먼저 학습 설정을 저장해 주세요."));
        return;
      }
      box.append(el("div", { class: "ek-sub", text: `${p.grade}학년 ${p.semester}학기 ${p.unit}단원 · 10문제` }));
      for (const e of loadExams(username).slice(-5).reverse()) {
        const g = gradeOf(e.correct, e.total);
        box.append(
          item(`${new Date(e.at).toLocaleDateString("ko-KR")} · ${e.unit}단원 ${e.correct}/${e.total} (${g.grade})`),
        );
      }
      box.append(
        btn(
          "단원 평가 시작",
          async () => {
            root.style.display = "none";
            const r = await runUnitExam({ username, profile: p, show, now });
            root.style.display = "";
            say(
              `단원 평가 ${r.correct}/${r.total} · ${r.score}점 · 등급 ${r.grade}. ${r.comment}${r.missedKinds.length > 0 ? ` 복습할 유형: ${r.missedKinds.join(", ")}` : ""}${r.change === null ? "" : ` (지난번보다 ${r.change >= 0 ? "+" : ""}${r.change}점)`}`,
            );
            rerender();
          },
          "go",
        ),
      );
    };
    const termPanel: Panel = box => {
      const t = termReport(attempts(), now);
      if (t.solved === 0) {
        box.append(item("아직 기록이 없어요. 문제를 풀면 총정리가 만들어져요."));
        return;
      }
      box.append(
        item(`최근 4개월 동안 ${t.solved}문제를 풀었어요`, `한 번에 맞힌 비율 ${Math.round(t.perfectRate * 100)}%`),
        item(`공부한 날 ${t.activeDays}일 · 가장 길게 이어간 날 ${t.longestStreakDays}일`),
        item(t.best.length > 0 ? `잘하는 유형: ${t.best.join(", ")}` : "잘하는 유형은 더 풀면 보여요"),
        item(t.weak.length > 0 ? `더 연습할 유형: ${t.weak.join(", ")}` : "더 연습할 유형이 없어요. 대단해요!"),
      );
    };
    const analysisPanel: Panel = async box => {
      const a = attempts();
      box.append(
        el("div", { class: "ek-h", text: "학습 히트맵 (최근 12주, 진할수록 많이 풀었어요)" }),
        heatmapChart(heatmapData(a, now)),
      );
      const hs = hourStats(a);
      const bh = bestHour(hs);
      box.append(
        el("div", { class: "ek-h", text: "시간대별 풀이" }),
        hourChart(hs),
        item(
          bh
            ? `가장 잘 맞히는 시간은 ${hourLabel(bh.hour)}예요 (한 번에 맞힌 비율 ${Math.round(bh.perfectRate * 100)}%)`
            : "5문제 이상 푼 시간대가 생기면 알려 줄게요.",
        ),
      );
      const p = profile();
      const cmp = el("div", { class: "tl-item", text: "우리 반과 비교하는 중…" });
      box.append(el("div", { class: "ek-h", text: "우리 반 평균과 비교" }), cmp);
      if (!p?.school || !p.rankingConsent) {
        cmp.textContent = "랭킹에 동의하면 우리 반 평균과 비교할 수 있어요.";
        return;
      }
      try {
        const load = opts.loadClass ?? (s => fetchRanking("class", p, s));
        const rows = (await Promise.all(SUBJECTS.map(s => load(s)))).flat();
        const mine = new Map<string, number>();
        for (const r of rows) {
          mine.set(r.uid, (mine.get(r.uid) ?? 0) + r.points);
        }
        const merged = [...mine].map(([uid, points]) => ({ uid, points }) as RankRow);
        cmp.textContent = compareText(compareToClass(merged, getUid()));
      } catch {
        cmp.textContent = "우리 반 기록을 불러오지 못했어요.";
      }
    };
    const cardPanel: Panel = (box, sayHere) => {
      const a = attempts();
      const stats = loadStats(username);
      const bestFloor = Math.max(0, ...SUBJECTS.map(s => stats[s].bestWave));
      const titles = byKind(a).reduce((n, k) => n + (titleFor(k.kind, Math.round(k.perfectRate * k.tries)) ? 1 : 0), 0);
      const t = termReport(a, now, 4000);
      const dayList = a.map(x => dayKey(x.at));
      const currentStreak = attendanceStreak(dayList, dayKey(now));
      box.append(item("이름과 학교 없이 숫자와 아바타만 담은 그림 파일이에요. 친구에게 자랑해 봐요!"));
      box.append(
        btn(
          "기록 카드 저장",
          () => {
            const ok = (opts.save ?? saveCard)({
              avatar: loadCounters(username).avatar,
              solved: a.length,
              perfectRate: t.perfectRate,
              bestFloor,
              streakDays: currentStreak,
              titles,
              bosses: loadCounters(username).bossesCleared.length,
              dateText: new Date(now).toLocaleDateString("ko-KR"),
            });
            sayHere(ok ? "기록 카드를 그림 파일로 저장했어요." : "이 기기에서는 그림 파일을 만들 수 없어요.", ok);
          },
          "go",
        ),
      );
    };
    const piggyPanel: Panel = (box, sayHere, rerender) => {
      const p = loadPiggy(username);
      box.append(
        item(
          `저금통 ${p.balance}점 · 지갑 ${loadWallet(username).points}점`,
          `일주일마다 10%씩, 최대 ${PIGGY_MAX_WEEKS}주(40%)까지 이자가 붙어요. 지금 찾으면 이자 ${piggyInterest(p, now)}점`,
        ),
      );
      const row = el("div", { class: "ek-row grow" });
      for (const n of [10, 50, 100]) {
        row.append(
          btn(`${n}점 맡기기`, () => {
            const r = deposit(username, n, now);
            sayHere(r === "ok" ? `${n}점을 저금통에 맡겼어요.` : "학습 포인트가 모자라요.", r === "ok");
            rerender();
          }),
        );
      }
      row.append(
        btn(
          "모두 찾기",
          () => {
            const r = withdraw(username, now);
            sayHere(
              r.principal === 0 ? "저금통이 비어 있어요." : `${r.principal}점과 이자 ${r.interest}점을 찾았어요!`,
              r.principal > 0,
            );
            rerender();
          },
          "go",
        ),
      );
      box.append(row);
    };
    const wishPanel: Panel = (box, sayHere, rerender) => {
      const w = wishProgress(username);
      if (w) {
        box.append(
          item(
            `갖고 싶은 것: ${w.item.name} (${w.item.cost}점)`,
            w.need === 0 ? "지금 살 수 있어요!" : `${w.need}점 더 모으면 살 수 있어요`,
          ),
          bar(w.percent),
        );
      }
      const select = el("select", {});
      select.append(el("option", { text: "고르기", attrs: { value: "" } }));
      for (const c of wishCandidates(username)) {
        select.append(el("option", { text: `${c.name} (${c.cost}점)`, attrs: { value: c.id } }));
      }
      box.append(
        select,
        btn("위시리스트에 담기", () => {
          if (!select.value) {
            sayHere("물건을 골라 주세요.", false);
            return;
          }
          const ok = setWish(username, select.value);
          sayHere(ok ? "위시리스트를 바꿨어요." : "고를 수 없는 물건이에요.", ok);
          rerender();
        }),
        btn("위시리스트 비우기", () => {
          setWish(username, null);
          sayHere("위시리스트를 비웠어요.");
          rerender();
        }),
      );
    };
    const seasonPanel: Panel = (box, sayHere, rerender) => {
      const s = seasonState(username, attempts(), now);
      box.append(
        item(
          `${s.month} 시즌 · ${s.xp}문제 · ${s.level}/${SEASON_MAX}단계`,
          `25문제마다 1단계, 단계마다 학습 포인트 +${seasonReward(1)}×단계`,
        ),
        bar(Math.floor((s.level / SEASON_MAX) * 100)),
      );
      box.append(
        btn(
          "받을 보상 모두 받기",
          () => {
            const r = claimSeason(username, attempts(), now);
            sayHere(
              r.levels.length > 0
                ? `${r.levels.join("·")}단계 보상 ${r.points}점을 받았어요!`
                : "받을 보상이 아직 없어요.",
              r.levels.length > 0,
            );
            rerender();
          },
          "go",
        ),
      );
      if (s.badges.length > 0) {
        box.append(item(`🏅 시즌 배지: ${s.badges.join(", ")}`));
      }
    };
    const annivPanel: Panel = (box, sayHere, rerender) => {
      const a = getAnniversary(username);
      box.append(
        item(
          a
            ? `내 기념일: ${a.month}월 ${a.day}일 (이 기기에만 저장돼요)`
            : "기념일(생일 등)의 월·일을 정하면 그날 축하와 선물(30점)을 받아요. 날짜만 이 기기에 저장해요.",
        ),
      );
      const m = el("input", { attrs: { type: "number", min: "1", max: "12", placeholder: "월", "aria-label": "월" } });
      const d = el("input", { attrs: { type: "number", min: "1", max: "31", placeholder: "일", "aria-label": "일" } });
      box.append(
        m,
        d,
        btn("저장", () => {
          const ok = setAnniversary(username, Number(m.value), Number(d.value));
          sayHere(ok ? "기념일을 저장했어요." : "없는 날짜예요. 월과 일을 다시 적어 주세요.", ok);
          rerender();
        }),
        btn("지우기", () => {
          clearAnniversary(username);
          sayHere("기념일을 지웠어요.");
          rerender();
        }),
      );
    };
    const promotePanel: Panel = (box, sayHere, rerender) => {
      const p = profile();
      if (!p) {
        box.append(item("먼저 학습 설정을 저장해 주세요."));
        return;
      }
      box.append(
        item(
          `지금 ${p.grade}학년 ${p.semester}학기`,
          "새 학년이 되면 진급하세요. 점수와 기록은 그대로 이어지고, 반은 새로 적어요.",
        ),
      );
      let armed = false;
      const b = btn(
        p.grade >= 6 ? "졸업 축하받기" : "다음 학년으로 진급",
        () => {
          if (!armed) {
            armed = true;
            b.textContent = "정말요? 한 번 더 누르세요";
            return;
          }
          const r = promoteProfile(p);
          if (r.kind === "graduated") {
            sayHere("🎓 졸업을 축하해요! 지금까지의 기록은 그대로 남아 있어요.");
          } else {
            setActiveProfile(username, r.profile);
            sayHere(`${r.profile.grade}학년으로 진급했어요! 메뉴의 학습 설정에서 새 반을 적어 주세요.`);
          }
          rerender();
        },
        "go",
      );
      box.append(b);
    };
    const settingsPanel: Panel = (box, sayHere, rerender) => {
      box.append(
        item(
          `난이도 자동 보정: ${isAdaptive(username) ? "켜짐" : "꺼짐"}`,
          "최근 20문제를 보고 문제 수준을 ±1 조절해요(잘하면 어렵게, 힘들면 쉽게).",
        ),
        btn(isAdaptive(username) ? "자동 보정 끄기" : "자동 보정 켜기", () => {
          setAdaptive(username, !isAdaptive(username));
          sayHere("난이도 자동 보정을 바꿨어요.");
          rerender();
        }),
        item(
          `공용 PC 모드: ${isSharedPc() ? "켜짐" : "꺼짐"}`,
          "켜면 창을 닫을 때 이 기기의 내 학습 기록이 지워져요(서버에 저장된 기록은 그대로). 학교 공용 컴퓨터에서 쓰세요.",
        ),
      );
      let armed = false;
      const b = btn(isSharedPc() ? "공용 PC 모드 끄기" : "공용 PC 모드 켜기", () => {
        if (!isSharedPc() && !armed) {
          armed = true;
          b.textContent = "창을 닫으면 기록이 지워져요. 한 번 더 누르면 켜요";
          return;
        }
        setSharedPc(!isSharedPc());
        sayHere(isSharedPc() ? "공용 PC 모드를 켰어요." : "공용 PC 모드를 껐어요.");
        rerender();
      });
      box.append(b);
    };
    const a11yPanel: Panel = (box, sayHere, rerender) => {
      const a = loadA11y();
      const set = (patch: Partial<ReturnType<typeof loadA11y>>, msg: string) => {
        saveA11y({ ...loadA11y(), ...patch });
        sayHere(msg);
        rerender();
      };
      box.append(
        item(
          `색약 모드: ${COLORBLIND_NAMES[a.colorBlind]}`,
          "맞음·틀림 색을 보기 쉬운 색으로 바꿔요. ✔ ✖ 표시도 함께 보여요.",
        ),
        btn("색약 모드 바꾸기", () => set({ colorBlind: nextColorBlind(a.colorBlind) }, "색약 모드를 바꿨어요.")),
        item(
          `저학년 모드: ${a.juniorMode ? "켜짐" : "꺼짐"}`,
          "글자를 크게(×1.25 이상), 버튼을 크게(×1.5 이상) 만들어요.",
        ),
        btn(a.juniorMode ? "저학년 모드 끄기" : "저학년 모드 켜기", () =>
          set({ juniorMode: !a.juniorMode }, "저학년 모드를 바꿨어요."),
        ),
        item(
          `읽기 쉬운 글꼴: ${a.dyslexiaFont ? "켜짐" : "꺼짐"}`,
          "글자 사이와 줄 사이를 넓히고 또렷한 글꼴로 바꿔요. 글자가 헷갈리거나 읽기 어려울 때 써요.",
        ),
        btn(a.dyslexiaFont ? "읽기 쉬운 글꼴 끄기" : "읽기 쉬운 글꼴 켜기", () =>
          set({ dyslexiaFont: !a.dyslexiaFont }, "읽기 쉬운 글꼴을 바꿨어요."),
        ),
        item(
          `지원 모드: ${a.supportMode ? "켜짐" : "꺼짐"}`,
          "제한 시간이 없어지고 틀려도 2번 더 시도할 수 있어요. 천천히 풀고 싶을 때 써요.",
        ),
        btn(a.supportMode ? "지원 모드 끄기" : "지원 모드 켜기", () =>
          set({ supportMode: !a.supportMode }, "지원 모드를 바꿨어요."),
        ),
        item(`야간 모드: ${a.nightMode ? "켜짐" : "꺼짐"}`, "화면을 조금 어둡고 따뜻하게 보여 줘서 눈이 편해요."),
        btn(a.nightMode ? "야간 모드 끄기" : "야간 모드 켜기", () =>
          set({ nightMode: !a.nightMode }, "야간 모드를 바꿨어요."),
        ),
        item(`터치 영역 크기: ×${a.touchScale}`, "버튼 높이를 키워요. 손가락이 작거나 크면 바꿔 보세요."),
        btn("터치 영역 크기 바꾸기", () =>
          set({ touchScale: nextTouchScale(a.touchScale) }, "터치 영역 크기를 바꿨어요."),
        ),
        item("도움말", "어려운 낱말을 쉬운 말과 영어 뜻으로 설명해요."),
        btn("도움말 열기", async () => {
          root.style.display = "none";
          await showHelp({ onTutorial: () => void showTutorial() });
          root.style.display = "";
        }),
      );
    };
    // #endregion

    const PANELS: { id: string; label: string; panel: Panel }[] = [
      { id: "wrong", label: "📓 오답 노트", panel: wrongPanel },
      { id: "plan", label: "🗓️ 맞춤 플랜", panel: planPanel },
      { id: "exam", label: "📝 단원 평가", panel: examPanel },
      { id: "term", label: "🎓 학기말 총정리", panel: termPanel },
      { id: "analysis", label: "📈 학습 분석", panel: analysisPanel },
      { id: "card", label: "🪪 기록 카드", panel: cardPanel },
      { id: "piggy", label: "🐷 저금통", panel: piggyPanel },
      { id: "wish", label: "🎁 위시리스트", panel: wishPanel },
      { id: "season", label: "🏆 시즌 패스", panel: seasonPanel },
      { id: "anniv", label: "🎂 기념일", panel: annivPanel },
      { id: "promote", label: "🎒 진급", panel: promotePanel },
      { id: "settings", label: "⚙️ 설정", panel: settingsPanel },
      { id: "a11y", label: "♿ 편의·접근성", panel: a11yPanel },
    ];

    const close = el("button", { class: "go", text: "닫기", attrs: { type: "button" } });
    close.addEventListener("click", () => closeOverlay(root, resolve));
    const home = () => {
      title.textContent = "🧰 학습 도구";
      const grid = el("div", { class: "tl-grid" });
      for (const p of PANELS) {
        const b = el("button", { class: "ghost", text: p.label, attrs: { type: "button", "data-panel": p.id } });
        b.addEventListener("click", () => open(p));
        grid.append(b);
      }
      body.replaceChildren(grid);
      translateTree(root);
    };
    const open = (p: (typeof PANELS)[number]) => {
      title.textContent = p.label;
      const box = el("div", {});
      const back = btn("← 도구 목록", home);
      const rerender = () => open(p);
      body.replaceChildren(back, box);
      void Promise.resolve(p.panel(box, say, rerender)).then(() => translateTree(root));
      translateTree(root);
    };
    card.append(title, body, msg, el("div", { class: "ek-row" }, close));
    document.body.appendChild(root);
    home();
    if (celebrate(username, now)) {
      say(`🎉 오늘은 내 기념일이에요! 축하해요! 학습 포인트 +${ANNIV_GIFT}`, true);
    }
  });
}
