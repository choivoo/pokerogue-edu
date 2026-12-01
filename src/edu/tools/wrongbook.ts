/** 오답 노트 (#1, #110): 틀린 문제를 해설과 함께 모아 두고, 다시 풀어서 맞히면 노트에서 지운다. 최근 50개. */
import { answerText, type Question } from "#app/edu/question";
import { readJson, writeJson } from "#app/edu/tools/store";

export interface WrongEntry {
  at: number;
  kind: string;
  category: string;
  prompt: string;
  answer: string;
  explanation: string;
  /** 선택형이면 선택지(정답 번호가 같이 저장되어 다시 풀 수 있다) */
  choices: string[] | null;
  /** 숫자형이면 정답 숫자, 선택형이면 정답 번호 */
  answerValue: number;
  unit: string;
  hint: string;
}

export const MAX_WRONG = 50;
const KEY = "pkr_edu_wrong:";

export const loadWrong = (u: string): WrongEntry[] => {
  const list = readJson<unknown>(KEY + u, []);
  return Array.isArray(list)
    ? (list.filter(e => e && typeof (e as WrongEntry).prompt === "string") as WrongEntry[])
    : [];
};

/** 같은 문제는 한 번만 담고(최근 것으로 갱신), 그림 문제는 글로 된 부분만 저장한다 */
export function recordWrong(u: string, q: Question, now = Date.now()): WrongEntry[] {
  const e: WrongEntry = {
    at: now,
    kind: q.kind,
    category: q.category,
    prompt: q.prompt.slice(0, 400),
    answer: answerText(q).slice(0, 120),
    explanation: q.explanation.slice(0, 400),
    choices: q.choices ? [...q.choices] : null,
    answerValue: q.answer,
    unit: q.unit,
    hint: q.hint.slice(0, 200),
  };
  const list = [...loadWrong(u).filter(x => x.prompt !== e.prompt), e].slice(-MAX_WRONG);
  writeJson(KEY + u, list);
  return list;
}

export function removeWrong(u: string, prompt: string): WrongEntry[] {
  const list = loadWrong(u).filter(x => x.prompt !== prompt);
  writeJson(KEY + u, list);
  return list;
}

/** 노트에 담긴 것을 화면용 문제로 되살린다 */
export function entryToQuestion(e: WrongEntry): Question {
  return {
    subject: "kor",
    kind: e.kind,
    category: e.category,
    level: 2,
    prompt: e.prompt,
    ...(e.choices ? { choices: e.choices } : {}),
    answer: e.answerValue,
    unit: e.unit,
    hint: e.hint || "해설을 떠올려 봐요.",
    explanation: e.explanation || e.answer,
  };
}
