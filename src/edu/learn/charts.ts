/** 리포트 그래프 (#2, #151, #152): 외부 라이브러리 없이 SVG 로 그린다. 값은 모두 숫자로만 받아 글자 주입이 없다. */

import type { KindStat } from "#app/edu/learn/analysis";
import type { Attempt } from "#app/edu/learn/history";

const NS = "http://www.w3.org/2000/svg";

function svg(w: number, h: number, label: string): SVGSVGElement {
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", `0 0 ${w} ${h}`);
  s.setAttribute("role", "img");
  s.setAttribute("aria-label", label);
  s.style.width = "100%";
  s.style.height = "auto";
  return s;
}

function node<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
  text?: string,
): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    e.setAttribute(k, String(v));
  }
  if (text !== undefined) {
    e.textContent = text;
  }
  return e;
}

/** 'YYYY-MM-DD' (이 기기의 날짜) */
const dayKey = (t: number): string => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** 최근 `days` 일의 날짜별 풀이 수와 한 번에 맞힌 수 (오래된 날 → 오늘) */
export function dailyCounts(
  list: readonly Attempt[],
  now: number,
  days = 14,
): { day: string; solved: number; perfect: number }[] {
  const out: { day: string; solved: number; perfect: number }[] = [];
  const byDay = new Map<string, { solved: number; perfect: number }>();
  for (const a of list) {
    const k = dayKey(a.at);
    const c = byDay.get(k) ?? { solved: 0, perfect: 0 };
    c.solved++;
    c.perfect += a.perfect ? 1 : 0;
    byDay.set(k, c);
  }
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const k = dayKey(d.getTime());
    out.push({ day: k, ...(byDay.get(k) ?? { solved: 0, perfect: 0 }) });
  }
  return out;
}

/** 성장 막대그래프: 날짜별 푼 문제(연한 막대) 위에 한 번에 맞힌 문제(진한 막대) */
export function growthChart(list: readonly Attempt[], now: number, days = 14): SVGSVGElement {
  const data = dailyCounts(list, now, days);
  const W = 560;
  const H = 150;
  const max = Math.max(1, ...data.map(d => d.solved));
  const s = svg(W, H, `최근 ${days}일 풀이 그래프`);
  const bw = (W - 20) / data.length;
  data.forEach((d, i) => {
    const x = 10 + i * bw;
    const hAll = (d.solved / max) * (H - 40);
    const hOk = (d.perfect / max) * (H - 40);
    s.append(node("rect", { x: x + 3, y: H - 22 - hAll, width: bw - 6, height: hAll, fill: "#6878a8", rx: 3 }));
    s.append(node("rect", { x: x + 3, y: H - 22 - hOk, width: bw - 6, height: hOk, fill: "#58d068", rx: 3 }));
    if (i % 2 === (days - 1) % 2) {
      s.append(
        node(
          "text",
          { x: x + bw / 2, y: H - 6, "text-anchor": "middle", "font-size": 11, fill: "#b8c8f8" },
          d.day.slice(5),
        ),
      );
    }
  });
  return s;
}

/** 유형별 한 번에 맞힌 비율 가로 막대 (낮은 순 최대 6개) */
export function kindChart(stats: readonly KindStat[], limit = 6): SVGSVGElement {
  const rows = [...stats].sort((a, b) => a.perfectRate - b.perfectRate).slice(0, limit);
  const rowH = 26;
  const W = 560;
  const s = svg(W, Math.max(30, rows.length * rowH + 10), "유형별 정답률 그래프");
  rows.forEach((r, i) => {
    const y = 6 + i * rowH;
    s.append(node("text", { x: 4, y: y + 15, "font-size": 13, fill: "#f8f8f8" }, r.kind.slice(0, 16)));
    s.append(node("rect", { x: 150, y, width: 330, height: 18, fill: "#303858", rx: 4 }));
    s.append(
      node("rect", {
        x: 150,
        y,
        width: Math.round(330 * r.perfectRate),
        height: 18,
        fill: r.perfectRate < 0.7 ? "#e0a020" : "#58d068",
        rx: 4,
      }),
    );
    s.append(
      node(
        "text",
        { x: 490, y: y + 14, "font-size": 12, fill: "#b8c8f8" },
        `${Math.round(r.perfectRate * 100)}% (${r.tries})`,
      ),
    );
  });
  return s;
}
