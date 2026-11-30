const $ = id => document.getElementById(id);
$("startBtn").onclick = async () => { $("startBtn").textContent = "실행 중…"; await window.launcher.launch({ fullscreen: $("fs").checked }); };
window.launcher.onGameClosed(() => { $("startBtn").textContent = "▶ 게임 시작"; });
$("newsBtn").onclick = () => window.launcher.open("news");
$("updBtn").onclick = async () => {
  const r = await window.launcher.checkUpdate();
  $("status").textContent = !r.ok ? "업데이트 정보를 확인하지 못했어요" : r.newer ? `새 버전 ${r.latest} 이 있어요 (현재 ${r.current})` : "최신 버전이에요";
};
(async () => {
  const i = await window.launcher.info(); $("ver").textContent = `v${i.version} · ${i.platform}`;
  const ok = await window.launcher.ping();
  $("status").textContent = ok ? "● 서버 연결됨 — 게임 시작 가능" : "○ 인터넷에 연결되어 있지 않아요";
})();
