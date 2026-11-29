-- 협동 서버 함수 동작 검사 (schema.sql 과 coop.sql 을 적용한 PostgreSQL 에서 실행). 실패하면 예외로 멈춘다.
\set ON_ERROR_STOP on
set client_min_messages = notice;

create or replace function pg_temp.check(name text, cond boolean) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', name; end if;
  raise notice 'ok  - %', name;
end $$;

-- 로그인한 계정 만들기: 이름 → 열쇠
create or replace function pg_temp.tok(u text) returns text language plpgsql as $$
declare t text;
begin
  perform public.edu_register(u, 'abc123');
  t := (public.edu_login(u, 'abc123')::jsonb ->> 'token');
  return t;
end $$;

create or replace function pg_temp.j(x json) returns jsonb language sql as $$ select x::jsonb $$;

truncate public.edu_users cascade;
select set_config('t.a', pg_temp.tok('host01'), false);
select set_config('t.b', pg_temp.tok('guest02'), false);
select set_config('t.c', pg_temp.tok('third03'), false);

-- ===== C01 방 만들기
create temp table room as select pg_temp.j(public.edu_coop_create(current_setting('t.a'), '1.0.1', '별이')) as r;
select pg_temp.check('C01 방을 만들면 6글자 코드가 나온다', (select (r->>'ok') = 'true' and (r->'room'->>'code') ~ '^[A-HJ-NP-Z2-9]{6}$' from room));
select pg_temp.check('C01 처음 상태는 WAITING, 방장은 1번 자리', (select r->'room'->>'status' = 'WAITING' and (r->'members'->0->>'seat') = '1' and (r->'members'->0->>'host') = 'true' from room));
select set_config('t.room', (select r->'room'->>'id' from room), false);
select set_config('t.code', (select r->'room'->>'code' from room), false);
select pg_temp.check('로그인하지 않으면 방을 못 만든다', public.edu_coop_create('fake', '1.0.1', 'x')::jsonb ->> 'error' = 'session not found');
select pg_temp.check('이미 방이 있으면 또 만들 수 없다', public.edu_coop_create(current_setting('t.a'), '1.0.1', 'x')::jsonb ->> 'error' = 'already in room');

-- ===== C04 / C02 참가
select pg_temp.check('C04 잘못된 코드 모양', public.edu_coop_join(current_setting('t.b'), 'abc', '1.0.1', 'x')::jsonb ->> 'error' = 'invalid code');
select pg_temp.check('C04 없는 코드', public.edu_coop_join(current_setting('t.b'), 'ZZZZZZ', '1.0.1', 'x')::jsonb ->> 'error' = 'room not found');
select pg_temp.check('버전이 다르면 참가 불가', public.edu_coop_join(current_setting('t.b'), current_setting('t.code'), '0.9', 'x')::jsonb ->> 'error' = 'version mismatch');
select pg_temp.check('C05 방장이 자기 방 코드로 또 참가할 수 없다', public.edu_coop_join(current_setting('t.a'), current_setting('t.code'), '1.0.1', 'x')::jsonb ->> 'error' = 'already in room');
create temp table joined as select pg_temp.j(public.edu_coop_join(current_setting('t.b'), lower(current_setting('t.code')), '1.0.1', '달이')) as r;
select pg_temp.check('C02 소문자 코드로도 참가, 2번 자리', (select (r->>'ok') = 'true' and (r->'members'->1->>'seat') = '2' from joined));
select pg_temp.check('C03 세 번째 사람은 거부', public.edu_coop_join(current_setting('t.c'), current_setting('t.code'), '1.0.1', 'x')::jsonb ->> 'error' = 'room full');
select pg_temp.check('C03 방 인원은 2명 그대로', (select count(*) = 2 from public.edu_coop_members));
select pg_temp.check('참가자가 같은 코드로 다시 접속하면 그대로 돌려준다', public.edu_coop_join(current_setting('t.b'), current_setting('t.code'), '1.0.1', '달이')::jsonb ->> 'ok' = 'true' and (select count(*) = 2 from public.edu_coop_members));

-- ===== C40 / C30 권한
select pg_temp.check('C40 방 사람이 아니면 상태를 볼 수 없다', public.edu_coop_state(current_setting('t.c'), current_setting('t.room')::uuid)::jsonb ->> 'error' = 'not a member');
select pg_temp.check('C30 방 사람이 아니면 준비도 못 바꾼다', public.edu_coop_ready(current_setting('t.c'), current_setting('t.room')::uuid, true, '{"subject":"math"}')::jsonb ->> 'error' = 'not a member');
select pg_temp.check('C30 방 사람이 아니면 시작도 못 한다', public.edu_coop_start(current_setting('t.c'), current_setting('t.room')::uuid)::jsonb ->> 'error' = 'not a member');

-- ===== C06 / C07 시작
select pg_temp.check('C06 준비하지 않으면 시작 불가', public.edu_coop_start(current_setting('t.a'), current_setting('t.room')::uuid)::jsonb ->> 'error' = 'not ready');
select pg_temp.check('학습 설정 없이는 준비 완료 불가', public.edu_coop_ready(current_setting('t.a'), current_setting('t.room')::uuid, true, '{}')::jsonb ->> 'error' = 'learning not set');
select pg_temp.check('방장 준비 완료', (public.edu_coop_ready(current_setting('t.a'), current_setting('t.room')::uuid, true,
  '{"subject":"math","difficulty":"normal","school":"비밀초","className":"3","studentNo":5}')::jsonb ->> 'ok') = 'true');
select pg_temp.check('과목·난이도만 저장하고 학교·반·번호는 버린다', (select learning = '{"subject":"math","difficulty":"normal"}'::jsonb from public.edu_coop_members where seat = 1));
select pg_temp.check('한 명만 준비하면 시작 불가', public.edu_coop_start(current_setting('t.a'), current_setting('t.room')::uuid)::jsonb ->> 'error' = 'not ready');
select pg_temp.check('참가자 준비 완료(다른 과목)', (public.edu_coop_ready(current_setting('t.b'), current_setting('t.room')::uuid, true, '{"subject":"eng","difficulty":"hard"}')::jsonb ->> 'ok') = 'true');
select pg_temp.check('방장이 아니면 시작 불가', public.edu_coop_start(current_setting('t.b'), current_setting('t.room')::uuid)::jsonb ->> 'error' = 'host only');
select pg_temp.check('상대 화면에는 과목·난이도만 보이고 학교 정보는 없다', (select position('비밀초' in public.edu_coop_state(current_setting('t.b'), current_setting('t.room')::uuid)::text) = 0));
select pg_temp.check('C07 두 명 준비 완료 후 시작', (public.edu_coop_start(current_setting('t.a'), current_setting('t.room')::uuid)::jsonb -> 'room' ->> 'status') = 'IN_GAME');
select pg_temp.check('시작한 방에는 새로 참가할 수 없다', public.edu_coop_join(current_setting('t.c'), current_setting('t.code'), '1.0.1', 'x')::jsonb ->> 'error' = 'room not joinable');

-- ===== 협동 배틀: 같은 판 만들기 (씨앗 · 스타팅)
select pg_temp.check('시작하면 서버가 24글자 씨앗을 정한다', (select seed ~ '^[0-9a-f]{24}$' from public.edu_coop_rooms));
select pg_temp.check('스타팅을 올리기 전에는 준비되지 않았다', (public.edu_coop_run_info(current_setting('t.a'), current_setting('t.room')::uuid)::jsonb ->> 'ready') = 'false'
  and (public.edu_coop_run_info(current_setting('t.a'), current_setting('t.room')::uuid)::jsonb ->> 'mySeat') = '1');
select pg_temp.check('방 사람이 아니면 판 정보를 볼 수 없다', public.edu_coop_run_info(current_setting('t.c'), current_setting('t.room')::uuid)::jsonb ->> 'error' = 'not a member');
select pg_temp.check('스타팅 모양이 이상하면 거부', public.edu_coop_starters_put(current_setting('t.a'), current_setting('t.room')::uuid, '{"x":1}'::jsonb)::jsonb ->> 'error' = 'invalid starters'
  and public.edu_coop_starters_put(current_setting('t.a'), current_setting('t.room')::uuid, '[]'::jsonb)::jsonb ->> 'error' = 'invalid starters');
select pg_temp.check('방 사람이 아니면 스타팅을 올릴 수 없다', public.edu_coop_starters_put(current_setting('t.c'), current_setting('t.room')::uuid, '[{"s":1}]'::jsonb)::jsonb ->> 'error' = 'not a member');
select pg_temp.check('1번 스타팅 올리기', (public.edu_coop_starters_put(current_setting('t.a'), current_setting('t.room')::uuid, '[{"species":1},{"species":4}]'::jsonb)::jsonb ->> 'ok') = 'true');
select pg_temp.check('같은 사람이 스타팅을 다시 올릴 수 없다', public.edu_coop_starters_put(current_setting('t.a'), current_setting('t.room')::uuid, '[{"species":7}]'::jsonb)::jsonb ->> 'error' = 'starters already set');
select pg_temp.check('한 명만 올리면 아직 준비 안 됨 (상대 스타팅도 안 보인다)', (public.edu_coop_run_info(current_setting('t.b'), current_setting('t.room')::uuid)::jsonb ->> 'ready') = 'false'
  and (public.edu_coop_run_info(current_setting('t.b'), current_setting('t.room')::uuid)::jsonb -> 'starters') = 'null'::jsonb);
select pg_temp.check('2번 스타팅 올리기', (public.edu_coop_starters_put(current_setting('t.b'), current_setting('t.room')::uuid, '[{"species":25}]'::jsonb)::jsonb ->> 'ok') = 'true');
select pg_temp.check('둘 다 올리면 준비 완료, 두 사람의 스타팅이 번호 순서로 보인다', (public.edu_coop_run_info(current_setting('t.b'), current_setting('t.room')::uuid)::jsonb ->> 'ready') = 'true'
  and (public.edu_coop_run_info(current_setting('t.b'), current_setting('t.room')::uuid)::jsonb -> 'starters' -> 0 ->> 'seat') = '1'
  and (public.edu_coop_run_info(current_setting('t.b'), current_setting('t.room')::uuid)::jsonb -> 'starters' -> 1 -> 'starters' -> 0 ->> 'species') = '25'
  and (public.edu_coop_run_info(current_setting('t.a'), current_setting('t.room')::uuid)::jsonb ->> 'seed') = (select seed from public.edu_coop_rooms));

-- ===== 협동 배틀: 입력 주고받기
select pg_temp.check('입력 올리기 (1번)', (public.edu_coop_input_put(current_setting('t.a'), current_setting('t.room')::uuid, 1, 'CommandPhase:0', 5)::jsonb ->> 'id') is not null);
select pg_temp.check('입력 올리기 (2번)', (public.edu_coop_input_put(current_setting('t.b'), current_setting('t.room')::uuid, 1, 'CommandPhase:1', 1)::jsonb ->> 'ok') = 'true');
select pg_temp.check('방 사람이 아니면 입력을 올리거나 볼 수 없다', public.edu_coop_input_put(current_setting('t.c'), current_setting('t.room')::uuid, 1, 'x', 5)::jsonb ->> 'error' = 'not a member'
  and public.edu_coop_input_get(current_setting('t.c'), current_setting('t.room')::uuid, 0)::jsonb ->> 'error' = 'not a member');
select pg_temp.check('로그인하지 않으면 거부', public.edu_coop_input_put('fake', current_setting('t.room')::uuid, 1, 'x', 5)::jsonb ->> 'error' = 'session not found');
select pg_temp.check('이상한 버튼 번호나 단계 이름은 거부', public.edu_coop_input_put(current_setting('t.a'), current_setting('t.room')::uuid, 1, 'x', 99)::jsonb ->> 'error' = 'invalid input'
  and public.edu_coop_input_put(current_setting('t.a'), current_setting('t.room')::uuid, 1, '', 5)::jsonb ->> 'error' = 'invalid input');
select pg_temp.check('입력은 올린 순서대로, 올린 사람 번호와 함께 돌아온다', (public.edu_coop_input_get(current_setting('t.b'), current_setting('t.room')::uuid, 0)::jsonb -> 'inputs') @> '[{"seat":1,"phase":"CommandPhase:0","button":5},{"seat":2,"phase":"CommandPhase:1","button":1}]'::jsonb
  and (select (r -> 'inputs' -> 0 ->> 'id')::bigint < (r -> 'inputs' -> 1 ->> 'id')::bigint from (select public.edu_coop_input_get(current_setting('t.a'), current_setting('t.room')::uuid, 0)::jsonb as r) q));
select pg_temp.check('after 이후의 입력만 돌아온다', jsonb_array_length(public.edu_coop_input_get(current_setting('t.a'), current_setting('t.room')::uuid,
  (select max(id) from public.edu_coop_inputs))::jsonb -> 'inputs') = 0);
delete from public.edu_coop_inputs;
do $$ begin for i in 1..80 loop perform public.edu_coop_input_put(current_setting('t.a'), current_setting('t.room')::uuid, 1, 'CommandPhase:0', 1); end loop; end $$;
select pg_temp.check('너무 빠르게(10초에 80개 넘게) 올리면 거부', public.edu_coop_input_put(current_setting('t.a'), current_setting('t.room')::uuid, 1, 'CommandPhase:0', 1)::jsonb ->> 'error' = 'too fast');
select pg_temp.check('다른 사람은 영향받지 않는다', (public.edu_coop_input_put(current_setting('t.b'), current_setting('t.room')::uuid, 1, 'CommandPhase:1', 1)::jsonb ->> 'ok') = 'true');
delete from public.edu_coop_inputs;
select pg_temp.check('테이블은 인터넷에서 직접 읽을 수 없다(입력 기록)', not has_table_privilege('anon', 'public.edu_coop_inputs', 'select'));

-- ===== 관문 열기
select pg_temp.check('관문 열기', (public.edu_coop_gate_open(current_setting('t.a'), current_setting('t.room')::uuid)::jsonb -> 'gate' ->> 'status') = 'CHOOSING');
select pg_temp.check('관문을 두 번 열어도 하나', (select (public.edu_coop_gate_open(current_setting('t.b'), current_setting('t.room')::uuid)::jsonb -> 'gate' ->> 'status') = 'CHOOSING') and (select count(*) = 1 from public.edu_coop_gates));
select pg_temp.check('선택 전에는 문제 씨앗이 없다', (select (public.edu_coop_state(current_setting('t.a'), current_setting('t.room')::uuid)::jsonb -> 'gate' ->> 'mySeed') is null));

-- ===== C14 한 명만 풀기 → ×1.0
select pg_temp.check('잘못된 선택값', public.edu_coop_gate_choose(current_setting('t.a'), current_setting('t.room')::uuid, 'sleep')::jsonb ->> 'error' = 'invalid choice');
select pg_temp.check('먼저 쉬기를 고른다', (public.edu_coop_gate_choose(current_setting('t.a'), current_setting('t.room')::uuid, 'rest')::jsonb -> 'gate' ->> 'status') = 'CHOOSING');
select pg_temp.check('C17 한 명이 쉬면 다른 한 명도 쉬기는 거부(둘 다 쉬면 진행 불가)', public.edu_coop_gate_choose(current_setting('t.b'), current_setting('t.room')::uuid, 'rest')::jsonb ->> 'error' = 'need a solver');
select pg_temp.check('거부된 선택은 저장되지 않는다', (select choice is null from public.edu_coop_gate_players where user_id = (select id from public.edu_users where username_key = 'guest02')));
select pg_temp.check('상대가 정한 선택은 둘 다 정하기 전에는 보이지 않는다', (public.edu_coop_state(current_setting('t.b'), current_setting('t.room')::uuid)::jsonb -> 'gate' ->> 'partnerChoice') is null and (public.edu_coop_state(current_setting('t.b'), current_setting('t.room')::uuid)::jsonb -> 'gate' ->> 'partnerChosen') = 'true');
select pg_temp.check('참가자는 풀기를 고른다 → 문제 풀이 단계', (public.edu_coop_gate_choose(current_setting('t.b'), current_setting('t.room')::uuid, 'solve')::jsonb -> 'gate' ->> 'status') = 'SOLVING');
select pg_temp.check('C14 한 명만 풀면 보상 배율 ×1.0', (select multiplier = 1.0 from public.edu_coop_gates));
select pg_temp.check('푸는 사람만 문제 씨앗을 받는다', (select (public.edu_coop_state(current_setting('t.b'), current_setting('t.room')::uuid)::jsonb -> 'gate' ->> 'mySeed') is not null)
  and (select (public.edu_coop_state(current_setting('t.a'), current_setting('t.room')::uuid)::jsonb -> 'gate' ->> 'mySeed') is null));
select pg_temp.check('선택은 확정되면 바꿀 수 없다', public.edu_coop_gate_choose(current_setting('t.a'), current_setting('t.room')::uuid, 'solve')::jsonb ->> 'error' = 'choice locked');
select pg_temp.check('쉬는 사람은 문제를 제출할 수 없다', public.edu_coop_gate_submit(current_setting('t.a'), current_setting('t.room')::uuid, 1)::jsonb ->> 'error' = 'not a solver');
select pg_temp.check('관문이 열리기 전에는 보상을 못 받는다', public.edu_coop_reward_claim(current_setting('t.a'), current_setting('t.room')::uuid)::jsonb ->> 'error' = 'gate not complete');
select pg_temp.check('푸는 사람이 맞히면 관문 완료', (public.edu_coop_gate_submit(current_setting('t.b'), current_setting('t.room')::uuid, 2)::jsonb -> 'gate' ->> 'status') = 'COMPLETE');
select pg_temp.check('같은 제출을 반복해도 그대로', (public.edu_coop_gate_submit(current_setting('t.b'), current_setting('t.room')::uuid, 9)::jsonb -> 'gate' ->> 'status') = 'COMPLETE' and (select attempts = 2 from public.edu_coop_gate_players where seed is not null));

-- ===== 보상: 각자 한 번, ×1.0
select pg_temp.check('C21 쉰 사람도 ×1.0 보상', (public.edu_coop_reward_claim(current_setting('t.a'), current_setting('t.room')::uuid)::jsonb ->> 'multiplier')::numeric = 1.0);
select pg_temp.check('C22 같은 보상을 두 번 받을 수 없다', public.edu_coop_reward_claim(current_setting('t.a'), current_setting('t.room')::uuid)::jsonb ->> 'error' = 'already claimed');
select pg_temp.check('두 사람이 모두 받기 전에는 다음 층 불가', public.edu_coop_next_floor(current_setting('t.a'), current_setting('t.room')::uuid)::jsonb ->> 'error' = 'reward not claimed');
select pg_temp.check('푼 사람도 ×1.0 보상', (public.edu_coop_reward_claim(current_setting('t.b'), current_setting('t.room')::uuid)::jsonb ->> 'multiplier')::numeric = 1.0);
select pg_temp.check('다음 층으로(2층)', (public.edu_coop_next_floor(current_setting('t.a'), current_setting('t.room')::uuid)::jsonb -> 'room' ->> 'floor') = '2');
select pg_temp.check('같은 관문 보상을 다음 층에서 다시 받을 수 없다', public.edu_coop_reward_claim(current_setting('t.a'), current_setting('t.room')::uuid)::jsonb ->> 'error' = 'gate not complete');

-- ===== C16 둘 다 풀기 → ×2.0, 서로 다른 문제 씨앗
select public.edu_coop_gate_open(current_setting('t.a'), current_setting('t.room')::uuid);
select pg_temp.check('C16 한 명이 풀기를 고른다', (public.edu_coop_gate_choose(current_setting('t.a'), current_setting('t.room')::uuid, 'solve')::jsonb -> 'gate' ->> 'status') = 'CHOOSING');
select pg_temp.check('C16 둘 다 풀기 → 풀이 단계', (public.edu_coop_gate_choose(current_setting('t.b'), current_setting('t.room')::uuid, 'solve')::jsonb -> 'gate' ->> 'status') = 'SOLVING');
select pg_temp.check('C16 둘 다 풀면 보상 배율 ×2.0', (select multiplier = 2.0 from public.edu_coop_gates where floor = 2));
select pg_temp.check('C18 두 사람의 문제 씨앗이 서로 다르다', (select count(distinct seed) = 2 from public.edu_coop_gate_players p join public.edu_coop_gates g on g.id = p.gate_id where g.floor = 2));
select pg_temp.check('C20 한 명이 맞혀도 아직 SOLVING', (public.edu_coop_gate_submit(current_setting('t.a'), current_setting('t.room')::uuid, 1)::jsonb -> 'gate' ->> 'status') = 'SOLVING');
select pg_temp.check('C20 그동안은 보상을 받을 수 없다', public.edu_coop_reward_claim(current_setting('t.a'), current_setting('t.room')::uuid)::jsonb ->> 'error' = 'gate not complete');
select pg_temp.check('둘 다 맞히면 완료', (public.edu_coop_gate_submit(current_setting('t.b'), current_setting('t.room')::uuid, 1)::jsonb -> 'gate' ->> 'status') = 'COMPLETE');
select pg_temp.check('둘 다 ×2.0 보상', (public.edu_coop_reward_claim(current_setting('t.a'), current_setting('t.room')::uuid)::jsonb ->> 'multiplier')::numeric = 2.0
  and (public.edu_coop_reward_claim(current_setting('t.b'), current_setting('t.room')::uuid)::jsonb ->> 'multiplier')::numeric = 2.0);
select pg_temp.check('3층으로', (public.edu_coop_next_floor(current_setting('t.b'), current_setting('t.room')::uuid)::jsonb -> 'room' ->> 'floor') = '3');

-- ===== 첫 선택이 풀기일 때 상대는 쉬기 가능 (×1.0)
select public.edu_coop_gate_open(current_setting('t.a'), current_setting('t.room')::uuid);
select public.edu_coop_gate_choose(current_setting('t.a'), current_setting('t.room')::uuid, 'solve');
select pg_temp.check('한 명이 풀기면 다른 한 명은 쉬어도 된다', (public.edu_coop_gate_choose(current_setting('t.b'), current_setting('t.room')::uuid, 'rest')::jsonb -> 'gate' ->> 'status') = 'SOLVING');
select pg_temp.check('그때 배율은 ×1.0', (select multiplier = 1.0 from public.edu_coop_gates where floor = 3));

-- ===== 연결 끊김 · 재접속
select pg_temp.check('C25 내 진행 중인 방을 찾아 이어간다', (public.edu_coop_mine(current_setting('t.b'))::jsonb -> 'room' ->> 'code') = current_setting('t.code'));
select pg_temp.check('게임 중에 나갈 수 있다', (public.edu_coop_leave(current_setting('t.b'), current_setting('t.room')::uuid)::jsonb ->> 'ok') = 'true');
select pg_temp.check('나가면 방이 멈추고 기록은 남는다', (select status = 'PAUSED' from public.edu_coop_rooms) and (select count(*) = 2 from public.edu_coop_members));
select pg_temp.check('멈춘 방도 다시 이어서 볼 수 있다', (public.edu_coop_mine(current_setting('t.b'))::jsonb -> 'room' ->> 'status') = 'PAUSED');

-- ===== 대기실 나가기
select pg_temp.check('방을 만든 사람이 다른 방을 만들 수 없다(진행 중인 방이 있으면)', public.edu_coop_create(current_setting('t.a'), '1.0.1', 'x')::jsonb ->> 'error' = 'already in room');
select pg_temp.check('테이블은 인터넷에서 직접 읽을 수 없다', not has_table_privilege('anon', 'public.edu_coop_rooms', 'select') and not has_table_privilege('anon', 'public.edu_coop_gate_players', 'select'));
select pg_temp.check('내부 함수는 밖에서 부를 수 없다', not has_function_privilege('anon', 'public.edu_coop_snapshot(uuid,uuid)', 'execute'));

select 'ALL COOP CHECKS PASSED' as result;
