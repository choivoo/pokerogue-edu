/** 내 기록 카드 (#131): 이름·학교 없이 아바타와 숫자만 담은 그림 파일을 만들어 자랑할 수 있다. */
export interface CardData {
  avatar: string;
  solved: number;
  perfectRate: number;
  bestFloor: number;
  streakDays: number;
  titles: number;
  bosses: number;
  dateText: string;
}

export const CARD_W = 640;
export const CARD_H = 360;

type Ctx = Pick<
  CanvasRenderingContext2D,
  "fillRect" | "fillText" | "beginPath" | "arc" | "fill" | "stroke" | "createLinearGradient" | "strokeRect"
> & { fillStyle: unknown; strokeStyle: unknown; lineWidth: number; font: string; textAlign: string };

/** 카드를 그린다(그리기 도구만 받아서 시험하기 쉽다) */
export function drawCard(ctx: Ctx, d: CardData): string[] {
  const lines = [
    `푼 문제 ${d.solved.toLocaleString()}개`,
    `한 번에 맞힌 비율 ${Math.round(d.perfectRate * 100)}%`,
    `가장 높이 오른 층 ${d.bestFloor}층`,
    `연속 학습 ${d.streakDays}일`,
    `칭호 ${d.titles}개 · 보스 ${d.bosses}마리`,
  ];
  const g = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  g.addColorStop(0, "#283048");
  g.addColorStop(1, "#4858a0");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.strokeStyle = "#f8d030";
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, CARD_W - 20, CARD_H - 20);
  ctx.fillStyle = "#f8d030";
  ctx.font = "bold 34px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("포케로그 국영수 · 내 기록 카드", 40, 60);
  ctx.font = "96px sans-serif";
  ctx.fillText(d.avatar, 40, 190);
  ctx.fillStyle = "#f8f8f8";
  ctx.font = "bold 30px sans-serif";
  lines.forEach((t, i) => ctx.fillText(t, 190, 110 + i * 44));
  ctx.fillStyle = "#b8c8f8";
  ctx.font = "20px sans-serif";
  ctx.fillText(d.dateText, 40, CARD_H - 30);
  return lines;
}

/** 그림 파일을 저장한다. 저장을 시작했으면 true */
export function saveCard(
  d: CardData,
  opts: { canvas?: HTMLCanvasElement; download?: (url: string, name: string) => void } = {},
): boolean {
  const canvas = opts.canvas ?? document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return false;
  }
  drawCard(ctx, d);
  const url = canvas.toDataURL("image/png");
  if (!url.startsWith("data:image/png")) {
    return false;
  }
  const download =
    opts.download
    ?? ((u, name) => {
      const a = document.createElement("a");
      a.href = u;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
  download(url, "pokerogue-edu-card.png");
  return true;
}
