/**
 * 실제 PostgreSQL(supabase/schema.sql + coop.sql)에 붙어서, 두 클라이언트가 협동 관문을 끝까지 진행하는지 확인한다.
 * 서버가 없으면 건너뛴다. 실행:
 *   node scripts/dev/rpc-bridge.mjs --port 8788 --socket <소켓 폴더> --pgport <포트> --db <데이터베이스>
 *   COOP_BRIDGE=http://localhost:8788 pnpm vitest run test/edu/coop-live.test.ts
 */
import { backend, rpc } from "#app/edu/backend";
import { CoopError, makeCoopApi } from "#app/edu/coop/coop-api";
import { advanceCoopFloor, runCoopGate } from "#app/edu/coop/coop-gate";
import type { GateChoice } from "#app/edu/coop/coop-rules";
import { seededRng } from "#app/edu/coop/coop-rules";
import { pickQuestion } from "#app/edu/select";
import { http, passthrough } from "msw";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const BRIDGE = process.env.COOP_BRIDGE;
const real = { fetch: backend.fetch, url: backend.url, key: backend.key };

async function newPlayer(name: string) {
  await rpc("edu_register", { p_username: name, p_password: "abc12345" });
  const r = await rpc<{ token: string }>("edu_login", { p_username: name, p_password: "abc12345" });
  return makeCoopApi(() => r.token);
}

const fast = { sleep: () => new Promise<void>(r => setTimeout(r, 15)), pollMs: 15 };

describe.skipIf(!BRIDGE)("협동 (실제 서버 · 클라이언트 2대)", () => {
  beforeAll(() => {
    // 시험 환경은 모르는 주소로 나가는 요청을 막으므로, 이 시험용 서버 주소만 통과시킨다
    (globalThis as unknown as { server: { use: (...h: unknown[]) => void } }).server.use(
      http.all(`${BRIDGE}/*`, () => passthrough()),
    );
    backend.fetch = (...a) => fetch(...a);
    backend.url = () => BRIDGE as string;
    backend.key = () => "k".repeat(40);
  });
  afterAll(() => Object.assign(backend, real));

  it("방 만들기 → 참가 → 준비 → 시작 → 관문 3개(×2.0, ×1.0, 쉬기 거부) → 다음 층", async () => {
    const tag = Math.floor(Math.random() * 1e6);
    const A = await newPlayer(`liveA${tag}`);
    const B = await newPlayer(`liveB${tag}`);
    const C = await newPlayer(`liveC${tag}`);

    const made = await A.create("별이");
    expect(made.room.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    const room = made.room.id;
    await expect(C.join("ZZZZZZ", "x")).rejects.toMatchObject({ code: "room not found" });
    const joined = await B.join(made.room.code.toLowerCase(), "달이");
    expect(joined.members).toHaveLength(2);
    await expect(C.join(made.room.code, "셋째")).rejects.toMatchObject({ code: "room full" });

    await A.ready(room, true, { subject: "math", difficulty: "normal" });
    await expect(A.start(room)).rejects.toMatchObject({ code: "not ready" });
    await B.ready(room, true, { subject: "eng", difficulty: "hard" });
    const started = await A.start(room);
    expect(started.room.status).toBe("IN_GAME");

    // ---- 1층: 둘 다 푼다 → ×2.0, 서로 다른 문제 씨앗
    const seeds: string[] = [];
    const questions: string[] = [];
    const play = async (api: typeof A, choice: GateChoice, subject: "math" | "eng", pace: number) => {
      let solved = 0;
      const res = await runCoopGate({
        api,
        room,
        ...fast,
        chooseUi: async () => {
          await new Promise(r => setTimeout(r, pace));
          return choice;
        },
        solveUi: async ({ seed }) => {
          seeds.push(seed);
          const q = pickQuestion({
            subject,
            grade: 6,
            semester: 2,
            difficulty: "normal",
            wave: 1,
            rng: seededRng(seed),
          });
          questions.push(q.prompt);
          solved++;
          return { attempts: 1 };
        },
        waitUi: () => {},
      });
      return { res, solved };
    };
    const [a1, b1] = await Promise.all([play(A, "solve", "math", 10), play(B, "solve", "eng", 40)]);
    expect(a1.res).toMatchObject({ multiplier: 2, solvedByMe: true, floor: 1 });
    expect(b1.res).toMatchObject({ multiplier: 2, solvedByMe: true, floor: 1 });
    expect(new Set(seeds).size).toBe(2);
    expect(new Set(questions).size).toBe(2);
    // 같은 보상을 두 번 받을 수 없다
    await expect(A.rewardClaim(room)).rejects.toMatchObject({ code: "already claimed" });
    const floors = await Promise.all([advanceCoopFloor(A, room, 1, fast), advanceCoopFloor(B, room, 1, fast)]);
    expect(floors).toEqual([2, 2]);

    // ---- 2층: A만 푼다, B는 쉰다 → 둘 다 ×1.0, 쉬는 사람은 문제를 받지 않는다
    const [a2, b2] = await Promise.all([play(A, "solve", "math", 10), play(B, "rest", "eng", 40)]);
    expect(a2.res).toMatchObject({ multiplier: 1, solvedByMe: true, floor: 2 });
    expect(b2.res).toMatchObject({ multiplier: 1, solvedByMe: false, floor: 2 });
    expect(b2.solved).toBe(0);
    expect(await Promise.all([advanceCoopFloor(A, room, 2, fast), advanceCoopFloor(B, room, 2, fast)])).toEqual([3, 3]);

    // ---- 3층: A가 먼저 쉬기 → B가 쉬기를 고르면 거부, 안내 후 풀기
    const notices: (string | undefined)[] = [];
    let n = 0;
    const [a3, b3] = await Promise.all([
      play(A, "rest", "math", 10),
      runCoopGate({
        api: B,
        room,
        ...fast,
        chooseUi: async ({ notice }) => {
          notices.push(notice);
          await new Promise(r => setTimeout(r, 100));
          return n++ === 0 ? "rest" : "solve";
        },
        solveUi: async () => ({ attempts: 1 }),
        waitUi: () => {},
      }).then(res => ({ res, solved: 1 })),
    ]);
    expect(notices[0]).toBeUndefined();
    expect(notices[1]).toContain("최소 한 명");
    expect(a3.res).toMatchObject({ multiplier: 1, solvedByMe: false });
    expect(b3.res).toMatchObject({ multiplier: 1, solvedByMe: true });

    // ---- 상대 정보는 새지 않는다: 상태에는 상대 씨앗이 없다
    const stA = await A.state(room);
    expect(JSON.stringify(stA)).not.toContain(seeds[1]);
    // ---- 방 밖 사람은 방을 볼 수 없다
    await expect(C.state(room)).rejects.toBeInstanceOf(CoopError);
    // ---- 연결이 끊겨도(방 나가기) 기록은 남고, 이어서 찾을 수 있다
    await B.leave(room);
    const resumed = await B.mine();
    expect(resumed?.room.status).toBe("PAUSED");
    expect(resumed?.room.floor).toBe(3);
  }, 60000);

  it("여러 명이 동시에 같은 코드로 참가해도 한 명만 들어간다", async () => {
    const tag = Math.floor(Math.random() * 1e6);
    const host = await newPlayer(`raceH${tag}`);
    const guests = await Promise.all(Array.from({ length: 6 }, (_, i) => newPlayer(`raceG${i}_${tag}`)));
    const made = await host.create("방장");
    const results = await Promise.allSettled(guests.map((g, i) => g.join(made.room.code, `손님${i}`)));
    const ok = results.filter(r => r.status === "fulfilled").length;
    const full = results.filter(r => r.status === "rejected" && (r.reason as CoopError).code === "room full").length;
    expect(ok).toBe(1);
    expect(full).toBe(5);
    expect((await host.state(made.room.id)).members).toHaveLength(2);
  }, 30000);
});
