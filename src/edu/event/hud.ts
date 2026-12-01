/** 이벤트 HUD: 진행 중에는 혜택과 남은 시간, 평소에는 다음 이벤트까지 남은 시간. 눌러서 숨길 수 있다. */
import type { EventState } from "#app/edu/server/extras-api";

const ID = "edu-event-hud";
const KEY = "pkr_edu_event_hud_hidden";

const pad = (n: number) => String(n).padStart(2, "0");

export function fmtRemain(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d}일 ${pad(h)}:${pad(m)}:${pad(s % 60)}` : `${pad(h)}:${pad(m)}:${pad(s % 60)}`;
}

/** HUD 문구 (순수 함수). 서버 상태가 없으면 아무것도 보이지 않는다 */
export function hudText(s: EventState | undefined, nowMs: number, fetchedAt: number): string {
  if (!s) {
    return "";
  }
  const drift = (nowMs - fetchedAt) / 1000;
  const serverNow = Date.parse(s.server_now) + drift * 1000;
  if (s.phase === "live") {
    const left = (Date.parse(s.ends_at) - serverNow) / 1000;
    const b = s.buffs;
    const parts = [
      b.exp && b.exp > 1 ? `경험치 ×${b.exp}` : "",
      b.money && b.money > 1 ? `머니 ×${b.money}` : "",
      b.learn && b.learn > 1 ? `학습 ×${b.learn}` : "",
      b.luck && b.luck > 1 ? `행운 ×${b.luck}` : "",
    ].filter(Boolean);
    return `🎉 어드민 어뷰즈 ${parts.join(" · ")} · 남은 ${fmtRemain(left)}`;
  }
  const until =
    (Date.parse(s.kind === "official" && s.phase !== "ended" ? s.starts_at : s.next_official) - serverNow) / 1000;
  return until > 0 ? `⏳ 다음 어드민 어뷰즈까지 ${fmtRemain(until)}` : "";
}

function hidden(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function renderHud(text: string): void {
  if (typeof document === "undefined") {
    return;
  }
  let e = document.getElementById(ID);
  if (!text || hidden()) {
    e?.remove();
    return;
  }
  if (!e) {
    e = document.createElement("div");
    e.id = ID;
    e.title = "누르면 숨깁니다";
    e.style.cssText =
      "position:fixed;left:6px;bottom:6px;z-index:2147483500;background:rgba(20,24,48,.85);color:#f8d030;border:2px solid #707890;"
      + "border-radius:8px;padding:3px 9px;font:600 12px sans-serif;cursor:pointer";
    e.addEventListener("click", () => {
      try {
        localStorage.setItem(KEY, "1");
      } catch {
        // 저장할 수 없으면 이번 화면에서만 숨긴다
      }
      e?.remove();
    });
    document.body.appendChild(e);
  }
  e.textContent = text;
}

export const removeHud = (): void => {
  document.getElementById(ID)?.remove();
};
