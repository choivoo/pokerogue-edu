/** 소식: news.json 이 올바르면 그 내용으로 바꾼다 (실패하면 HTML 에 적어 둔 소식을 그대로 둔다) */
(() => {
  const imgOk = v => typeof v === "string" && /^\.\/media\/[\w./-]+\.(png|jpg|webp)$/.test(v) && !v.includes("..");
  fetch("./data/news.json")
    .then(r => r.json())
    .then(j => {
      const box = document.querySelector("#news .news");
      const items = (Array.isArray(j.news) ? j.news : [])
        .filter(n => n && n.tag && n.title && n.text && imgOk(n.img))
        .slice(0, 6);
      if (!box || items.length === 0) {
        return;
      }
      box.textContent = "";
      for (const n of items) {
        const a = document.createElement("article");
        a.className = "card tilt";
        const im = document.createElement("img");
        im.src = n.img;
        im.alt = "";
        im.loading = "lazy";
        const d = document.createElement("div");
        const t = document.createElement("span");
        t.className = "tag";
        t.textContent = n.tag;
        const h = document.createElement("h3");
        h.textContent = n.title;
        const p = document.createElement("p");
        p.textContent = n.text;
        d.append(t, h, p);
        a.append(im, d);
        box.append(a);
      }
    })
    .catch(() => {});
})();
