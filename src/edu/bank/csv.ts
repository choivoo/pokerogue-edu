/**
 * 선생님 문제 은행 CSV (#12).
 * 열: 문제, 정답, 오답1, 오답2, 오답3, 힌트, 해설  (첫 줄이 "문제"로 시작하면 머리글로 보고 건너뛴다)
 * - 오답이 1~3개 있으면 선택형(정답 + 오답들을 섞어서 낸다), 오답이 없으면 숫자 입력형(정답은 0~999999 정수)
 * - 한 반에 최대 200문제
 */
export interface BankItem {
  prompt: string;
  /** 선택형이면 [정답, 오답…] (서버에는 정답 번호 0 으로 저장하고, 풀 때 섞는다). 숫자형이면 null */
  choices: string[] | null;
  /** 선택형: 정답 번호(0), 숫자형: 정답 숫자 */
  answer: number;
  hint: string;
  explanation: string;
}

export const MAX_BANK = 200;

/** CSV 글을 칸으로 나눈다 (큰따옴표 안의 쉼표·줄바꿈·"" 이스케이프, CRLF, 맨 앞 BOM 지원) */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cell += c;
      }
    } else if (c === '"' && cell === "") {
      quoted = true;
    } else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") {
        i++;
      }
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
    } else {
      cell += c;
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export interface BankParse {
  items: BankItem[];
  /** 사람이 읽는 오류(줄 번호 포함). 하나라도 있으면 올리지 않는다. */
  errors: string[];
}

export function parseBank(text: string): BankParse {
  const rows = parseCsv(text).filter(r => r.some(c => c.trim() !== ""));
  const items: BankItem[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  const start = rows[0]?.[0]?.trim() === "문제" ? 1 : 0;
  if (rows.length - start === 0) {
    return { items, errors: ["문제가 하나도 없어요."] };
  }
  rows.slice(start).forEach((r, idx) => {
    const line = idx + start + 1;
    const [prompt = "", answer = "", w1 = "", w2 = "", w3 = "", hint = "", explanation = ""] = r.map(c => c.trim());
    const err = (m: string) => errors.push(`${line}번째 줄: ${m}`);
    if (prompt.length === 0 || prompt.length > 200) {
      return err("문제는 1~200글자로 적어 주세요.");
    }
    if (answer.length === 0) {
      return err("정답을 적어 주세요.");
    }
    if (hint.length > 200 || explanation.length > 200) {
      return err("힌트와 해설은 200글자 이하로 적어 주세요.");
    }
    if (seen.has(prompt)) {
      return err("같은 문제가 이미 있어요.");
    }
    const wrong = [w1, w2, w3].filter(w => w !== "");
    let item: BankItem;
    if (wrong.length === 0) {
      if (!/^\d{1,6}$/.test(answer)) {
        return err("오답을 적지 않으면 숫자 입력형이에요. 정답은 0~999999 사이 숫자로 적어 주세요.");
      }
      item = { prompt, choices: null, answer: Number(answer), hint, explanation };
    } else {
      const all = [answer, ...wrong];
      if (all.some(c => c.length > 40)) {
        return err("정답과 오답은 40글자 이하로 적어 주세요.");
      }
      if (new Set(all).size !== all.length) {
        return err("정답과 오답이 서로 달라야 해요.");
      }
      item = { prompt, choices: all, answer: 0, hint, explanation };
    }
    seen.add(prompt);
    items.push(item);
  });
  if (items.length + errors.length > MAX_BANK) {
    errors.push(`한 반에는 문제를 ${MAX_BANK}개까지 올릴 수 있어요.`);
  }
  return { items, errors };
}

/** 선생님이 내려받아 쓸 수 있는 양식 */
export const BANK_TEMPLATE = `문제,정답,오답1,오답2,오답3,힌트,해설
"우리 반 이름은?",해님,달님,별님,,"밝은 것을 떠올려요","해님반이에요"
3 + 4 = □,7,,,,"더하기예요","3 + 4 = 7"
`;
