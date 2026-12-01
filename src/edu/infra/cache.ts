/**
 * 요청 줄이기 (#172, #95 일부): 같은 요청이 짧은 시간 안에 반복되면 서버에 다시 묻지 않는다.
 * - 값은 `ttlMs` 동안 기억
 * - 같은 요청이 진행 중이면 그 결과를 같이 기다린다
 * - 실패는 기억하지 않는다
 */
interface Entry<T> {
  at: number;
  value?: T;
  pending?: Promise<T>;
}

const entries = new Map<string, Entry<unknown>>();

export async function cached<T>(
  key: string,
  load: () => Promise<T>,
  ttlMs = 20_000,
  now: () => number = Date.now,
): Promise<T> {
  const hit = entries.get(key) as Entry<T> | undefined;
  if (hit?.pending) {
    return hit.pending;
  }
  if (hit && "value" in hit && now() - hit.at < ttlMs) {
    return hit.value as T;
  }
  const pending = load().then(
    value => {
      entries.set(key, { at: now(), value });
      return value;
    },
    err => {
      entries.delete(key);
      throw err;
    },
  );
  entries.set(key, { at: now(), pending });
  return pending;
}

export function clearRequestCache(): void {
  entries.clear();
}

/** 실패가 이어질 때 기다리는 시간을 점점 늘린다: 1초, 2초, 4초 … 최대 60초 */
export function backoffMs(failures: number): number {
  return Math.min(60_000, 1000 * 2 ** Math.max(0, failures - 1));
}
