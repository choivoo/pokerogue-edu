/** 그림 문제(#106)용 그림: 막대그래프 · 도형 세기 · 시계. 값은 숫자와 정해진 글자만 받아 SVG 로 그린다(글자 주입 없음). */
export type Figure =
  | { kind: "bar"; labels: string[]; values: number[]; max: number }
  | { kind: "shapes"; items: ("circle" | "square" | "triangle")[] }
  | { kind: "clock"; hour: number; minute: number };

const NS = "http://www.w3.org/2000/svg";
const node = (tag: string, attrs: Record<string, string | number>, text?: string): SVGElement => {
  const e = document.createElementNS(NS, tag) as SVGElement;
  for (const [k, v] of Object.entries(attrs)) {
    e.setAttribute(k, String(v));
  }
  if (text !== undefined) {
    e.textContent = text;
  }
  return e;
};

export function figureLabel(f: Figure): string {
  switch (f.kind) {
    case "bar":
      return `막대그래프: ${f.labels.map((l, i) => `${l} ${f.values[i]}`).join(", ")}`;
    case "shapes":
      return `도형 ${f.items.length}개`;
    case "clock":
      return `시계 ${f.hour}시 ${f.minute}분`;
  }
}

export function drawFigure(f: Figure): SVGSVGElement {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", figureLabel(f));
  svg.style.maxWidth = "100%";
  if (f.kind === "bar") {
    const W = 360;
    const H = 170;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.append(
      node("line", { x1: 30, y1: 10, x2: 30, y2: 140, stroke: "#303040", "stroke-width": 2 }),
      node("line", { x1: 30, y1: 140, x2: W - 10, y2: 140, stroke: "#303040", "stroke-width": 2 }),
    );
    for (let g = 0; g <= f.max; g += Math.max(1, Math.ceil(f.max / 5))) {
      const y = 140 - (g / f.max) * 120;
      svg.append(
        node("line", { x1: 30, y1: y, x2: W - 10, y2: y, stroke: "#d0d0d8", "stroke-width": 1 }),
        node("text", { x: 26, y: y + 4, "text-anchor": "end", "font-size": 11, fill: "#303040" }, String(g)),
      );
    }
    const bw = (W - 50) / f.values.length;
    f.values.forEach((v, i) => {
      const h = (v / f.max) * 120;
      svg.append(
        node("rect", {
          x: 40 + i * bw,
          y: 140 - h,
          width: bw - 14,
          height: h,
          fill: ["#e05848", "#4890e0", "#48b060", "#e0a030", "#9060c0"][i % 5],
          rx: 3,
        }),
        node(
          "text",
          { x: 40 + i * bw + (bw - 14) / 2, y: 158, "text-anchor": "middle", "font-size": 12, fill: "#303040" },
          f.labels[i],
        ),
      );
    });
  } else if (f.kind === "shapes") {
    const n = f.items.length;
    const per = Math.min(n, 6);
    const rows = Math.ceil(n / per);
    svg.setAttribute("viewBox", `0 0 ${per * 56 + 10} ${rows * 56 + 10}`);
    f.items.forEach((s, i) => {
      const cx = 33 + (i % per) * 56;
      const cy = 33 + Math.floor(i / per) * 56;
      if (s === "circle") {
        svg.append(node("circle", { cx, cy, r: 20, fill: "#4890e0" }));
      } else if (s === "square") {
        svg.append(node("rect", { x: cx - 19, y: cy - 19, width: 38, height: 38, fill: "#e05848" }));
      } else {
        svg.append(
          node("polygon", { points: `${cx},${cy - 22} ${cx - 22},${cy + 18} ${cx + 22},${cy + 18}`, fill: "#48b060" }),
        );
      }
    });
  } else {
    svg.setAttribute("viewBox", "0 0 200 200");
    svg.append(node("circle", { cx: 100, cy: 100, r: 92, fill: "#f8f8f8", stroke: "#303040", "stroke-width": 5 }));
    for (let h = 1; h <= 12; h++) {
      const a = (h * 30 * Math.PI) / 180;
      svg.append(
        node(
          "text",
          {
            x: 100 + 74 * Math.sin(a),
            y: 100 - 74 * Math.cos(a) + 6,
            "text-anchor": "middle",
            "font-size": 18,
            "font-weight": "bold",
            fill: "#303040",
          },
          String(h),
        ),
      );
    }
    const hourA = (((f.hour % 12) + f.minute / 60) * 30 * Math.PI) / 180;
    const minA = (f.minute * 6 * Math.PI) / 180;
    svg.append(
      node("line", {
        x1: 100,
        y1: 100,
        x2: 100 + 44 * Math.sin(hourA),
        y2: 100 - 44 * Math.cos(hourA),
        stroke: "#303040",
        "stroke-width": 7,
        "stroke-linecap": "round",
      }),
      node("line", {
        x1: 100,
        y1: 100,
        x2: 100 + 66 * Math.sin(minA),
        y2: 100 - 66 * Math.cos(minA),
        stroke: "#e05848",
        "stroke-width": 4,
        "stroke-linecap": "round",
      }),
      node("circle", { cx: 100, cy: 100, r: 5, fill: "#303040" }),
    );
  }
  return svg;
}
