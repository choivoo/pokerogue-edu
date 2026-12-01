/** 읽어 주기 (#69, #7): 브라우저의 음성 합성(speechSynthesis)으로 문제를 읽어 준다. 지원하지 않으면 아무것도 하지 않는다. */

/** 읽기 좋게 다듬는다: 빈칸 상자·줄바꿈·꾸밈 기호를 말로 바꾼다 */
export function speechText(raw: string): string {
  return raw
    .replace(/[□▢◻]/g, " 빈칸 ")
    .replace(/\[\d+단계\]/g, "")
    .replace(/[*_`#]/g, "")
    .replace(/\s*\n\s*/g, ". ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** 한글이 있으면 한국어, 아니면 영어로 읽는다 */
export function speechLang(text: string): "ko-KR" | "en-US" {
  return /[가-힣]/.test(text) ? "ko-KR" : "en-US";
}

export function canSpeak(): boolean {
  return (
    typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined"
  );
}

/** 읽기 시작했으면 true */
export function speak(raw: string, lang?: "ko-KR" | "en-US"): boolean {
  const text = speechText(raw);
  if (!text || !canSpeak()) {
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang ?? speechLang(text);
    u.rate = 0.9;
    window.speechSynthesis.speak(u);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeaking(): void {
  try {
    if (canSpeak()) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // 할 일 없음
  }
}
