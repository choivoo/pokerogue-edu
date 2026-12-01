/** 모든 화면 위(가운데 위)에 뜨는 이벤트 방송 막대: 줄 서서 하나씩, 6~10초(중요 예고 15~20초) 보여 주고 기록을 남긴다. */
import { SPEAKER } from "#app/edu/event/scenario";

const ID = "edu-event-overlay";
const HISTORY_MAX = 50;

export interface BroadcastItem {
  text: string;
  important: boolean;
  at: number;
}

const queue: BroadcastItem[] = [];
const history: BroadcastItem[] = [];
let showing = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** 글자 수에 따라 6~10초, 중요 예고는 15~20초 */
export function displayMs(text: string, important: boolean): number {
  const base = important ? 15000 : 6000;
  const span = important ? 5000 : 4000;
  return base + Math.min(span, Math.max(0, text.length - 12) * 150);
}

function el(): HTMLElement | undefined {
  if (typeof document === "undefined") {
    return;
  }
  let e = document.getElementById(ID);
  if (!e) {
    e = document.createElement("div");
    e.id = ID;
    e.setAttribute("role", "status");
    e.setAttribute("aria-live", "polite");
    e.style.cssText =
      "position:fixed;top:8px;left:50%;transform:translateX(-50%);max-width:min(92vw,760px);z-index:2147483600;pointer-events:none;"
      + "background:rgba(20,24,48,.94);border:3px solid #f8d030;border-radius:10px;padding:8px 16px;color:#fff;font:600 16px/1.35 sans-serif;"
      + "box-shadow:0 4px 18px #000a;text-align:center";
    document.body.appendChild(e);
  }
  return e;
}

function next(): void {
  const item = queue.shift();
  if (!item) {
    showing = false;
    document.getElementById(ID)?.remove();
    return;
  }
  showing = true;
  const e = el();
  if (e) {
    e.textContent = `${SPEAKER}: ${item.text}`;
    const tag = document.createElement("div");
    tag.textContent = "자동 방송";
    tag.style.cssText = "font:12px sans-serif;color:#b8c8f8;margin-top:2px";
    e.appendChild(tag);
  }
  timer = setTimeout(next, displayMs(item.text, item.important));
}

/** 방송 한 줄을 줄에 넣는다 */
export function enqueueBroadcast(text: string, important = false, now = Date.now()): void {
  const item = { text, important, at: now };
  queue.push(item);
  history.push(item);
  if (history.length > HISTORY_MAX) {
    history.shift();
  }
  if (!showing) {
    next();
  }
}

export const getBroadcastHistory = (): readonly BroadcastItem[] => history;
export const queuedCount = (): number => queue.length;

export function clearBroadcast(): void {
  queue.length = 0;
  history.length = 0;
  showing = false;
  if (timer) {
    clearTimeout(timer);
    timer = undefined;
  }
  if (typeof document !== "undefined") {
    document.getElementById(ID)?.remove();
  }
}
