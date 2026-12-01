/** 접근성 설정 저장·적용 (#65, #168): 글자 크기와 고대비를 이 기기에 기억하고 화면에 바로 적용한다. */
import { type A11y, DEFAULT_A11Y, normalizeA11y, PALETTES, supportRule } from "#app/edu/care/care";

const KEY = "pkr_edu_a11y";

export function loadA11y(): A11y {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? normalizeA11y(JSON.parse(raw)) : DEFAULT_A11Y;
  } catch {
    return DEFAULT_A11Y;
  }
}

/** 화면 위에 뜨는 창(`--edu-font`, `edu-contrast`)에 반영한다 */
export function applyA11y(a: A11y, root: HTMLElement = document.documentElement): void {
  root.style.setProperty("--edu-font", String(a.fontScale));
  root.style.setProperty("--edu-touch", String(a.touchScale));
  const p = PALETTES[a.colorBlind];
  root.style.setProperty("--edu-good", p.good);
  root.style.setProperty("--edu-warn", p.warn);
  root.style.setProperty("--edu-bad", p.bad);
  root.style.setProperty("--edu-good-bg", p.goodBg);
  root.style.setProperty("--edu-bad-bg", p.badBg);
  root.classList.toggle("edu-contrast", a.highContrast);
  root.classList.toggle("edu-night", a.nightMode);
  root.classList.toggle("edu-junior", a.juniorMode);
  root.classList.toggle("edu-dyslexia", a.dyslexiaFont);
}

export function saveA11y(a: A11y): A11y {
  const n = normalizeA11y(a);
  try {
    localStorage.setItem(KEY, JSON.stringify(n));
  } catch {
    // 저장 못 하면 이번 접속 동안만
  }
  applyA11y(n);
  return n;
}

export const FONT_STEPS = [1, 1.25, 1.5, 2] as const;

export function nextFontScale(cur: number): number {
  return FONT_STEPS.find(s => s > cur + 1e-9) ?? FONT_STEPS[0];
}

/** 지금 설정(지원 모드)을 반영한 난이도 규칙 */
export function effectiveRule<R extends { timeLimit: number | null; maxMisses: number }>(rule: R): R {
  return supportRule(rule, loadA11y().supportMode);
}
