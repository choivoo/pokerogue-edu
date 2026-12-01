/**
 * 오류 수집 (#94): 오류를 이 기기 안에 최근 30개만 모은다. 서버로 보내지 않는다.
 * 개인정보(이메일·긴 토큰·주소 속 계정·학교/반/번호 말투)는 지우고 저장한다.
 * `?diag` 점검 화면에서 복사해서 개발자에게 보낼 수 있다.
 */
export interface CollectedError {
  at: number;
  message: string;
  stack: string;
}

const MAX = 30;
const buffer: CollectedError[] = [];

/** 개인정보처럼 보이는 글자를 가린다 */
export function scrub(text: string): string {
  return String(text)
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[이메일]")
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[토큰]")
    .replace(/\b(sb_(?:publishable|secret)_)[\w-]+/g, "$1[키]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[긴값]")
    .replace(/\d{1,2}\s*학년\s*\d{1,2}\s*반(\s*\d{1,2}\s*번)?/g, "[학급]")
    .replace(/[가-힣A-Za-z0-9]{2,}\s*초등학교/g, "[학교]")
    .replace(/([?&](?:token|key|apikey|username|user|name)=)[^&\s]*/gi, "$1[가림]");
}

export function recordError(err: unknown, now = Date.now()): CollectedError {
  const e = err instanceof Error ? err : new Error(typeof err === "string" ? err : "알 수 없는 오류");
  const item: CollectedError = {
    at: now,
    message: scrub(e.message).slice(0, 300),
    stack: scrub(e.stack ?? "")
      .split("\n")
      .slice(0, 6)
      .join("\n"),
  };
  buffer.push(item);
  if (buffer.length > MAX) {
    buffer.shift();
  }
  return item;
}

export function getCollectedErrors(): readonly CollectedError[] {
  return buffer;
}

export function clearCollectedErrors(): void {
  buffer.length = 0;
}

/** 복사해서 보낼 수 있는 글 */
export function errorReportText(): string {
  if (buffer.length === 0) {
    return "수집된 오류 없음";
  }
  return buffer.map(e => `[${new Date(e.at).toISOString()}] ${e.message}\n${e.stack}`).join("\n---\n");
}

/** 전역 오류를 모으기 시작한다 (이미 시작했으면 다시 하지 않는다) */
let installed = false;
export function installErrorCollector(
  target: Pick<Window, "addEventListener"> | undefined = globalThis.window,
): boolean {
  if (installed || !target) {
    return false;
  }
  installed = true;
  target.addEventListener("error", ev => recordError((ev as ErrorEvent).error ?? (ev as ErrorEvent).message));
  target.addEventListener("unhandledrejection", ev => recordError((ev as PromiseRejectionEvent).reason));
  return true;
}
