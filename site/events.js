/** 학습 일정: events.json 의 해마다 돌아오는 날(월-일)을 오늘부터 가까운 순서로 보여 준다. 실패하면 아무것도 하지 않는다. */
(() => {
  const valid = (m, d) =>
    Number.isInteger(m)
    && Number.isInteger(d)
    && m >= 1
    && m <= 12
    && d >= 1
    && d <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  fetch("./data/events.json")
    .then(r => r.json())
    .then(list => {
      const host = document.querySelector("#news .wrap") || document.querySelector("#news");
      if (!host || !Array.isArray(list)) {
        return;
      }
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const items = list
        .map(e => {
          const m = /^(\d{2})-(\d{2})$/.exec(e && e.md);
          if (!m || typeof e.title !== "string" || !e.title.trim() || e.title.length > 80 || !valid(+m[1], +m[2])) {
            return null;
          }
          let when = new Date(today.getFullYear(), +m[1] - 1, +m[2]);
          if (when < today) {
            when = new Date(today.getFullYear() + 1, +m[1] - 1, +m[2]);
          }
          return { when, title: e.title.trim(), days: Math.round((when - today) / 86400000) };
        })
        .filter(Boolean)
        .sort((a, b) => a.when - b.when)
        .slice(0, 3);
      if (items.length === 0) {
        return;
      }
      const box = document.createElement("div");
      box.id = "events";
      const h = document.createElement("h3");
      h.textContent = "📅 다가오는 학습 일정";
      const ul = document.createElement("ul");
      for (const it of items) {
        const li = document.createElement("li");
        li.textContent = `${it.when.getMonth() + 1}월 ${it.when.getDate()}일 (${it.days === 0 ? "오늘" : `D-${it.days}`}) ${it.title}`;
        ul.append(li);
      }
      box.append(h, ul);
      host.append(box);
    })
    .catch(() => {});
})();
