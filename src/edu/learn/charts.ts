/** 리포트 그래프 (#2, #151, #152): 외부 라이브러리 없이 SVG 로 그린다. 값은 모두 숫자로만 받아 글자 주입이 없다. */

import type { KindStat } from "#app/edu/learn/analysis";
import type { Attempt } from "#app/edu/learn/history";
import type { HeatCell, HourStat } from "#app/edu/tools/analytics";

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
    const ok = node("rect", { x: x + 3, y: H - 22 - hOk, width: bw - 6, height: hOk, fill: "#58d068", rx: 3 });
    ok.style.fill = "var(--edu-good,#58d068)";
    s.append(ok);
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
    const weak = r.perfectRate < 0.7;
    const barRect = node("rect", {
      x: 150,
      y,
      width: Math.round(330 * r.perfectRate),
      height: 18,
      fill: weak ? "#e0a020" : "#58d068",
      rx: 4,
    });
    // 색약 모드: 색은 설정에서 바뀌는 변수로, 모양(막대 길이)과 숫자도 함께 보여 준다
    barRect.style.fill = weak ? "var(--edu-warn,#e0a020)" : "var(--edu-good,#58d068)";
    s.append(barRect);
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

/** 학습 히트맵 (#151): 주(세로 줄) × 요일(가로 줄)로 하루 푼 문제 수를 색의 진하기로 보여 준다 */
export function heatmapChart(data: readonly (readonly HeatCell[])[]): SVGSVGElement {
  const cell = 18;
  const gap = 4;
  const s = svg(data.length * (cell + gap) + 30, 7 * (cell + gap) + 10, "학습 히트맵");
  const shade = ["#303858", "#3c6a48", "#48985c", "#58c070", "#88f0a0"];
  data.forEach((col, w) => {
    col.forEach((c, d) => {
      const r = node("rect", {
        x: 28 + w * (cell + gap),
        y: 4 + d * (cell + gap),
        width: cell,
        height: cell,
        rx: 3,
        fill: shade[c.level],
      });
      r.appendChild(node("title", {}, `${c.day}: ${c.count}문제`));
      s.append(r);
    });
  });
  ["월", "화", "수", "목", "금", "토", "일"].forEach((t, i) =>
    s.append(node("text", { x: 2, y: 4 + i * (cell + gap) + 14, "font-size": 11, fill: "#b8c8f8" }, t)),
  );
  return s;
}

/** 시간대별 풀이 수 막대 (정답률이 높은 시간대는 초록) */
export function hourChart(stats: readonly HourStat[]): SVGSVGElement {
  const W = 560;
  const H = 120;
  const max = Math.max(1, ...stats.map(h => h.tries));
  const s = svg(W, H, "시간대별 풀이 그래프");
  const bw = (W - 20) / 24;
  stats.forEach(h => {
    const ht = (h.tries / max) * 80;
    const good = h.tries >= 5 && h.perfectRate >= 0.8;
    const hb = node("rect", {
      x: 10 + h.hour * bw + 2,
      y: 90 - ht,
      width: bw - 4,
      height: ht,
      fill: good ? "#58d068" : "#6878a8",
      rx: 2,
    });
    if (good) {
      hb.style.fill = "var(--edu-good,#58d068)";
    }
    s.append(hb);
    if (h.hour % 3 === 0) {
      s.append(
        node(
          "text",
          { x: 10 + h.hour * bw + bw / 2, y: 108, "text-anchor": "middle", "font-size": 11, fill: "#b8c8f8" },
          `${h.hour}시`,
        ),
      );
    }
  });
  return s;
}
