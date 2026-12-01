/**
 * 기능 플래그 (#176): 새 기능을 켜고 끌 수 있게 한다.
 * 우선순위: 주소의 `?flags=a,-b` → 이 브라우저에 저장한 값 → 기본값
 */
export const FLAG_DEFAULTS = {
  /** 오류 자동 수집(이 기기 안에만 모음) */
  errorCollector: true,
  /** 풀이 시간 이상 감지 */
  cheatDetection: true,
  /** 학습 데이터 백업·복구 */
  backup: true,
  /** 서버 요청 캐시 */
  requestCache: true,
  /** 접속 신호(관리자가 동시 접속자를 볼 수 있게 1분마다 서버에 알림) */
  presence: true,
  /** 어드민 어뷰즈 주간 이벤트 (서버에서 켜져 있을 때만 실제로 동작한다) */
  adminAbuse: true,
} as const;

export type FlagName = keyof typeof FLAG_DEFAULTS;

const KEY = "pkr_edu_flags";

function storage(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return;
  }
}

/** `a,-b` → { a: true, b: false } (모르는 이름은 무시) */
export function parseFlagList(text: string): Partial<Record<FlagName, boolean>> {
  const out: Partial<Record<FlagName, boolean>> = {};
  for (const raw of text.split(",")) {
    const t = raw.trim();
    if (!t) {
      continue;
    }
    const off = t.startsWith("-");
    const name = (off ? t.slice(1) : t) as FlagName;
    if (Object.hasOwn(FLAG_DEFAULTS, name)) {
      out[name] = !off;
    }
  }
  return out;
}

function stored(): Partial<Record<FlagName, boolean>> {
  try {
    const raw = storage()?.getItem(KEY);
    return raw ? parseFlagList(raw) : {};
  } catch {
    return {};
  }
}

export function isEnabled(name: FlagName, search = typeof location === "undefined" ? "" : location.search): boolean {
  const fromUrl = parseFlagList(new URLSearchParams(search).get("flags") ?? "");
  return fromUrl[name] ?? stored()[name] ?? FLAG_DEFAULTS[name];
}

/** 이 브라우저에 켜고 끈 상태를 저장한다 */
export function setStoredFlag(name: FlagName, on: boolean): void {
  const cur = stored();
  cur[name] = on;
  const text = Object.entries(cur)
    .map(([k, v]) => (v ? k : `-${k}`))
    .join(",");
  try {
    storage()?.setItem(KEY, text);
  } catch {
    // 저장 못 하면 이번 접속 동안만
  }
}
