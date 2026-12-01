/** 랜덤 퀴즈 위젯: quiz.json 에서 문제를 하나 뽑아 풀어 보게 한다. 실패하면 아무것도 하지 않는다. */
(() => {
  const ok = q =>
    q
    && typeof q.q === "string"
    && q.q.length <= 80
    && Array.isArray(q.c)
    && q.c.length === 4
    && q.c.every(c => typeof c === "string" && c.length > 0 && c.length <= 40)
    && new Set(q.c).size === 4
    && Number.isInteger(q.a)
    && q.a >= 0
    && q.a < 4;
  fetch("./data/quiz.json")
    .then(r => r.json())
    .then(all => {
      const bank = (Array.isArray(all) ? all : []).filter(ok);
      if (bank.length === 0) {
        return;
      }
      const sec = document.createElement("section");
      sec.id = "quiz";
      sec.className = "sec";
      sec.setAttribute("aria-live", "polite");
      const wrap = document.createElement("div");
      wrap.className = "wrap";
      sec.append(wrap);
      const anchor = document.querySelector("#faq");
      if (anchor && anchor.parentNode) {
        anchor.parentNode.insertBefore(sec, anchor);
      } else {
        document.body.append(sec);
      }
      let last = -1;
      const render = () => {
        let i = Math.floor(Math.random() * bank.length);
        if (bank.length > 1 && i === last) {
          i = (i + 1) % bank.length;
        }
        last = i;
        const q = bank[i];
        const h = document.createElement("h2");
        h.className = "h";
        const small = document.createElement("small");
        small.textContent = "QUIZ";
        h.append(small, "오늘의 퀴즈");
        const p = document.createElement("p");
        p.textContent = q.q;
        const row = document.createElement("div");
        row.className = "quiz-choices";
        const msg = document.createElement("p");
        msg.className = "quiz-msg";
        const next = document.createElement("button");
        next.type = "button";
        next.textContent = "다른 문제";
        next.addEventListener("click", render);
        let answered = false;
        q.c.forEach((c, n) => {
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = `${n + 1}. ${c}`;
          b.addEventListener("click", () => {
            if (answered) {
              return;
            }
            answered = true;
            b.classList.add(n === q.a ? "right" : "wrong");
            msg.textContent = n === q.a ? "✔ 정답이에요!" : `✖ 아쉬워요. 정답은 ${q.a + 1}번 「${q.c[q.a]}」예요.`;
          });
          row.append(b);
        });
        wrap.replaceChildren(h, p, row, msg, next);
      };
      render();
    })
    .catch(() => {});
})();
