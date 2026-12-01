-- 1.2.0 추가 서버 기능 검사: 계정 삭제 · 교사 권한 · 칭찬 문구. 실패하면 예외로 멈춘다.
\set ON_ERROR_STOP on
set client_min_messages = notice;

create or replace function pg_temp.check(name text, cond boolean) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', name; end if;
  raise notice 'ok  - %', name;
end $$;

truncate public.edu_users, public.scores cascade;

-- 계정 4개: 학생 둘(같은 반), 다른 반 학생, 교사
select public.edu_register('학생가','abc123'), public.edu_register('학생나','abc123'), public.edu_register('학생다','abc123'), public.edu_register('교사','abc123');
create temp table tk as
  select (public.edu_login('학생가','abc123')::jsonb ->> 'token') as a,
         (public.edu_login('학생나','abc123')::jsonb ->> 'token') as b,
         (public.edu_login('학생다','abc123')::jsonb ->> 'token') as c,
         (public.edu_login('교사','abc123')::jsonb ->> 'token') as t;
select set_config('t.a', a, false), set_config('t.b', b, false), set_config('t.c', c, false), set_config('t.t', t, false) from tk;

select public.edu_profile_put(current_setting('t.a'), '{"school":{"code":"T:1","name":"시험초"},"grade":4,"className":"1","studentNo":1,"nickname":"가","rankingConsent":true}');
select public.edu_profile_put(current_setting('t.b'), '{"school":{"code":"T:1","name":"시험초"},"grade":4,"className":"1","studentNo":2,"nickname":"나","rankingConsent":true}');
select public.edu_profile_put(current_setting('t.c'), '{"school":{"code":"T:1","name":"시험초"},"grade":4,"className":"2","studentNo":3,"nickname":"다","rankingConsent":true}');
select public.edu_submit_solve(current_setting('t.a'), 'math', 50, 3, 1, true);
select public.edu_submit_solve(current_setting('t.b'), 'math', 40, 3, 1, true);
select public.edu_submit_solve(current_setting('t.c'), 'math', 30, 3, 1, true);
select set_config('t.ua', id::text, false) from public.edu_users where username_key = '학생가';
select set_config('t.ub', id::text, false) from public.edu_users where username_key = '학생나';
select set_config('t.uc', id::text, false) from public.edu_users where username_key = '학생다';

-- #region 교사 권한
select pg_temp.check('교사로 지정 전에는 학급 목록이 비어 있다', (select public.edu_teacher_classes(current_setting('t.t'))::jsonb -> 'classes') = '[]'::jsonb);
select pg_temp.check('교사 아닌 학생은 학급 현황을 못 본다', (select public.edu_class_report(current_setting('t.a'),'T:1',4,'1')::jsonb ->> 'error') = 'not a teacher of this class');
insert into public.edu_teachers (user_id, school_code, grade, class_name) select id, 'T:1', 4, '1' from public.edu_users where username_key = '교사';
select pg_temp.check('지정된 교사는 자기 학급 목록을 본다', (select public.edu_teacher_classes(current_setting('t.t'))::jsonb -> 'classes' -> 0 ->> 'class_name') = '1');
select pg_temp.check('교사는 자기 반 학생 기록만 본다(2명)', (select jsonb_array_length(public.edu_class_report(current_setting('t.t'),'T:1',4,'1')::jsonb -> 'rows')) = 2);
select pg_temp.check('다른 반은 못 본다', (select public.edu_class_report(current_setting('t.t'),'T:1',4,'2')::jsonb ->> 'error') = 'not a teacher of this class');
select pg_temp.check('열쇠가 틀리면 거절', (select public.edu_class_report('nope','T:1',4,'1')::jsonb ->> 'error') = 'session not found');
select pg_temp.check('교사가 자기 반 학생의 별명을 지운다', (select public.edu_teacher_clear_nickname(current_setting('t.t'), current_setting('t.ua'))::jsonb ->> 'ok') = 'true');
select pg_temp.check('  → 별명이 실제로 비었다', (select nickname from public.scores where uid = current_setting('t.ua')) = '');
select pg_temp.check('다른 반 학생의 별명은 못 지운다', (select public.edu_teacher_clear_nickname(current_setting('t.t'), current_setting('t.uc'))::jsonb ->> 'error') = 'not a teacher of this student');
select pg_temp.check('  → 별명이 그대로다', (select nickname from public.scores where uid = current_setting('t.uc')) = '다');
select pg_temp.check('학생은 별명을 못 지운다', (select public.edu_teacher_clear_nickname(current_setting('t.a'), current_setting('t.ub'))::jsonb ->> 'error') = 'not a teacher of this student');
-- #endregion

-- #region 칭찬 문구
select pg_temp.check('같은 반 친구에게 보낸다', (select public.edu_send_praise(current_setting('t.a'), current_setting('t.ub'), 2)::jsonb ->> 'ok') = 'true');
select pg_temp.check('자기 자신에게는 못 보낸다', (select public.edu_send_praise(current_setting('t.a'), current_setting('t.ua'), 2)::jsonb ->> 'error') = 'cannot send to yourself');
select pg_temp.check('다른 반에게는 못 보낸다', (select public.edu_send_praise(current_setting('t.a'), current_setting('t.uc'), 2)::jsonb ->> 'error') = 'not in the same class');
select pg_temp.check('정해진 번호 밖의 문구는 거절', (select public.edu_send_praise(current_setting('t.a'), current_setting('t.ub'), 8)::jsonb ->> 'error') = 'invalid phrase');
select pg_temp.check('대상이 uuid 모양이 아니면 거절', (select public.edu_send_praise(current_setting('t.a'), 'x; drop table', 1)::jsonb ->> 'error') = 'invalid target');
select pg_temp.check('열쇠가 틀리면 거절', (select public.edu_send_praise('nope', current_setting('t.ub'), 1)::jsonb ->> 'error') = 'session not found');
select public.edu_send_praise(current_setting('t.a'), current_setting('t.ub'), 3);
select public.edu_send_praise(current_setting('t.a'), current_setting('t.ub'), 4);
select pg_temp.check('한 친구에게 하루 3번까지', (select public.edu_send_praise(current_setting('t.a'), current_setting('t.ub'), 1)::jsonb ->> 'error') = 'too many for this friend');
select pg_temp.check('받은 칭찬을 본다(3개, 보낸 사람 번호 포함)', (select jsonb_array_length(public.edu_my_praise(current_setting('t.b'))::jsonb -> 'items')) = 3
  and (select public.edu_my_praise(current_setting('t.b'))::jsonb -> 'items' -> 0 ->> 'student_no') = '1');
select pg_temp.check('안 받은 사람은 비어 있다', (select public.edu_my_praise(current_setting('t.c'))::jsonb -> 'items') = '[]'::jsonb);
-- #endregion

-- #region 주간 반 대항전
select pg_temp.check('이번 주 반별 합계: 4학년 1반 90점(2명), 2반 30점(1명)', (
  select (j -> 'rows' -> 0 ->> 'class_name') = '1' and (j -> 'rows' -> 0 ->> 'points') = '90' and (j -> 'rows' -> 0 ->> 'students') = '2'
     and (j -> 'rows' -> 1 ->> 'class_name') = '2' and (j -> 'rows' -> 1 ->> 'points') = '30'
    from (select public.edu_weekly_class_totals('T:1')::jsonb as j) x));
select pg_temp.check('주차 키 형식', public.edu_weekly_key() ~ '^[0-9]{4}-W[0-9]{2}$');
update public.scores set points = points + 10 where uid = current_setting('t.uc');
select pg_temp.check('점수가 오르면 증가분만 더해진다(2반 40점)', (select public.edu_weekly_class_totals('T:1')::jsonb -> 'rows' -> 1 ->> 'points') = '40');
update public.scores set points = points - 5 where uid = current_setting('t.uc');
select pg_temp.check('점수가 줄어도 주간 합계는 줄지 않는다', (select public.edu_weekly_class_totals('T:1')::jsonb -> 'rows' -> 1 ->> 'points') = '40');
select pg_temp.check('다른 학교는 비어 있다', (select public.edu_weekly_class_totals('OTHER')::jsonb -> 'rows') = '[]'::jsonb);
select pg_temp.check('지난 주(없는 주)는 비어 있다', (select public.edu_weekly_class_totals('T:1', '2020-W01')::jsonb -> 'rows') = '[]'::jsonb);
select pg_temp.check('평균이 높은 반이 먼저: 1반 평균45 > 2반 평균40', (select public.edu_weekly_class_totals('T:1')::jsonb -> 'rows' -> 0 ->> 'average') = '45');
-- #endregion

-- #region 계정 삭제
select pg_temp.check('비밀번호가 틀리면 삭제하지 않는다', (select public.edu_delete_account(current_setting('t.a'), 'wrong1')::jsonb ->> 'error') = 'password doesn''t match');
select pg_temp.check('  → 계정이 남아 있다', exists (select 1 from public.edu_users where username_key = '학생가'));
select pg_temp.check('열쇠가 틀리면 거절', (select public.edu_delete_account('nope', 'abc123')::jsonb ->> 'error') = 'session not found');
select pg_temp.check('올바른 비밀번호면 삭제된다', (select public.edu_delete_account(current_setting('t.a'), 'abc123')::jsonb ->> 'ok') = 'true');
select pg_temp.check('계정이 사라졌다', not exists (select 1 from public.edu_users where username_key = '학생가'));
select pg_temp.check('랭킹 기록도 사라졌다', not exists (select 1 from public.scores where uid = current_setting('t.ua')));
select pg_temp.check('보낸 칭찬도 함께 사라졌다', (select jsonb_array_length(public.edu_my_praise(current_setting('t.b'))::jsonb -> 'items')) = 0);
select pg_temp.check('삭제한 계정의 열쇠는 더 못 쓴다', (select public.edu_delete_account(current_setting('t.a'), 'abc123')::jsonb ->> 'error') = 'session not found');
select pg_temp.check('주간 기록도 함께 사라졌다', not exists (select 1 from public.edu_weekly where uid = current_setting('t.ua')));
select pg_temp.check('다른 사람 기록은 그대로', exists (select 1 from public.scores where uid = current_setting('t.ub')) and exists (select 1 from public.scores where uid = current_setting('t.uc')));
-- #endregion
