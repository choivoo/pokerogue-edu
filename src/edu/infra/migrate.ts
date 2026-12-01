/**
 * 저장 데이터 이전 도구 (#175): 이 브라우저에 저장된 학습 데이터의 형식 버전을 올린다.
 * 버전은 `pkr_edu_schema` 에 기억하고, 빠진 단계를 순서대로 한 번씩만 실행한다.
 */
export interface Migration {
  /** 이 단계를 거치면 되는 버전 번호 (1부터 이어서) */
  version: number;
  name: string;
  run: (store: Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">) => void;
}

const SCHEMA_KEY = "pkr_edu_schema";

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: "프로필의 예전 units 목록을 unit 번호로",
    run: store => {
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i);
        if (!k?.startsWith("pkr_edu_profile:")) {
          continue;
        }
        try {
          const p = JSON.parse(store.getItem(k) ?? "{}");
          if (p && typeof p === "object" && !Number.isInteger(p.unit)) {
            p.unit = 1;
            store.setItem(k, JSON.stringify(p));
          }
        } catch {
          store.removeItem(k);
        }
      }
    },
  },
];

export function currentSchema(store: Pick<Storage, "getItem">): number {
  const n = Number(store.getItem(SCHEMA_KEY));
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/** 실행한 단계 이름 목록을 돌려준다. 중간에 실패하면 거기서 멈추고 그 앞 버전까지만 기억한다. */
export function runMigrations(
  store: Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">,
  list: readonly Migration[] = MIGRATIONS,
): string[] {
  const done: string[] = [];
  let version = currentSchema(store);
  for (const m of [...list].sort((a, b) => a.version - b.version)) {
    if (m.version <= version) {
      continue;
    }
    try {
      m.run(store);
    } catch {
      break;
    }
    version = m.version;
    store.setItem(SCHEMA_KEY, String(version));
    done.push(m.name);
  }
  return done;
}
