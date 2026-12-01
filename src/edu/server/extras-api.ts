/** 추가 서버 기능(supabase/extras.sql) 호출: 계정 삭제 · 교사 권한 · 칭찬 문구. 서버가 없으면 모두 "서버 없음"으로 답한다. */
import { SESSION_ID_COOKIE_NAME } from "#app/constants";
import { BackendError, isBackendOnline, rpc } from "#app/edu/backend";
import type { BankItem } from "#app/edu/bank/csv";
import type { LearnerProfile } from "#app/edu/profile";
import type { RankRow } from "#app/edu/ranking";
import { getCookie } from "#utils/cookies";

export interface ApiResult<T = object> {
  ok: boolean;
  error?: string;
  data?: T;
}

const NO_SERVER: ApiResult = { ok: false, error: "no server" };

async function call<T extends object>(fn: string, args: Record<string, unknown>): Promise<ApiResult<T>> {
  if (!isBackendOnline()) {
    return NO_SERVER as ApiResult<T>;
  }
  const token = getCookie(SESSION_ID_COOKIE_NAME);
  if (!token) {
    return { ok: false, error: "session not found" };
  }
  try {
    const res = await rpc<{ ok: boolean; error?: string } & T>(fn, { p_token: token, ...args });
    return { ok: res.ok, ...(res.error ? { error: res.error } : {}), data: res };
  } catch (e) {
    if (e instanceof BackendError) {
      return { ok: false, error: "connection failed" };
    }
    throw e;
  }
}

/** 서버 계정과 랭킹·세이브를 모두 지운다 (비밀번호 확인) */
export const deleteAccount = (password: string) => call("edu_delete_account", { p_password: password });

export const teacherClasses = () =>
  call<{ classes: { school_code: string; grade: number; class_name: string }[] }>("edu_teacher_classes", {});

export const classReport = (p: LearnerProfile) =>
  call<{ rows: RankRow[] }>("edu_class_report", {
    p_school_code: p.school?.code ?? "",
    p_grade: p.grade,
    p_class_name: p.className.trim(),
  });

export const clearNickname = (uid: string) => call("edu_teacher_clear_nickname", { p_uid: uid });

export const sendPraise = (toUid: string, phrase: number) =>
  call("edu_send_praise", { p_to_uid: toUid, p_phrase: phrase });

export interface PraiseItem {
  phrase: number;
  at: string;
  nickname: string | null;
  student_no: number | null;
}
export const myPraise = () => call<{ items: PraiseItem[] }>("edu_my_praise", {});

export const isUuid = (s: string): boolean => /^[0-9a-f-]{36}$/.test(s);

/** 서버 오류 글을 학생이 읽기 쉬운 말로 */
export function praiseError(error: string | undefined): string {
  switch (error) {
    case "too many for this friend":
      return "한 친구에게는 하루 3번까지만 보낼 수 있어요.";
    case "too many today":
      return "오늘은 응원을 많이 보냈어요. 내일 또 보내요!";
    case "not in the same class":
      return "같은 반 친구에게만 보낼 수 있어요.";
    case "cannot send to yourself":
      return "나에게는 보낼 수 없어요.";
    case "no server":
      return "서버가 연결되어 있지 않아요.";
    case "session not found":
      return "로그인이 필요해요.";
    default:
      return "보내지 못했어요. 잠시 뒤에 다시 해 주세요.";
  }
}

/** 같은 학교의 이번 주 반별 점수 (로그인 없이 읽는 공개 집계) */
export interface WeeklyRow {
  grade: number;
  class_name: string;
  points: number;
  students: number;
  average: number;
}

export async function weeklyTotals(schoolCode: string): Promise<ApiResult<{ week: string; rows: WeeklyRow[] }>> {
  if (!isBackendOnline()) {
    return NO_SERVER as ApiResult<{ week: string; rows: WeeklyRow[] }>;
  }
  try {
    const res = await rpc<{ week: string; rows: WeeklyRow[] }>("edu_weekly_class_totals", {
      p_school_code: schoolCode,
    });
    return { ok: true, data: res };
  } catch (e) {
    if (e instanceof BackendError) {
      return { ok: false, error: "connection failed" };
    }
    throw e;
  }
}

/** 교사: 우리 반 문제 은행을 통째로 바꾼다 (빈 목록이면 비운다) */
export const bankPut = (p: LearnerProfile, items: readonly BankItem[]) =>
  call<{ count: number }>("edu_bank_put", {
    p_school_code: p.school?.code ?? "",
    p_grade: p.grade,
    p_class_name: p.className.trim(),
    p_items: items,
  });

/** 학생: 우리 반 문제 은행을 받는다 */
export const bankForMe = () => call<{ items: BankItem[] }>("edu_bank_for_me", {});

/** 교사: 우리 반 공지 올리기 / 학생: 받기(최근 5개) */
export const noticePost = (p: LearnerProfile, body: string) =>
  call("edu_notice_post", {
    p_school_code: p.school?.code ?? "",
    p_grade: p.grade,
    p_class_name: p.className.trim(),
    p_body: body,
  });
export interface Notice {
  body: string;
  at: string;
}
export const noticesForMe = () => call<{ items: Notice[] }>("edu_notice_for_me", {});

/** 월간 MVP: 반별 1등 학생(별명·번호) — 로그인 없이 읽는 공개 집계 */
export interface MvpRow {
  grade: number;
  class_name: string;
  points: number;
  nickname: string | null;
  student_no: number | null;
}
export async function monthMvp(schoolCode: string): Promise<ApiResult<{ month: string; rows: MvpRow[] }>> {
  if (!isBackendOnline()) {
    return NO_SERVER as ApiResult<{ month: string; rows: MvpRow[] }>;
  }
  try {
    return {
      ok: true,
      data: await rpc<{ month: string; rows: MvpRow[] }>("edu_month_mvp", { p_school_code: schoolCode }),
    };
  } catch (e) {
    if (e instanceof BackendError) {
      return { ok: false, error: "connection failed" };
    }
    throw e;
  }
}

/** 접속 신호: 로그인한 본인의 "지금 접속 중" 표시만 서버에 알린다 (관리자의 동시 접속 확인용) */
export const heartbeat = () => call("edu_heartbeat", {});

// #region 1.2.1 어드민 어뷰즈 이벤트 (supabase/event.sql)
export interface EventGift {
  id: string;
  open: boolean;
  open_sec: number;
  reward: string;
  amount: number;
}
export interface EventState {
  server_now: string;
  phase: "idle" | "pre" | "live" | "ended";
  kind: "official" | "test";
  run_key: string;
  theme: number;
  starts_at: string;
  ends_at: string;
  elapsed: number;
  next_official: string;
  buffs: { exp?: number; money?: number; learn?: number; luck?: number };
  gifts: EventGift[];
  claimed: string[];
  admin: boolean;
}
export const eventState = () => call<EventState>("edu_event_state", {});
export const eventClaim = (runKey: string, gift: string) =>
  call<{ already: boolean; reward: string; amount: number }>("edu_event_claim", { p_run_key: runKey, p_gift: gift });
export const eventAdmin = (action: string, arg = 0) =>
  call<{ run_id?: number }>("edu_event_admin", { p_action: action, p_arg: arg });
// #endregion
