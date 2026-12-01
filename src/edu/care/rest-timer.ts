/** 플레이 시간 제한·휴식 알림 (#57, #162): 접속한 지 N분이 지나면 화면 위에 쉬자는 알림을 띄운다. */
import { type TimeState, timeState } from "#app/edu/care/care";

const KEY = "pkr_edu_time_limit";
export const LIMIT_STEPS = [0, 30, 45, 60] as const;

export function loadLimit(): number {
  try {
    const n = Number(localStorage.getItem(KEY));
    return (LIMIT_STEPS as readonly number[]).includes(n) ? n : 0;
  } catch {
    return 0;
  }
}

export function saveLimit(min: number): void {
  try {
    localStorage.setItem(KEY, String(min));
  } catch {
    // 저장 못 하면 이번 접속 동안만
  }
}

export const nextLimit = (cur: number): number => LIMIT_STEPS.find(s => s > cur) ?? LIMIT_STEPS[0];

export const REST_OVERLAY_ID = "edu-rest-toast";

const MESSAGES: Record<Exclude<TimeState, "ok">, string> = {
  "rest-soon": "곧 쉬는 시간이에요. 5분 뒤에 눈과 손을 쉬어 주세요.",
  "rest-now": "정한 시간이 다 됐어요. 잠깐 쉬었다가 다시 해요!",
};

/** 화면 아래에 안내를 띄운다 (눌러서 닫기) */
export function showRestToast(state: Exclude<TimeState, "ok">): void {
  document.getElementById(REST_OVERLAY_ID)?.remove();
  const box = document.createElement("div");
  box.id = REST_OVERLAY_ID;
  box.setAttribute("role", "alert");
  box.textContent = `${state === "rest-now" ? "😴 " : "⏰ "}${MESSAGES[state]} (눌러서 닫기)`;
  box.style.cssText =
    "position:fixed;left:50%;bottom:4vh;transform:translateX(-50%);z-index:2147483100;max-width:92vw;padding:14px 20px;border-radius:12px;"
    + "background:#283048;color:#f8f8f8;border:4px solid #f8d030;font:600 20px/1.3 'Noto Sans KR','Malgun Gothic',sans-serif;cursor:pointer;text-align:center";
  box.addEventListener("click", () => box.remove());
  document.body.appendChild(box);
}

/** 1분마다 확인한다. 상태가 바뀔 때만 알린다. 멈추려면 돌려준 함수를 부른다. */
export function startRestTimer(
  opts: {
    limit?: () => number;
    notify?: (s: Exclude<TimeState, "ok">) => void;
    startedAt?: number;
    now?: () => number;
  } = {},
): () => void {
  const limit = opts.limit ?? loadLimit;
  const notify = opts.notify ?? showRestToast;
  const now = opts.now ?? Date.now;
  const start = opts.startedAt ?? now();
  let last: TimeState = "ok";
  const check = () => {
    const s = timeState((now() - start) / 60_000, limit());
    if (s !== last) {
      last = s;
      if (s !== "ok") {
        notify(s);
      }
    }
  };
  const id = setInterval(check, 60_000);
  return () => clearInterval(id);
}
