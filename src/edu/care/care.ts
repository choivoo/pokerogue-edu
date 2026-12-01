/** 5단계 교사·보호자·접근성 규칙 (순수 계산). 화면·서버 연결은 아직이다. */

/** CSV 한 칸: 따옴표 감싸기 + 수식으로 읽히는 시작 글자(= + - @) 무력화 (#159) */
export function csvCell(v: string | number): string {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

export function toCsv(header: readonly string[], rows: readonly (readonly (string | number)[])[]): string {
  return [header, ...rows].map(r => r.map(csvCell).join(",")).join("\r\n");
}

/** 보호자 주간 리포트 글 (#56): 이름 없이 숫자만 */
export interface WeekSummary {
  solved: number;
  perfect: number;
  days: number;
  weakKinds: string[];
}

export function guardianReport(w: WeekSummary): string {
  const rate = w.solved ? Math.round((w.perfect / w.solved) * 100) : 0;
  const lines = [`이번 주 ${w.days}일 동안 ${w.solved}문제를 풀었어요.`, `한 번에 맞힌 비율은 ${rate}%예요.`];
  if (w.weakKinds.length > 0) {
    lines.push(`조금 더 연습하면 좋은 유형: ${w.weakKinds.join(", ")}`);
  }
  return lines.join("\n");
}

/** 플레이 시간 제한·휴식 알림 (#57, #162): limitMin 0 이면 제한 없음 */
export type TimeState = "ok" | "rest-soon" | "rest-now";
export function timeState(playedMin: number, limitMin: number): TimeState {
  if (limitMin <= 0) {
    return "ok";
  }
  return playedMin >= limitMin ? "rest-now" : playedMin >= limitMin - 5 ? "rest-soon" : "ok";
}

/** 접근성 설정 (#65, #68, #161, #169, #168) */
export interface A11y {
  fontScale: number;
  highContrast: boolean;
  dyslexiaFont: boolean;
  colorBlind: "none" | "protan" | "deutan" | "tritan";
  touchScale: number;
  nightMode: boolean;
  juniorMode: boolean;
  /** 문제를 자동으로 읽어 준다 */
  autoRead: boolean;
  /** 지원 모드: 제한 시간 없음 + 오답 허용 2번 더 */
  supportMode: boolean;
}

export const DEFAULT_A11Y: A11y = {
  fontScale: 1,
  highContrast: false,
  dyslexiaFont: false,
  colorBlind: "none",
  touchScale: 1,
  nightMode: false,
  juniorMode: false,
  autoRead: false,
  supportMode: false,
};

const clamp = (n: unknown, lo: number, hi: number, d: number): number =>
  typeof n === "number" && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;

/** 저장된 값을 안전하게 고친다 (저학년 모드는 글자·터치를 키운다) */
export function normalizeA11y(raw: unknown): A11y {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<A11y>;
  const cb = ["none", "protan", "deutan", "tritan"].includes(r.colorBlind as string)
    ? (r.colorBlind as A11y["colorBlind"])
    : "none";
  const junior = r.juniorMode === true;
  return {
    fontScale: Math.max(clamp(r.fontScale, 0.8, 2, 1), junior ? 1.25 : 0),
    highContrast: r.highContrast === true,
    dyslexiaFont: r.dyslexiaFont === true,
    colorBlind: cb,
    touchScale: Math.max(clamp(r.touchScale, 1, 2, 1), junior ? 1.5 : 0),
    nightMode: r.nightMode === true,
    juniorMode: junior,
    autoRead: r.autoRead === true,
    supportMode: r.supportMode === true,
  };
}

/** 교사용 안전 설정 (#61): 켜진 항목은 학생 화면에서 끈다 */
export interface SafetySettings {
  hideRanking: boolean;
  disableChat: boolean;
  disableStickers: boolean;
}

export function allowedFeatures(s: SafetySettings): { ranking: boolean; chat: boolean; stickers: boolean } {
  return { ranking: !s.hideRanking, chat: !s.disableChat, stickers: !s.disableStickers };
}

/** 숙제 모드 (#58): 지정한 단원·문제 수 중 얼마나 했는지 */
export function homeworkDone(
  solvedInUnit: number,
  target: number,
): { done: number; remaining: number; complete: boolean } {
  const done = Math.min(solvedInUnit, target);
  return { done, remaining: target - done, complete: done >= target };
}

/** 학급 코드 (#59): 혼동되는 글자를 뺀 8글자 */
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const makeClassCode = (rand: () => number = Math.random): string =>
  Array.from({ length: 8 }, () => CHARS[Math.floor(rand() * CHARS.length)]).join("");
export const isClassCode = (s: string): boolean => /^[A-HJ-NP-Z2-9]{8}$/.test(s);

/** 색약 모드 (#68): 빨강·초록을 구별하기 어려운 사람도 알아볼 수 있게 "맞음/주의/틀림" 색을 바꾼다 */
export interface Palette {
  good: string;
  warn: string;
  bad: string;
  goodBg: string;
  badBg: string;
}

export const PALETTES: Record<A11y["colorBlind"], Palette> = {
  none: { good: "#58d068", warn: "#e0a020", bad: "#e05848", goodBg: "#38a048", badBg: "#a04048" },
  // 빨강-초록 색약(적색약·녹색약): 초록 대신 파랑, 빨강 대신 주황
  protan: { good: "#4890e8", warn: "#f0d028", bad: "#e08820", goodBg: "#2868b8", badBg: "#b86818" },
  deutan: { good: "#4890e8", warn: "#f0d028", bad: "#e08820", goodBg: "#2868b8", badBg: "#b86818" },
  // 파랑-노랑 색약(청황색약): 초록과 자주
  tritan: { good: "#38b868", warn: "#e87898", bad: "#c83878", goodBg: "#288848", badBg: "#982858" },
};

export const COLORBLIND_NAMES: Record<A11y["colorBlind"], string> = {
  none: "사용 안 함",
  protan: "적색약",
  deutan: "녹색약",
  tritan: "청황색약",
};
const CB_ORDER = ["none", "protan", "deutan", "tritan"] as const;
export const nextColorBlind = (c: A11y["colorBlind"]): A11y["colorBlind"] =>
  CB_ORDER[(CB_ORDER.indexOf(c) + 1) % CB_ORDER.length];

/** 터치 영역 크기 (#169): 버튼 높이 배율 */
export const TOUCH_STEPS = [1, 1.25, 1.5, 2] as const;
export const nextTouchScale = (cur: number): number => TOUCH_STEPS.find(s => s > cur + 1e-9) ?? TOUCH_STEPS[0];

/** 지원 모드 (#162): 제한 시간을 없애고 오답을 2번 더 허용한다(오답 허용이 이미 많으면 그대로) */
export function supportRule<R extends { timeLimit: number | null; maxMisses: number }>(rule: R, on: boolean): R {
  return on ? { ...rule, timeLimit: null, maxMisses: rule.maxMisses + 2 } : rule;
}
