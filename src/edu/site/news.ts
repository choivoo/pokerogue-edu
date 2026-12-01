/** 사이트 소식·이벤트 JSON 검사 (#92, #91, #78): 잘못된 항목은 걸러서 사이트가 깨지지 않게 한다. */
export interface NewsItem {
  tag: string;
  title: string;
  text: string;
  img: string;
}
export interface EventItem {
  /** YYYY-MM-DD */
  date: string;
  title: string;
}

const str = (v: unknown, max: number): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max;
/** 사이트 안의 이미지 경로만 허용 (외부 주소·스크립트 주소 금지) */
export const safeImg = (v: unknown): v is string =>
  typeof v === "string" && /^\.\/media\/[\w./-]+\.(png|jpg|webp)$/.test(v) && !v.includes("..");

export function parseNews(raw: unknown): { news: NewsItem[]; events: EventItem[] } {
  const r = (raw && typeof raw === "object" ? raw : {}) as { news?: unknown; events?: unknown };
  const news = (Array.isArray(r.news) ? r.news : [])
    .filter((n): n is NewsItem => !!n && str(n.tag, 8) && str(n.title, 40) && str(n.text, 120) && safeImg(n.img))
    .slice(0, 6);
  const events = (Array.isArray(r.events) ? r.events : [])
    .filter((e): e is EventItem => !!e && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && str(e.title, 40))
    .sort((a, b) => a.date.localeCompare(b.date));
  return { news, events };
}

/** 오늘 이후 가장 가까운 이벤트들 */
export function upcoming(events: readonly EventItem[], today: string, limit = 3): EventItem[] {
  return events.filter(e => e.date >= today).slice(0, limit);
}
