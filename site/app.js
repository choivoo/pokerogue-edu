(() => {
  const $ = s => document.querySelector(s);
  window.addEventListener("load", () => setTimeout(() => $("#loader").classList.add("off"), 350));
  const nav = $("#nav");
  const onScroll = () => nav.classList.toggle("solid", scrollY > 40);
  onScroll(); addEventListener("scroll", onScroll, { passive: true });

  // 스크롤 등장
  const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && (e.target.classList.add("in"), io.unobserve(e.target))), { threshold: .12 });
  document.querySelectorAll(".card,.h,.feat,.mon,.explorer,.dl").forEach(el => { el.classList.add("reveal"); io.observe(el); });

  // 별/꽃잎 파티클
  const cv = $("#fx"), cx = cv.getContext("2d");
  let W, H, ps = [];
  const rs = () => { W = cv.width = cv.offsetWidth; H = cv.height = cv.offsetHeight; };
  rs(); addEventListener("resize", rs);
  for (let i = 0; i < 70; i++) ps.push({ x: Math.random(), y: Math.random(), r: Math.random() * 2 + .5, v: Math.random() * .0006 + .0002, t: Math.random() * 6 });
  const reduce = matchMedia("(prefers-reduced-motion:reduce)").matches;
  (function loop(t) {
    cx.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.y -= p.v; p.x += Math.sin(t / 1500 + p.t) * .0003; if (p.y < -.02) p.y = 1.02;
      cx.globalAlpha = .4 + .6 * Math.abs(Math.sin(t / 900 + p.t));
      cx.fillStyle = "#ffe9a8"; cx.beginPath(); cx.arc(p.x * W, p.y * H, p.r, 0, 7); cx.fill();
    }
    if (!reduce) requestAnimationFrame(loop);
  })(0);

  // 월드 캐러셀
  const BIOMES = [["plains","평원"],["forest","숲"],["cave","동굴"],["volcano","화산"],["beach","해변"],["desert","사막"],["snowy_forest","눈 덮인 숲"],["jungle","정글"],["lake","호수"],["mountain","산"],["meadow","초원"],["graveyard","묘지"],["temple","사원"],["space","우주"],["ruins","유적"],["sea","바다"],["swamp","늪"],["power_plant","발전소"],["abyss","심연"],["ice_cave","얼음 동굴"]];
  const MON = [25,1,4,7,133,94,448,149,6,9,3,150,249,384,282,151,39,143,131,196];
  const tabs = $("#biomeTabs");
  const pick = i => {
    const [k, n] = BIOMES[i];
    $("#stageBg").style.backgroundImage = `url(./media/biomes/${k}.png)`;
    $("#stageGr").style.backgroundImage = `url(./media/biomes/${k}.png)`;
    $("#stageMon").src = `./media/mons/${MON[i % MON.length]}.png`;
    $("#stageName").textContent = n;
    [...tabs.children].forEach((b, j) => b.classList.toggle("on", i === j));
    cur = i;
  };
  let cur = 0;
  BIOMES.forEach(([, n], i) => { const b = document.createElement("button"); b.textContent = n; b.onclick = () => { pick(i); clearInterval(auto); }; tabs.append(b); });
  pick(0);
  const auto = setInterval(() => pick((cur + 1) % BIOMES.length), 4500);

  // 특징 탭
  const FEAT = [
    ["./media/gate.png", "문제를 풀어야 다음 층", "층 사이에 문제 관문이 열려요. 내 학년·학기에 맞는 문제를 풀면 룰렛·보물 상자·보상 고르기가 열려요."],
    ["./media/reward.png", "735종 보상", "기술머신, 진화 아이템, 민트, 몬스터볼까지. 난이도가 높을수록 좋은 보상 확률이 올라가요."],
    ["./media/ranking.png", "우리 반·학년·학교 랭킹", "동의한 계정만 올라가고, 순위표에는 번호와 별명만 보여요."],
    ["./media/neis.png", "학교·반 맞추기", "학교는 이름으로 검색해서 고르고, 친구들과 똑같이 고르면 한 반으로 묶여요."]
  ];
  document.querySelectorAll("#featTabs button").forEach(b => b.onclick = () => {
    document.querySelectorAll("#featTabs button").forEach(x => x.classList.toggle("on", x === b));
    const f = FEAT[+b.dataset.i]; $("#featImg").src = f[0]; $("#featH").textContent = f[1]; $("#featP").textContent = f[2];
  });
  $("#featH").textContent = FEAT[0][1]; $("#featP").textContent = FEAT[0][2];

  // 포켓몬 그리드
  $("#monGrid").innerHTML = [25,1,4,7,133,94,448,149,6,9,3,150,249,384,282,151,39,143,131,196,197,244,658,700]
    .map(d => `<div class="mon"><img loading="lazy" alt="" src="./media/mons/${d}.png"></div>`).join("");

  // 단원 탐색기
  let U = null, subj = "math", grade = 1, term = 0;
  const g = $("#grade");
  for (let i = 1; i <= 6; i++) { const b = document.createElement("button"); b.textContent = i + "학년"; b.dataset.v = i; if (i === 1) b.className = "on"; g.append(b); }
  const render = () => {
    const list = U && U[subj] && U[subj][(grade - 1) * 2 + term] || [];
    $("#ulist").innerHTML = list.length ? list.map(u => `<li><b>${u.no}단원</b>${u.name}</li>`).join("") : "<li>준비 중이에요</li>";
  };
  const seg = (id, set) => document.querySelectorAll(id + " button").forEach(b => b.onclick = () => {
    document.querySelectorAll(id + " button").forEach(x => x.classList.toggle("on", x === b)); set(b.dataset.v); render();
  });
  seg("#subj", v => subj = v); seg("#grade", v => grade = +v); seg("#term", v => term = +v);
  fetch("./data/units.json").then(r => r.json()).then(j => { U = j; render(); }).catch(render);
})();
