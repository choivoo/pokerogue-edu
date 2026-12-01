/** 층 요약 (#40): 문제 하나를 풀 때마다 어떤 유형을 얼마나 걸려 풀었고 무엇을 받았는지 작은 카드로 보여 준다. */
export interface FloorSummary {
  floor: number;
  kind: string;
  perfect: boolean;
  misses: number;
  seconds: number;
  points: number;
  streak: number;
  bonus: number;
}

export const SUMMARY_ID = "edu-floor-summary";

export function summaryText(s: FloorSummary): string {
  const result = s.perfect
    ? "한 번에 정답!"
    : s.misses > 0
      ? `${s.misses}번 틀렸지만 해냈어요`
      : "힌트를 쓰고 해냈어요";
  const extras = [s.streak >= 2 ? `🔥 ${s.streak}연속` : "", s.bonus > 0 ? `보너스 +${s.bonus}` : ""]
    .filter(Boolean)
    .join(" · ");
  return `${s.floor}층 요약 · ${s.kind} · ${result} · ${s.seconds}초 · 학습 포인트 +${s.points}${extras ? ` · ${extras}` : ""}`;
}

/** 화면 아래에 띄우고 6초 뒤 사라진다(눌러서 닫기). 게임을 멈추지 않는다. */
export function showFloorSummary(s: FloorSummary): HTMLElement | null {
  if (typeof document === "undefined") {
    return null;
  }
  document.getElementById(SUMMARY_ID)?.remove();
  const box = document.createElement("div");
  box.id = SUMMARY_ID;
  box.setAttribute("role", "status");
  box.textContent = summaryText(s);
  box.style.cssText =
    "position:fixed;left:50%;bottom:3vh;transform:translateX(-50%);z-index:2147483040;max-width:min(94vw,680px);padding:10px 16px;border-radius:10px;"
    + "background:#202840;color:#f8f8f8;border:3px solid #58d068;font:600 16px/1.4 'Noto Sans KR','Malgun Gothic',sans-serif;cursor:pointer";
  box.addEventListener("click", () => box.remove());
  setTimeout(() => box.remove(), 6000);
  document.body.appendChild(box);
  return box;
}
