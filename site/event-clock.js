/** 홈페이지: 다음 어드민 어뷰즈(매주 수요일 낮 12시, 한국 시간)까지 남은 시간. 서버 없이 공개된 규칙으로만 계산한다. */
(() => {
  const FIRST = Date.UTC(2026, 11, 2, 3, 0, 0);
  const WEEK = 7 * 24 * 3600 * 1000;
  const LEN = 80 * 60 * 1000;
  const next = now => {
    if (now < FIRST) {
      return FIRST;
    }
    const k = Math.floor((now - FIRST) / WEEK);
    const cur = FIRST + k * WEEK;
    return now < cur + LEN ? cur : cur + WEEK;
  };
  const pad = n => String(n).padStart(2, "0");
  const box = document.createElement("p");
  box.id = "event-clock";
  box.style.cssText = "text-align:center;padding:10px;color:#f8d030;font-weight:700";
  const host = document.querySelector("#news") || document.body;
  host.prepend(box);
  const tick = () => {
    const now = Date.now();
    const t = next(now);
    const live = now >= t && now < t + LEN;
    const s = Math.max(0, Math.floor((t - now) / 1000));
    box.textContent = live
      ? "🎉 지금 어드민 어뷰즈 진행 중!"
      : `⏳ 다음 어드민 어뷰즈까지 ${Math.floor(s / 86400)}일 ${pad(Math.floor((s % 86400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  };
  tick();
  setInterval(tick, 1000);
})();
