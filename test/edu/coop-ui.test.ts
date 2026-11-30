import { type CoopMember, type CoopState, coopApi } from "#app/edu/coop/coop-api";
import {
  COOP_OVERLAY_ID,
  COOP_WAIT_ID,
  coopUiHooks,
  HELP_LINES,
  showCoopChoice,
  showCoopMenu,
  showCoopWait,
} from "#app/edu/coop/coop-ui";
import { clearActiveProfile, DEFAULT_PROFILE, loadProfile, saveProfile } from "#app/edu/profile";
import { currentUsername } from "#phases/math-gate-phase";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const all = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(`#${COOP_OVERLAY_ID} ${s}`));
const btn = (text: string) => all("button").find(b => b.textContent?.trim().startsWith(text)) as HTMLButtonElement;
const text = () => document.getElementById(COOP_OVERLAY_ID)?.textContent ?? "";

const member = (seat: 1 | 2, over: Partial<CoopMember> = {}): CoopMember => ({
  seat,
  nickname: seat === 1 ? "별이" : "달이",
  ready: false,
  host: seat === 1,
  me: seat === 1,
  online: true,
  learning: {},
  ...over,
});
const room = (members: CoopMember[], status: "WAITING" | "IN_GAME" = "WAITING", rev = 1): CoopState => ({
  room: { id: "room-1", code: "ABC234", status, rev, floor: 1, version: "1.0.1" },
  members,
  gate: null,
});

describe("협동 화면", () => {
  beforeEach(() => {
    localStorage.clear();
    clearActiveProfile();
    saveProfile(currentUsername(), { ...DEFAULT_PROFILE, subject: "math", difficulty: "normal", nickname: "별이" });
  });
  afterEach(() => {
    document.getElementById(COOP_OVERLAY_ID)?.remove();
    document.getElementById(COOP_WAIT_ID)?.remove();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("메뉴: 방 만들기 · 코드 참가 · 이어하기 · 도움말 · 뒤로가기", () => {
    void showCoopMenu();
    for (const t of [
      "방 만들기",
      "코드로 참가하기",
      "진행 중인 협동 게임 이어하기",
      "협동 플레이 도움말",
      "뒤로가기",
    ]) {
      expect(btn(t), t).toBeTruthy();
    }
  });

  it("도움말에 규칙(×1.0 · ×2.0 · 최소 한 명)이 쉬운 말로 들어 있다", () => {
    void showCoopMenu();
    btn("협동 플레이 도움말").click();
    expect(HELP_LINES).toHaveLength(7);
    expect(text()).toContain("최소 한 명이 문제를 풀어야");
    expect(text()).toContain("×1.0");
    expect(text()).toContain("×2.0");
    expect(text()).toContain("기존 클래식 배틀과 같아요");
  });

  it("코드 참가: 모양이 틀리면 서버를 부르지 않고 안내한다", async () => {
    const join = vi.spyOn(coopApi, "join");
    void showCoopMenu();
    btn("코드로 참가하기").click();
    await vi.waitFor(() => expect(all("input").length).toBeGreaterThan(0));
    const input = all("input")[0] as HTMLInputElement;
    input.value = "ABC1O0";
    btn("참가").click();
    expect(join).not.toHaveBeenCalled();
    expect(text()).toContain("6글자");
  });

  it("코드 참가: 가득 찬 방은 쉬운 한국어로 안내한다", async () => {
    vi.spyOn(coopApi, "join").mockRejectedValue(Object.assign(new Error("room full"), { code: "room full" }));
    void showCoopMenu();
    btn("코드로 참가하기").click();
    await vi.waitFor(() => expect(all("input").length).toBeGreaterThan(0));
    (all("input")[0] as HTMLInputElement).value = " abc 234 ";
    btn("참가").click();
    await vi.waitFor(() => expect(text()).toContain("이미 두 명이 들어와 있는 방"));
    expect(coopApi.join).toHaveBeenCalledWith("ABC234", expect.any(String));
  });

  it("방 만들기: 대기실에 코드와 두 자리가 보이고, 친구가 없으면 시작할 수 없다", async () => {
    vi.spyOn(coopApi, "create").mockResolvedValue(room([member(1)]));
    vi.spyOn(coopApi, "state").mockResolvedValue(room([member(1)]));
    void showCoopMenu();
    btn("방 만들기").click();
    await vi.waitFor(() => expect(text()).toContain("ABC234"));
    expect(text()).toContain("친구를 기다리는 중");
    expect(text()).toContain("방장");
    expect(btn("게임 시작").disabled).toBe(true);
  });

  it("두 명이 모두 준비해야 방장이 시작할 수 있고, 시작하면 결과를 돌려준다", async () => {
    const states = [room([member(1), member(2)]), room([member(1, { ready: true }), member(2)], "WAITING", 2)];
    vi.spyOn(coopApi, "create").mockResolvedValue(states[0]);
    vi.spyOn(coopApi, "state").mockResolvedValue(states[0]);
    const ready = vi.spyOn(coopApi, "ready").mockResolvedValue(states[1]);
    const done = showCoopMenu();
    btn("방 만들기").click();
    await vi.waitFor(() => expect(text()).toContain("달이"));
    expect(btn("게임 시작").disabled).toBe(true);
    btn("준비 완료").click();
    await vi.waitFor(() =>
      expect(ready).toHaveBeenCalledWith("room-1", true, { subject: "math", difficulty: "normal" }),
    );
    // 상대도 준비 완료
    const both = room([member(1, { ready: true }), member(2, { ready: true })], "WAITING", 3);
    vi.spyOn(coopApi, "state").mockResolvedValue(both);
    await vi.waitFor(() => expect(btn("게임 시작").disabled).toBe(false), { timeout: 3000 });
    vi.spyOn(coopApi, "start").mockResolvedValue(room(both.members, "IN_GAME", 4));
    btn("게임 시작").click();
    const result = await done;
    expect(result.started?.state.room.status).toBe("IN_GAME");
  });

  it("학습 설정이 없으면 방 만들기 전에 설정 창이 뜬다 (협동만 시작해도 설정할 수 있다)", async () => {
    localStorage.clear();
    const setup = vi.spyOn(coopUiHooks, "setup").mockResolvedValue({
      ...DEFAULT_PROFILE,
      subject: "eng",
      difficulty: "hard",
      nickname: "별이",
    });
    const create = vi.spyOn(coopApi, "create").mockResolvedValue(room([member(1)]));
    vi.spyOn(coopApi, "state").mockResolvedValue(room([member(1)]));
    void showCoopMenu();
    btn("방 만들기").click();
    await vi.waitFor(() => expect(create).toHaveBeenCalled());
    expect(setup).toHaveBeenCalledTimes(1);
    expect(setup.mock.calls[0][0]).toMatchObject({ title: "협동 · 학습 설정", allowCancel: true });
    // 저장된 설정이 이후 준비 완료에 쓰인다
    expect(loadProfile(currentUsername())?.subject).toBe("eng");
  });

  it("설정 창에서 취소하면 방을 만들지 않는다", async () => {
    localStorage.clear();
    vi.spyOn(coopUiHooks, "setup").mockResolvedValue(null);
    const create = vi.spyOn(coopApi, "create");
    void showCoopMenu();
    btn("방 만들기").click();
    await new Promise(r => setTimeout(r, 20));
    expect(create).not.toHaveBeenCalled();
    expect(btn("방 만들기")).toBeTruthy(); // 메뉴에 그대로 남아 있다
  });

  it("이미 학습 설정이 있으면 설정 창을 또 띄우지 않는다", async () => {
    const setup = vi.spyOn(coopUiHooks, "setup");
    vi.spyOn(coopApi, "create").mockResolvedValue(room([member(1)]));
    vi.spyOn(coopApi, "state").mockResolvedValue(room([member(1)]));
    void showCoopMenu();
    btn("방 만들기").click();
    await vi.waitFor(() => expect(text()).toContain("ABC234"));
    expect(setup).not.toHaveBeenCalled();
  });

  it("코드로 참가하기도 설정이 없으면 먼저 설정 창이 뜬다", async () => {
    localStorage.clear();
    const setup = vi
      .spyOn(coopUiHooks, "setup")
      .mockResolvedValue({ ...DEFAULT_PROFILE, subject: "kor", nickname: "달이" });
    void showCoopMenu();
    btn("코드로 참가하기").click();
    await vi.waitFor(() => expect(all("input").length).toBeGreaterThan(0)); // 코드 입력 화면이 열린다
    expect(setup).toHaveBeenCalledTimes(1);
  });

  it("대기실에 '학습 설정' 버튼이 있고, 준비한 뒤에 바꾸면 바뀐 설정을 다시 알린다", async () => {
    vi.spyOn(coopApi, "create").mockResolvedValue(room([member(1, { ready: true })]));
    vi.spyOn(coopApi, "state").mockResolvedValue(room([member(1, { ready: true })]));
    const ready = vi.spyOn(coopApi, "ready").mockResolvedValue(room([member(1, { ready: true })]));
    vi.spyOn(coopUiHooks, "setup").mockResolvedValue({
      ...DEFAULT_PROFILE,
      subject: "kor",
      difficulty: "extreme",
      nickname: "별이",
    });
    void showCoopMenu();
    btn("방 만들기").click();
    await vi.waitFor(() => expect(btn("학습 설정")).toBeTruthy());
    btn("학습 설정").click();
    await vi.waitFor(() =>
      expect(ready).toHaveBeenCalledWith("room-1", true, { subject: "kor", difficulty: "extreme" }),
    );
  });

  it("준비 완료: 설정 창을 닫으면 준비하지 않고 안내한다", async () => {
    vi.spyOn(coopApi, "create").mockResolvedValue(room([member(1)]));
    vi.spyOn(coopApi, "state").mockResolvedValue(room([member(1)]));
    const ready = vi.spyOn(coopApi, "ready");
    void showCoopMenu();
    btn("방 만들기").click();
    await vi.waitFor(() => expect(text()).toContain("ABC234"));
    localStorage.clear(); // 방에 들어온 뒤 설정이 사라진 경우
    vi.spyOn(coopUiHooks, "setup").mockResolvedValue(null);
    btn("준비 완료").click();
    await vi.waitFor(() => expect(text()).toContain("학습 설정"));
    expect(ready).not.toHaveBeenCalled();
  });

  it("서버에 연결하지 못하면 알려 준다", async () => {
    vi.spyOn(coopApi, "create").mockRejectedValue(new Error("network"));
    void showCoopMenu();
    btn("방 만들기").click();
    await vi.waitFor(() => expect(text()).toContain("협동 서버에 연결하지 못했어요"));
  });

  it("관문 선택: 문제 풀기를 누르면 'solve' 를 돌려준다", async () => {
    const st = room([member(1), member(2)], "IN_GAME");
    st.gate = {
      id: "g",
      floor: 1,
      status: "CHOOSING",
      multiplier: null,
      myChoice: null,
      partnerChosen: false,
      partnerChoice: null,
      mySeed: null,
      mySolved: false,
      partnerSolved: false,
      myClaimed: false,
      partnerClaimed: false,
    };
    const p = showCoopChoice({ state: st });
    expect(text()).toContain("이번 관문에서 누가 문제를 풀까요?");
    expect(text()).toContain("×1.0");
    expect(text()).toContain("×2.0");
    btn("문제 풀기").click();
    await expect(p).resolves.toBe("solve");
  });

  it("관문 선택: 서버가 쉬기를 거부한 뒤에는 안내가 보인다", () => {
    const st = room([member(1), member(2)], "IN_GAME");
    st.gate = {
      id: "g",
      floor: 1,
      status: "CHOOSING",
      multiplier: null,
      myChoice: null,
      partnerChosen: true,
      partnerChoice: null,
      mySeed: null,
      mySolved: false,
      partnerSolved: false,
      myClaimed: false,
      partnerClaimed: false,
    };
    void showCoopChoice({ state: st, notice: "다음 층으로 가려면 최소 한 명의 플레이어가 문제를 풀어야 합니다." });
    expect(text()).toContain("최소 한 명");
    expect(text()).toContain("파트너가 이미 선택했어요");
  });

  it("기다림 안내는 보였다가 지워진다", () => {
    showCoopWait("파트너가 문제를 풀고 있어요.");
    expect(document.getElementById(COOP_WAIT_ID)?.textContent).toContain("파트너가 문제를 풀고 있어요.");
    showCoopWait("정답입니다!");
    expect(document.querySelectorAll(`#${COOP_WAIT_ID}`)).toHaveLength(1);
    showCoopWait(null);
    expect(document.getElementById(COOP_WAIT_ID)).toBeNull();
  });
});
