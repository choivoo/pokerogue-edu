/**
 * 협동 화면: 협동 메뉴 · 대기실 · 도움말 · 문제 관문의 "풀기/쉬기" 선택 · 기다림 안내.
 * 게임 화면 위에 덮는 DOM 화면이고(설정·랭킹 화면과 같은 방식), 키 입력이 게임으로 새지 않게 막는다.
 */

import { loggedInUser } from "#app/account";
import { type CoopMember, type CoopState, coopApi, coopErrorText, watchRoom } from "#app/edu/coop/coop-api";
import { canChoose, type GateChoice, normalizeRoomCode, previewMultiplier } from "#app/edu/coop/coop-rules";
import { loadProfile, setActiveProfile } from "#app/edu/profile";
import { showSetup } from "#app/edu/setup-ui";
import { baseCss, closeOverlay, el, isolateKeys } from "#app/edu/ui-kit";

export const COOP_OVERLAY_ID = "edu-coop-overlay";
export const COOP_WAIT_ID = "edu-coop-wait";

const CSS = `${baseCss(COOP_OVERLAY_ID, "#58d0f8", "#4890c8")}
#${COOP_OVERLAY_ID} .ek-card{width:calc(860 * var(--s))}
#${COOP_OVERLAY_ID} .cp-menu{display:grid;gap:calc(10 * var(--s));margin-top:calc(8 * var(--s))}
#${COOP_OVERLAY_ID} .cp-menu button{min-height:calc(78 * var(--s));font-size:calc(40 * var(--s) * var(--f))}
#${COOP_OVERLAY_ID} .cp-code{display:flex;align-items:center;gap:calc(12 * var(--s));justify-content:center;margin:calc(8 * var(--s)) 0}
#${COOP_OVERLAY_ID} .cp-code b{font-size:calc(84 * var(--s) * var(--f));letter-spacing:calc(8 * var(--s));color:#f8d030;text-shadow:calc(3 * var(--s)) calc(3 * var(--s)) 0 #685010}
#${COOP_OVERLAY_ID} .cp-players{display:grid;grid-template-columns:1fr 1fr;gap:calc(12 * var(--s))}
#${COOP_OVERLAY_ID} .cp-p{background:#1c2440;border:calc(4 * var(--s)) solid #4858a0;border-radius:calc(10 * var(--s));padding:calc(12 * var(--s));min-height:calc(150 * var(--s))}
#${COOP_OVERLAY_ID} .cp-p.p1{border-color:#4890f8}
#${COOP_OVERLAY_ID} .cp-p.p2{border-color:#48c068}
#${COOP_OVERLAY_ID} .cp-p.empty{opacity:.6;border-style:dashed}
#${COOP_OVERLAY_ID} .cp-p h3{margin:0;font-size:calc(34 * var(--s) * var(--f));font-weight:normal}
#${COOP_OVERLAY_ID} .cp-p small{display:block;margin-top:calc(6 * var(--s));font-size:calc(24 * var(--s) * var(--f));color:#b8c8f8}
#${COOP_OVERLAY_ID} .cp-badge{display:inline-block;padding:calc(2 * var(--s)) calc(8 * var(--s));border-radius:calc(6 * var(--s));font-size:calc(22 * var(--s) * var(--f));margin-left:calc(6 * var(--s));background:#505870}
#${COOP_OVERLAY_ID} .cp-badge.ok{background:#38a048}
#${COOP_OVERLAY_ID} .cp-badge.host{background:#e0a020}
#${COOP_OVERLAY_ID} .cp-help{font-size:calc(28 * var(--s) * var(--f));line-height:1.35}
#${COOP_OVERLAY_ID} .cp-help li{margin:calc(6 * var(--s)) 0}
#${COOP_OVERLAY_ID} .cp-choice{display:grid;grid-template-columns:1fr 1fr;gap:calc(12 * var(--s));margin-top:calc(10 * var(--s))}
#${COOP_OVERLAY_ID} .cp-choice button{min-height:calc(120 * var(--s));font-size:calc(38 * var(--s) * var(--f))}
#${COOP_OVERLAY_ID} .cp-mult{text-align:center;font-size:calc(46 * var(--s) * var(--f));margin:calc(10 * var(--s)) 0;color:#f8d030}
#${COOP_OVERLAY_ID} .cp-mult.x2{color:#ffe060;text-shadow:0 0 calc(16 * var(--s)) #f8a000}
#${COOP_OVERLAY_ID} input.cp-codein{width:100%;text-align:center;letter-spacing:calc(8 * var(--s));text-transform:uppercase;font-size:calc(56 * var(--s) * var(--f));height:calc(92 * var(--s))}
#${COOP_WAIT_ID}{--s:min(1px,0.112vh,0.15vw);position:fixed;left:50%;bottom:calc(30 * var(--s));transform:translateX(-50%);z-index:2147483001;
  max-width:92vw;padding:calc(14 * var(--s)) calc(26 * var(--s));font-family:emerald,pkmnems,"Noto Sans KR","Malgun Gothic",sans-serif;
  font-size:calc(34 * var(--s));color:#f8f8f8;background:#283048ee;border:calc(4 * var(--s)) solid #58d0f8;border-radius:calc(12 * var(--s));text-align:center;pointer-events:none}
@media (orientation:portrait){#${COOP_WAIT_ID}{--s:min(1px,0.15vw)}}
`;

function open(): { root: HTMLElement; card: HTMLElement } {
  document.getElementById(COOP_OVERLAY_ID)?.remove();
  const root = el("div", { attrs: { id: COOP_OVERLAY_ID, role: "dialog", "aria-modal": "true" } });
  root.appendChild(el("style", { text: CSS }));
  const card = el("div", { class: "ek-card" });
  root.appendChild(card);
  isolateKeys(root);
  // 게임(Phaser)이 키 입력을 가져가지 못하게 한다. Esc 는 각 화면의 뒤로가기가 처리한다.
  const swallow = (e: KeyboardEvent) => {
    if (!root.isConnected) {
      window.removeEventListener("keydown", swallow, true);
      return;
    }
    if (e.target instanceof HTMLInputElement) {
      return;
    }
    e.stopImmediatePropagation();
    if (e.key === "Enter" || e.key === " " || e.key === "Tab") {
      return; // 버튼 누르기는 그대로 (반복 입력은 isolateKeys 가 막는다)
    }
    e.preventDefault();
  };
  window.addEventListener("keydown", swallow, true);
  document.body.appendChild(root);
  return { root, card };
}

const nickname = (): string => {
  const user = loggedInUser?.username ?? "guest";
  return loadProfile(user)?.nickname || user;
};

/** 화면 함수 (시험에서 바꿔 끼울 수 있도록 객체로 둔다) */
export const coopUiHooks = { setup: showSetup };

/**
 * 협동에 쓸 학습 설정(과목 · 학년 · 학기 · 단원 · 난이도 · 학교 · 반)을 확인한다.
 * 아직 설정이 없으면(협동만 시작한 경우) 설정 창을 바로 띄워서 받는다.
 * @param force - true 이면 이미 있어도 창을 띄워서 바꿀 수 있게 한다
 * @returns 쓸 수 있는 설정이 있으면 true (창을 닫으면 false)
 */
async function ensureLearningProfile(force = false): Promise<boolean> {
  const user = loggedInUser?.username ?? "guest";
  const current = loadProfile(user);
  if (current && !force) {
    return true;
  }
  const p = await coopUiHooks.setup({
    ...(current ? { initial: current } : {}),
    allowCancel: true,
    title: "협동 · 학습 설정",
    confirmLabel: "저장",
  });
  if (!p) {
    return false;
  }
  setActiveProfile(user, p);
  return true;
}

/** 내 학습 설정 (대기실에서 준비할 때 서버에 알린다: 과목·난이도만) */
function myLearning(): { subject: string; difficulty: string } | null {
  const user = loggedInUser?.username ?? "guest";
  const p = loadProfile(user);
  return p ? { subject: p.subject, difficulty: p.difficulty } : null;
}

const SUBJECT_NAME: Record<string, string> = { kor: "국어", eng: "영어", math: "수학" };
const DIFF_NAME: Record<string, string> = { easy: "이지", normal: "노멀", hard: "하드", extreme: "익스트림" };

export const HELP_LINES = [
  "친구와 방 코드를 나누면 최대 2명이 함께 플레이할 수 있어요.",
  "각자 자기 포켓몬을 키우고 배틀에 참여해요.",
  "문제 관문에서는 최소 한 명이 문제를 풀어야 해요.",
  "한 명이 문제를 풀면 두 사람 모두 보상 ×1.0을 받아요.",
  "두 명이 서로 다른 문제를 풀고 모두 정답을 맞히면 두 사람 모두 보상 ×2.0을 받아요.",
  "적 포켓몬의 수는 기존 클래식 배틀과 같아요.",
  "게임을 저장하고 나중에 함께 이어서 할 수 있어요.",
];

export interface CoopMenuResult {
  /** 방에서 게임이 시작되었으면 그 방. resume 이 true 이면 저장된 지점에서 이어서 하는 것 */
  started: { state: CoopState; resume: boolean } | null;
}

/** 협동 메뉴. 대기실에서 게임이 시작되면 그 상태를 돌려준다. */
export function showCoopMenu(): Promise<CoopMenuResult> {
  return new Promise(resolve => {
    const { root, card } = open();
    const msg = el("div", { class: "ek-msg" });
    const finish = (started: CoopMenuResult["started"]) => closeOverlay(root, () => resolve({ started }));
    const wasPaused = (s: CoopState) => s.room.status === "PAUSED";

    const home = async () => {
      card.replaceChildren(
        el("div", { class: "ek-title", text: "🤝 협동 플레이 (CO-OP)" }),
        el("div", { class: "ek-sub", text: "친구와 함께 클래식 200층에 도전해요" }),
      );
      const menu = el("div", { class: "cp-menu" });
      const make = el("button", { class: "go", text: "방 만들기", attrs: { type: "button" } });
      const join = el("button", { text: "코드로 참가하기", attrs: { type: "button" } });
      const resume = el("button", { text: "진행 중인 협동 게임 이어하기", attrs: { type: "button" } });
      const help = el("button", { class: "ghost", text: "협동 플레이 도움말", attrs: { type: "button" } });
      const back = el("button", { class: "ghost", text: "뒤로가기", attrs: { type: "button" } });
      menu.append(make, join, resume, help, back);
      card.append(menu, msg);
      msg.textContent = "";

      const guard = async (fn: () => Promise<CoopState | null>) => {
        msg.className = "ek-msg";
        msg.textContent = "서버에 연결하는 중…";
        try {
          const s = await fn();
          msg.textContent = "";
          if (s) {
            lobby(s);
          } else {
            msg.textContent = "진행 중인 협동 게임이 없어요.";
          }
        } catch (e) {
          msg.textContent = coopErrorText((e as { code?: string }).code ?? "");
          if (!(e as { code?: string }).code) {
            msg.textContent = "협동 서버에 연결하지 못했어요. 인터넷과 서버 상태를 확인해 주세요.";
          }
        }
      };
      make.addEventListener("click", async () => {
        // 협동만 시작해도 학습 설정(과목 · 난이도 · 단원 등)이 없으면 먼저 설정 창을 띄운다
        if (!(await ensureLearningProfile())) {
          return;
        }
        await guard(() => coopApi.create(nickname()));
      });
      resume.addEventListener("click", () =>
        guard(async () => {
          const mine = await coopApi.mine();
          if (mine && mine.room.status === "IN_GAME") {
            // 게임 중이던 방에 다시 들어온 것: 방을 멈춤 상태로 바꾸고, 저장된 지점에서 이어서 시작하게 한다
            await coopApi.leave(mine.room.id);
            return coopApi.state(mine.room.id);
          }
          return mine;
        }),
      );
      join.addEventListener("click", async () => {
        if (!(await ensureLearningProfile())) {
          return;
        }
        joinForm();
      });
      help.addEventListener("click", helpScreen);
      back.addEventListener("click", () => finish(null));
    };

    const helpScreen = () => {
      card.replaceChildren(
        el("div", { class: "ek-title", text: "협동 플레이 도움말" }),
        el("ol", { class: "cp-help" }, ...HELP_LINES.map(t => el("li", { text: t }))),
      );
      const back = el("button", { class: "go", text: "알겠어요", attrs: { type: "button" } });
      back.addEventListener("click", home);
      card.appendChild(el("div", { class: "ek-row" }, back));
    };

    const joinForm = () => {
      card.replaceChildren(
        el("div", { class: "ek-title", text: "코드로 참가하기" }),
        el("div", { class: "ek-sub", text: "친구가 알려 준 6글자 방 코드를 입력해 주세요" }),
      );
      const input = el("input", {
        class: "cp-codein",
        attrs: { maxlength: "8", autocomplete: "off", "aria-label": "방 코드", inputmode: "text" },
      });
      const ok = el("button", { class: "go", text: "참가", attrs: { type: "button" } });
      const back = el("button", { class: "ghost", text: "뒤로가기", attrs: { type: "button" } });
      const err = el("div", { class: "ek-msg" });
      card.append(input, el("div", { class: "ek-row grow" }, ok, back), err);
      input.focus();
      const submit = async () => {
        const code = normalizeRoomCode(input.value);
        if (!code) {
          err.textContent = coopErrorText("invalid code");
          return;
        }
        err.textContent = "참가하는 중…";
        try {
          lobby(await coopApi.join(code, nickname()));
        } catch (e) {
          err.textContent = (e as { code?: string }).code
            ? coopErrorText((e as { code: string }).code)
            : "협동 서버에 연결하지 못했어요.";
        }
      };
      ok.addEventListener("click", submit);
      input.addEventListener("keydown", e => {
        if (e.key === "Enter" && !e.repeat) {
          void submit();
        }
      });
      back.addEventListener("click", home);
    };

    const lobby = (first: CoopState) => {
      const room = first.room.id;
      /** 멈춘 방을 이어서 하는 중인지 (게임이 시작되면 저장된 지점에서 이어간다) */
      const resuming = wasPaused(first);
      const note = el("div", { class: "ek-msg" });
      const players = el("div", { class: "cp-players" });
      const codeBox = el("div", { class: "cp-code" });
      const actions = el("div", { class: "ek-row grow" });
      card.replaceChildren(
        el("div", { class: "ek-title", text: resuming ? "멈춘 협동 게임" : "대기실" }),
        el("div", {
          class: "ek-sub",
          text: resuming ? "두 사람이 모이면 방장이 「이어서 시작」을 눌러요" : "친구에게 이 코드를 알려 주세요",
        }),
        codeBox,
        players,
        actions,
        note,
      );
      let state = first;
      let stop = () => {};
      const leave = async () => {
        stop();
        try {
          await coopApi.leave(room);
        } catch {
          // 이미 나간 방이면 무시
        }
        home();
      };

      const render = () => {
        const code = state.room.code;
        const copy = el("button", { class: "ghost", text: "코드 복사", attrs: { type: "button" } });
        copy.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(code);
            note.className = "ek-msg ok";
            note.textContent = "코드를 복사했어요!";
          } catch {
            note.className = "ek-msg";
            note.textContent = `복사가 안 돼요. 코드를 직접 알려 주세요: ${code}`;
          }
        });
        codeBox.replaceChildren(el("b", { text: code }), copy);

        const seat = (n: 1 | 2): HTMLElement => {
          const m: CoopMember | undefined = state.members.find(x => x.seat === n);
          if (!m) {
            return el(
              "div",
              { class: `cp-p p${n} empty` },
              el("h3", { text: `플레이어 ${n}` }),
              el("small", { text: "친구를 기다리는 중…" }),
            );
          }
          const l = m.learning;
          return el(
            "div",
            { class: `cp-p p${n}` },
            el("h3", { text: `P${n} ${m.nickname || "이름 없음"}${m.me ? " (나)" : ""}` }),
            el(
              "div",
              {},
              ...(m.host ? [el("span", { class: "cp-badge host", text: "방장" })] : []),
              el("span", { class: `cp-badge${m.online ? " ok" : ""}`, text: m.online ? "접속 중" : "연결 끊김" }),
              el("span", { class: `cp-badge${m.ready ? " ok" : ""}`, text: m.ready ? "준비 완료" : "준비 전" }),
            ),
            el("small", {
              text: l.subject
                ? `${SUBJECT_NAME[l.subject] ?? l.subject} · ${DIFF_NAME[l.difficulty ?? ""] ?? ""}`
                : "학습 설정 전",
            }),
          );
        };
        players.replaceChildren(seat(1), seat(2));

        const me = state.members.find(x => x.me);
        const ready = el("button", {
          class: me?.ready ? "on" : "",
          text: me?.ready ? "준비 취소" : "준비 완료",
          attrs: { type: "button" },
        });
        ready.addEventListener("click", async () => {
          if (!me?.ready && !(await ensureLearningProfile())) {
            note.className = "ek-msg";
            note.textContent = coopErrorText("learning not set");
            return;
          }
          const learning = myLearning();
          try {
            state = await coopApi.ready(room, !me?.ready, learning ?? { subject: "", difficulty: "" });
            render();
          } catch (e) {
            note.className = "ek-msg";
            note.textContent = coopErrorText((e as { code?: string }).code ?? "");
          }
        });
        const leaveBtn = el("button", { class: "ghost", text: "방 나가기", attrs: { type: "button" } });
        leaveBtn.addEventListener("click", leave);
        // 대기실에서 과목 · 난이도 · 단원을 언제든 바꿀 수 있다 (준비한 뒤에 바꾸면 바뀐 설정을 다시 알린다)
        const settingsBtn = el("button", { class: "ghost", text: "학습 설정", attrs: { type: "button" } });
        settingsBtn.addEventListener("click", async () => {
          if (!(await ensureLearningProfile(true))) {
            return;
          }
          const learning = myLearning();
          if (me?.ready && learning) {
            try {
              state = await coopApi.ready(room, true, learning);
              render();
            } catch (e) {
              note.className = "ek-msg";
              note.textContent = coopErrorText((e as { code?: string }).code ?? "");
            }
          } else {
            note.className = "ek-msg ok";
            note.textContent = "학습 설정을 저장했어요. 준비 완료를 눌러 주세요.";
          }
        });
        const buttons: HTMLElement[] = resuming ? [] : [ready, settingsBtn];
        if (resuming && me?.host) {
          const resumeBtn = el("button", { class: "go", text: "이어서 시작", attrs: { type: "button" } });
          resumeBtn.disabled = !(state.members.length === 2 && state.members.every(m => m.online));
          resumeBtn.addEventListener("click", async () => {
            try {
              state = await coopApi.resume(room);
              stop();
              finish({ state, resume: true });
            } catch (e) {
              note.className = "ek-msg";
              note.textContent = coopErrorText((e as { code?: string }).code ?? "");
            }
          });
          buttons.push(resumeBtn);
        } else if (me?.host) {
          const start = el("button", { class: "go", text: "게임 시작", attrs: { type: "button" } });
          start.disabled = !(state.members.length === 2 && state.members.every(m => m.ready));
          start.addEventListener("click", async () => {
            try {
              state = await coopApi.start(room);
              stop();
              finish({ state, resume: false });
            } catch (e) {
              note.className = "ek-msg";
              note.textContent = coopErrorText((e as { code?: string }).code ?? "");
            }
          });
          buttons.push(start);
        }
        buttons.push(leaveBtn);
        actions.replaceChildren(...buttons);
      };

      render();
      stop = watchRoom(
        room,
        s => {
          state = s;
          if (s.room.status === "IN_GAME") {
            // 방장이 시작했다 (멈췄던 방이면 저장된 지점에서 이어간다)
            stop();
            finish({ state: s, resume: resuming });
            return;
          }
          if (s.room.status === "CLOSED" || s.room.status === "EXPIRED") {
            stop();
            msg.textContent = "방이 닫혔어요.";
            home();
            return;
          }
          render();
        },
        (_e, n) => {
          note.className = "ek-msg";
          note.textContent = n >= 3 ? "서버와 연결이 불안정해요. 다시 연결하는 중…" : "";
        },
      );
    };

    void home();
  });
}

/** 문제 관문: 이번에 문제를 풀지 쉴지 고른다 */
export function showCoopChoice(info: { state: CoopState; notice?: string | undefined }): Promise<GateChoice> {
  return new Promise(resolve => {
    const { root, card } = open();
    const gate = info.state.gate;
    const partnerChoice = gate?.partnerChosen ? "chosen" : null;
    card.replaceChildren(
      el("div", { class: "ek-title", text: `🔒 ${info.state.room.floor}층 협동 관문` }),
      el("div", { class: "ek-sub", text: "이번 관문에서 누가 문제를 풀까요?" }),
    );
    const mult = el("div", { class: "cp-mult", text: "보상: 한 명이 풀면 ×1.0 · 두 명이 모두 맞히면 ×2.0" });
    const solve = el("button", { class: "go", text: "문제 풀기", attrs: { type: "button" } });
    const rest = el("button", { class: "ghost", text: "이번 문제 쉬기", attrs: { type: "button" } });
    const msg = el("div", { class: "ek-msg", text: info.notice ?? "" });
    const partner = el("div", {
      class: "ek-note",
      text: partnerChoice
        ? "파트너가 이미 선택했어요. (선택 내용은 둘 다 정하면 보여요)"
        : "파트너가 아직 선택하지 않았어요.",
    });
    card.append(mult, el("div", { class: "cp-choice" }, solve, rest), msg, partner);
    const pick = (c: GateChoice) => {
      const ok = canChoose(c, null);
      if (!ok.ok) {
        return;
      }
      closeOverlay(root, () => resolve(c));
    };
    solve.addEventListener("click", () => {
      mult.textContent = `예상 보상: ×${(previewMultiplier("solve", "solve") ?? 2).toFixed(1)} (파트너도 풀면) / ×1.0 (파트너가 쉬면)`;
      pick("solve");
    });
    rest.addEventListener("click", () => pick("rest"));
  });
}

/** 기다리는 동안 화면 아래에 보이는 안내. null 이면 지운다. */
export function showCoopWait(message: string | null): void {
  let box = document.getElementById(COOP_WAIT_ID);
  if (message === null) {
    box?.remove();
    return;
  }
  if (!box) {
    box = el("div", { attrs: { id: COOP_WAIT_ID, role: "status" } });
    const style = el("style", { text: CSS });
    box.appendChild(style);
    box.appendChild(el("span"));
    document.body.appendChild(box);
  }
  (box.lastElementChild as HTMLElement).textContent = message;
}
