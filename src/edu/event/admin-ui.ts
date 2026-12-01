/** 운영 콘솔(주소 끝에 ?eventadmin): 운영 계정으로 로그인했을 때만 동작한다 (판정은 서버가 계정 ID 로 한다). */
import { eventAdmin } from "#app/edu/server/extras-api";

const ID = "edu-event-admin";

const ACTIONS: [string, string, number][] = [
  ["비상 정지", "stop", 0],
  ["정지 해제", "resume", 0],
  ["이벤트 켜기", "enable", 0],
  ["이벤트 끄기", "disable", 0],
  ["60초 뒤 시험 시작", "schedule_test", 60],
  ["5분 뒤 시험 시작", "schedule_test", 300],
];

export function openEventAdmin(call: typeof eventAdmin = eventAdmin): HTMLElement | undefined {
  if (typeof document === "undefined") {
    return;
  }
  document.getElementById(ID)?.remove();
  const box = document.createElement("div");
  box.id = ID;
  box.style.cssText =
    "position:fixed;top:60px;right:10px;z-index:2147483601;background:#283048;color:#fff;border:3px solid #f8d030;border-radius:10px;padding:10px;font:14px sans-serif;max-width:260px";
  const title = document.createElement("div");
  title.textContent = "이벤트 운영 콘솔";
  title.style.cssText = "font-weight:700;margin-bottom:6px";
  const out = document.createElement("div");
  out.className = "out";
  out.style.cssText = "margin-top:6px;color:#b8c8f8;min-height:1.2em";
  box.append(title);
  for (const [label, action, arg] of ACTIONS) {
    const b = document.createElement("button");
    b.textContent = label;
    b.dataset.action = action;
    b.style.cssText = "display:block;width:100%;margin:3px 0;padding:6px";
    b.addEventListener("click", async () => {
      const r = await call(action, arg);
      out.textContent = r.ok
        ? `${label}: 완료`
        : `${label}: 실패(${r.data && "error" in r.data ? String((r.data as { error?: string }).error) : (r.error ?? "")})`;
    });
    box.append(b);
  }
  const close = document.createElement("button");
  close.textContent = "닫기";
  close.style.cssText = "display:block;width:100%;margin-top:6px;padding:6px";
  close.addEventListener("click", () => box.remove());
  box.append(close, out);
  document.body.appendChild(box);
  return box;
}
