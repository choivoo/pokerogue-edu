/** 새 지역에 들어갈 때 뜨는 안내 카드 (게임을 멈추지 않는다) */
import { isZoneStart, zoneFor } from "#app/edu/world/zones";

export const ZONE_BANNER_ID = "edu-zone-banner";

export function showZoneBanner(floor: number): boolean {
  if (!isZoneStart(floor) || typeof document === "undefined") {
    return false;
  }
  const z = zoneFor(floor);
  document.getElementById(ZONE_BANNER_ID)?.remove();
  const box = document.createElement("div");
  box.id = ZONE_BANNER_ID;
  box.setAttribute("role", "status");
  const title = document.createElement("b");
  title.textContent = `${z.emoji} ${z.no}번 지역 — ${z.name}`;
  const text = document.createElement("div");
  text.textContent = `${floor}층부터 시작! ${z.tip} ${z.no * 25}층에서 ${z.boss.emoji} ${z.boss.name}가 기다려요. 보스 퀴즈에는 수수께끼와 「${z.theme.name}」 문제가 나와요.`;
  box.append(title, text);
  box.style.cssText =
    "position:fixed;left:50%;top:3vh;transform:translateX(-50%);z-index:2147483055;max-width:min(92vw,640px);padding:12px 18px;border-radius:12px;"
    + "background:#283048;color:#f8f8f8;border:4px solid #f8d030;font:600 18px/1.45 'Noto Sans KR','Malgun Gothic',sans-serif;cursor:pointer";
  box.addEventListener("click", () => box.remove());
  setTimeout(() => box.remove(), 10_000);
  document.body.appendChild(box);
  return true;
}
