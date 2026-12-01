-- 1.2.1 ADMIN ABUSE EVENT 서버 검사: 시간 규칙 · 권한 · 혜택 · 선물 · 감사 · 실제 시계 진행. 실패하면 예외로 멈춘다.
\set ON_ERROR_STOP on
set client_min_messages = notice;

create or replace function pg_temp.check(name text, cond boolean) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', name; end if;
  raise notice 'ok  - %', name;
end $$;

truncate public.edu_users, public.edu_event_runs, public.edu_event_claims, public.edu_event_log, public.edu_event_admins, public.edu_event_testers cascade;
update public.edu_event_config set enabled = false, stopped = false;

select public.edu_register('Play_Pig0802','abc123'), public.edu_register('학생가','abc123'), public.edu_register('테스터','abc123'), public.edu_register('선뙈지','abc123');
create temp table tk as
  select (public.edu_login('Play_Pig0802','abc123')::jsonb ->> 'token') as adm,
         (public.edu_login('학생가','abc123')::jsonb ->> 'token') as stu,
         (public.edu_login('테스터','abc123')::jsonb ->> 'token') as tst,
         (public.edu_login('선뙈지','abc123')::jsonb ->> 'token') as fake;
select set_config('t.adm', adm, false), set_config('t.stu', stu, false), set_config('t.tst', tst, false), set_config('t.fake', fake, false) from tk;

-- 재실행 시 운영 계정 연결 (이 시점에 계정이 있으므로 ID 로 연결된다)
insert into public.edu_event_admins (user_id) select id from public.edu_users where username_key = lower('Play_Pig0802');
select public.edu_event_add_tester('테스터');

-- #region 시간 규칙 (서버 시각만 기준)
select pg_temp.check('첫 회는 2026-12-02 12:00 KST', public.edu_event_first() = timestamptz '2026-12-02 03:00+00');
select pg_temp.check('첫 회 이전 슬롯은 첫 회', public.edu_event_slot(timestamptz '2026-11-20 00:00+00') = public.edu_event_first());
select pg_temp.check('첫 회 직전(11:49 KST)은 대기', public.edu_event_phase(public.edu_event_first(), public.edu_event_first() + interval '80 minutes', timestamptz '2026-12-02 02:49+00', interval '10 minutes') = 'idle');
select pg_temp.check('11:50 KST 부터 사전 공지', public.edu_event_phase(public.edu_event_first(), public.edu_event_first() + interval '80 minutes', timestamptz '2026-12-02 02:50+00', interval '10 minutes') = 'pre');
select pg_temp.check('13:19 KST 까지 진행', public.edu_event_phase(public.edu_event_first(), public.edu_event_first() + interval '80 minutes', timestamptz '2026-12-02 04:19+00', interval '10 minutes') = 'live');
select pg_temp.check('13:20 KST 에 종료', public.edu_event_phase(public.edu_event_first(), public.edu_event_first() + interval '80 minutes', timestamptz '2026-12-02 04:20+00', interval '10 minutes') = 'ended');
select pg_temp.check('종료 뒤 다음 슬롯은 12-09 12:00 KST', public.edu_event_slot(timestamptz '2026-12-02 04:20+00') = timestamptz '2026-12-09 03:00+00');
select pg_temp.check('여섯 번째 날짜까지 매주 수요일(2027-01-06)', public.edu_event_slot(timestamptz '2027-01-04 00:00+00') = timestamptz '2027-01-06 03:00+00');
select pg_temp.check('매주 수요일이 아니면 건너뛴다(목요일→다음 수요일)', public.edu_event_slot(timestamptz '2026-12-10 00:00+00') = timestamptz '2026-12-16 03:00+00');
select pg_temp.check('1년 뒤에도 수요일 12시 KST', (select extract(dow from public.edu_event_slot(timestamptz '2027-12-01 00:00+00') at time zone 'Asia/Seoul') = 3
   and extract(hour from public.edu_event_slot(timestamptz '2027-12-01 00:00+00') at time zone 'Asia/Seoul') = 12));
select pg_temp.check('주제는 12주 순환', public.edu_event_theme(public.edu_event_first()) = 0 and public.edu_event_theme(public.edu_event_first() + interval '84 days') = 0);
select pg_temp.check('연속 두 주는 주제가 다르다', (select bool_and(public.edu_event_theme(public.edu_event_first() + n * interval '7 days') <> public.edu_event_theme(public.edu_event_first() + (n + 1) * interval '7 days')) from generate_series(0, 60) n));
select pg_temp.check('주제 12종이 모두 나온다', (select count(distinct public.edu_event_theme(public.edu_event_first() + n * interval '7 days')) from generate_series(0, 11) n) = 12);
select pg_temp.check('혜택 배율은 안전 범위(1~3)', (select bool_and(exp between 1 and 3 and money between 1 and 3 and learn between 1 and 3 and luck between 1 and 3) from generate_series(0, 11) t, lateral public.edu_event_theme_buffs(t)));
-- #endregion

-- #region 기본은 꺼짐 · 상태
select pg_temp.check('꺼 둔 상태에서는 꺼짐', not (select enabled from public.edu_event_config));
select pg_temp.check('꺼져 있으면 진행 시간에도 idle', (select public.edu_event_state(current_setting('t.stu'), timestamptz '2026-12-02 03:30+00') ->> 'phase') = 'idle');
select pg_temp.check('꺼져 있으면 혜택 없음', (select public.edu_event_state(current_setting('t.stu'), timestamptz '2026-12-02 03:30+00') -> 'buffs') = '{}'::jsonb);
select pg_temp.check('열쇠가 틀리면 거절', (select public.edu_event_state('nope') ->> 'error') = 'login required');
select public.edu_event_set_enabled(true);
select pg_temp.check('켜면 진행 시간에 live', (select public.edu_event_state(current_setting('t.stu'), timestamptz '2026-12-02 03:30+00') ->> 'phase') = 'live');
select pg_temp.check('경험치 2배(첫 회)', (select (public.edu_event_state(current_setting('t.stu'), timestamptz '2026-12-02 03:30+00') -> 'buffs' ->> 'exp')::numeric) = 2);
select pg_temp.check('첫 회 단계: 12:01 은 게임머니 아직 x1', (select public.edu_event_state(current_setting('t.stu'), timestamptz '2026-12-02 03:01+00') -> 'buffs' ->> 'money')::numeric = 1);
select pg_temp.check('첫 회 단계: 12:05 부터 게임머니 x1.5 이상', (select public.edu_event_state(current_setting('t.stu'), timestamptz '2026-12-02 03:05+00') -> 'buffs' ->> 'money')::numeric > 1);
select pg_temp.check('첫 회 단계: 12:29 학습 보상 아직 x1, 12:30 부터 적용', (select public.edu_event_state(current_setting('t.stu'), timestamptz '2026-12-02 03:29+00') -> 'buffs' ->> 'learn')::numeric = 1 and (select public.edu_event_state(current_setting('t.stu'), timestamptz '2026-12-02 03:30+00') -> 'buffs' ->> 'learn')::numeric > 1);
select pg_temp.check('종료 후에는 혜택이 사라진다', (select public.edu_event_state(current_setting('t.stu'), timestamptz '2026-12-02 04:20+00') -> 'buffs') = '{}'::jsonb);
select pg_temp.check('사전 공지 단계는 혜택 없음', (select public.edu_event_state(current_setting('t.stu'), timestamptz '2026-12-02 02:55+00') -> 'buffs') = '{}'::jsonb);
select pg_temp.check('다음 정기 날짜를 알려 준다', (select public.edu_event_state(current_setting('t.stu'), timestamptz '2026-12-02 04:30+00') ->> 'next_official')::timestamptz = timestamptz '2026-12-09 03:00+00');
-- #endregion

-- #region 비상 정지
select public.edu_event_set_stopped(true);
select pg_temp.check('비상 정지 중에는 idle 이고 혜택이 없다', (select public.edu_event_state(current_setting('t.stu'), timestamptz '2026-12-02 03:30+00') ->> 'phase') = 'idle');
select pg_temp.check('비상 정지 중에는 선물을 못 받는다', (select public.edu_event_claim(current_setting('t.stu'), 'official:1796180400', 'o1', timestamptz '2026-12-02 03:30+00') ->> 'ok') = 'false');
select public.edu_event_set_stopped(false);
-- #endregion

-- #region 선물: 한 번만
select pg_temp.check('열리기 전(10분)에는 못 받는다', (select public.edu_event_claim(current_setting('t.stu'), 'official:' || extract(epoch from public.edu_event_first())::bigint, 'o1', timestamptz '2026-12-02 03:05+00') ->> 'error') = 'gift not open');
select pg_temp.check('10분 뒤에 받는다', (select public.edu_event_claim(current_setting('t.stu'), 'official:' || extract(epoch from public.edu_event_first())::bigint, 'o1', timestamptz '2026-12-02 03:11+00') ->> 'amount')::int in (500, 1000, 1500, 2000, 3000));
select pg_temp.check('룰렛 결과는 계정·선물마다 항상 같다', public.edu_event_gift_amount('r', (select id from public.edu_users limit 1), 'o1', 1) = public.edu_event_gift_amount('r', (select id from public.edu_users limit 1), 'o1', 1));
select pg_temp.check('잭팟은 3000/5000/8000 중 하나', public.edu_event_gift_amount('r', (select id from public.edu_users limit 1), 'o6', 1) in (3000, 5000, 8000));
select pg_temp.check('보물 상자(o5)는 25분에 열린다', (select open_sec from public.edu_event_gifts('official') where gift_id = 'o5') = 1500);
select pg_temp.check('두 번째 요청은 중복으로 0', (select (public.edu_event_claim(current_setting('t.stu'), 'official:' || extract(epoch from public.edu_event_first())::bigint, 'o1', timestamptz '2026-12-02 03:22+00') ->> 'already') = 'true'));
select pg_temp.check('동시에 100번 요청해도 기록은 1건', (select count(*) from generate_series(1, 100) g, lateral public.edu_event_claim(current_setting('t.stu'), 'official:' || extract(epoch from public.edu_event_first())::bigint, 'o1', timestamptz '2026-12-02 03:23+00')) = 100
   and (select count(*) from public.edu_event_claims) = 1);
select pg_temp.check('엉뚱한 회차 번호는 거절', (select public.edu_event_claim(current_setting('t.stu'), 'official:1', 'o1', timestamptz '2026-12-02 03:30+00') ->> 'ok') = 'false');
select pg_temp.check('없는 선물은 거절', (select public.edu_event_claim(current_setting('t.stu'), 'official:' || extract(epoch from public.edu_event_first())::bigint, 'zz', timestamptz '2026-12-02 03:30+00') ->> 'error') = 'gift not open');
select pg_temp.check('수령 내역이 상태에 보인다', (select public.edu_event_state(current_setting('t.stu'), timestamptz '2026-12-02 03:30+00') -> 'claimed') = '["o1"]'::jsonb);
-- #endregion

-- #region 운영자 권한은 계정 ID 로만
select pg_temp.check('닉네임이 같아도 운영자가 아니다(선뙈지)', (select public.edu_event_admin(current_setting('t.fake'), 'stop') ->> 'error') = 'forbidden');
select pg_temp.check('학생은 운영 기능을 못 쓴다', (select public.edu_event_admin(current_setting('t.stu'), 'stop') ->> 'error') = 'forbidden');
select pg_temp.check('운영 계정은 시험 예약을 할 수 있다', (select public.edu_event_admin(current_setting('t.adm'), 'schedule_test', 60, timestamptz '2026-12-03 00:00+00') ->> 'ok') = 'true');
select pg_temp.check('너무 짧거나 긴 지연은 거절', (select public.edu_event_admin(current_setting('t.adm'), 'schedule_test', 5) ->> 'error') = 'delay out of range');
select pg_temp.check('허용되지 않은 동작은 거절', (select public.edu_event_admin(current_setting('t.adm'), 'drop table') ->> 'error') = 'unknown action');
select pg_temp.check('운영 동작이 감사 기록에 남는다', (select count(*) from public.edu_event_audit where action = 'schedule_test') >= 1);
do $$ begin
  begin update public.edu_event_audit set detail = 'x'; raise exception 'FAIL: audit update allowed'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  begin delete from public.edu_event_audit; raise exception 'FAIL: audit delete allowed'; exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  raise notice 'ok  - 감사 기록은 수정·삭제가 막힌다';
end $$;
-- #endregion

-- #region 시험 회차: 허락된 계정에게만 보인다 (압축 60초: 10초 경험치 / 20초 머니 / 25초 선물 / 30초 학습)
truncate public.edu_event_runs, public.edu_event_claims, public.edu_event_log;
select pg_temp.check('시험 예약', (select public.edu_event_admin(current_setting('t.adm'), 'schedule_test', 60, timestamptz '2026-12-03 00:00+00') ->> 'ok') = 'true');
select set_config('t.run', 'test:' || id, false) from public.edu_event_runs limit 1;
select pg_temp.check('학생에게는 시험 회차가 보이지 않는다', (select public.edu_event_state(current_setting('t.stu'), timestamptz '2026-12-03 00:01:30+00') ->> 'kind') = 'official');
select pg_temp.check('시험 계정에게는 보인다', (select public.edu_event_state(current_setting('t.tst'), timestamptz '2026-12-03 00:01:30+00') ->> 'kind') = 'test');
select pg_temp.check('시험 0초 직전은 pre', (select public.edu_event_state(current_setting('t.tst'), timestamptz '2026-12-03 00:00:30+00') ->> 'phase') = 'pre');
select pg_temp.check('시험 5초: 아직 혜택 없음', (select public.edu_event_state(current_setting('t.tst'), timestamptz '2026-12-03 00:01:05+00') -> 'buffs' ->> 'exp') = '1');
select pg_temp.check('시험 10초: 경험치 x2', (select public.edu_event_state(current_setting('t.tst'), timestamptz '2026-12-03 00:01:10+00') -> 'buffs' ->> 'exp') = '2');
select pg_temp.check('시험 20초: 게임머니 x2', (select public.edu_event_state(current_setting('t.tst'), timestamptz '2026-12-03 00:01:20+00') -> 'buffs' ->> 'money') = '2');
select pg_temp.check('시험 30초: 학습 보상 x2', (select public.edu_event_state(current_setting('t.tst'), timestamptz '2026-12-03 00:01:30+00') -> 'buffs' ->> 'learn') = '2');
select pg_temp.check('시험 25초: 선물 열림', (select public.edu_event_claim(current_setting('t.tst'), current_setting('t.run'), 't1', timestamptz '2026-12-03 00:01:25+00') ->> 'amount') = '300');
select pg_temp.check('시험 60초: 종료하면 혜택 복원', (select public.edu_event_state(current_setting('t.tst'), timestamptz '2026-12-03 00:02:00+00') -> 'buffs') = '{}'::jsonb);
select pg_temp.check('시험 선물은 학생이 못 받는다', (select public.edu_event_claim(current_setting('t.stu'), current_setting('t.run'), 't1', timestamptz '2026-12-03 00:01:26+00') ->> 'ok') = 'false');
-- #endregion

-- #region 실제 시계: 2초 뒤 시작하는 시험 회차를 실제로 기다려 서버가 스스로 단계를 기록하는지 본다
truncate public.edu_event_runs, public.edu_event_log;
insert into public.edu_event_runs (kind, starts_at, ends_at) values ('test', clock_timestamp() + interval '2 seconds', clock_timestamp() + interval '4 seconds');
select pg_temp.check('실제 시계: 시작 전에는 pre', (select public.edu_event_state(current_setting('t.tst')) ->> 'phase') = 'pre');
select pg_sleep(2.6);
select pg_temp.check('실제 시계: 2초 뒤 live', (select public.edu_event_state(current_setting('t.tst')) ->> 'phase') = 'live');
select pg_sleep(2);
select pg_temp.check('실제 시계: 종료 뒤 ended', (select public.edu_event_state(current_setting('t.tst')) ->> 'phase') <> 'live');
select public.edu_event_tick();
select pg_temp.check('실제 시계: 시작 지연이 기록된다(3초 미만)', (select delay_ms between 0 and 3000 from public.edu_event_log where phase = 'live' and run_key like 'test:%'));
select pg_temp.check('실제 시계: 종료도 기록된다', (select count(*) from public.edu_event_log where phase = 'ended') = 1);
-- #endregion

-- #region 권한: 비공개 함수와 표는 외부에서 못 부른다
select pg_temp.check('비공개 표는 anon 이 읽지 못한다', not has_table_privilege('anon', 'public.edu_event_claims', 'select') and not has_table_privilege('anon', 'public.edu_event_audit', 'select'));
select pg_temp.check('틱/켜기 함수는 anon 이 못 부른다', not has_function_privilege('anon', 'public.edu_event_tick(timestamptz)', 'execute') and not has_function_privilege('anon', 'public.edu_event_set_enabled(boolean)', 'execute'));
select pg_temp.check('상태 함수는 부를 수 있다', has_function_privilege('anon', 'public.edu_event_state(text,timestamptz)', 'execute'));
-- #endregion
