-- 1.2.0 추가 서버 기능 검사: 계정 삭제 · 교사 권한 · 칭찬 문구. 실패하면 예외로 멈춘다.
\set ON_ERROR_STOP on
set client_min_messages = notice;

create or replace function pg_temp.check(name text, cond boolean) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', name; end if;
  raise notice 'ok  - %', name;
end $$;

truncate public.edu_users, public.scores, public.edu_weekly, public.edu_monthly cascade;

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

-- #region 선생님 문제 은행
select pg_temp.check('교사 아닌 학생은 문제를 올릴 수 없다', (select public.edu_bank_put(current_setting('t.b'),'T:1',4,'1','[]'::jsonb)::jsonb ->> 'error') = 'not a teacher of this class');
select pg_temp.check('교사라도 다른 반에는 올릴 수 없다', (select public.edu_bank_put(current_setting('t.t'),'T:1',4,'2','[]'::jsonb)::jsonb ->> 'error') = 'not a teacher of this class');
select pg_temp.check('열쇠가 틀리면 거절(올리기)', (select public.edu_bank_put('nope','T:1',4,'1','[]'::jsonb)::jsonb ->> 'error') = 'session not found');
select pg_temp.check('선택형 + 숫자형 문제를 올린다(2개)', (select public.edu_bank_put(current_setting('t.t'),'T:1',4,'1',
  '[{"prompt":"우리 반 이름은?","choices":["해님","달님","별님"],"answer":0,"hint":"밝은 것","explanation":"해님반"},{"prompt":"3+4=","answer":7}]'::jsonb)::jsonb ->> 'count') = '2');
select pg_temp.check('같은 반 학생은 문제를 받는다(2개, 선택지·정답 번호 포함)', (select jsonb_array_length(public.edu_bank_for_me(current_setting('t.b'))::jsonb -> 'items')) = 2
  and (select public.edu_bank_for_me(current_setting('t.b'))::jsonb -> 'items' -> 0 -> 'choices' ->> 1) = '달님'
  and (select public.edu_bank_for_me(current_setting('t.b'))::jsonb -> 'items' -> 1 ->> 'answer') = '7');
select pg_temp.check('다른 반 학생은 받지 못한다', (select public.edu_bank_for_me(current_setting('t.c'))::jsonb -> 'items') = '[]'::jsonb);
select pg_temp.check('열쇠가 틀리면 거절(받기)', (select public.edu_bank_for_me('nope')::jsonb ->> 'error') = 'session not found');
select pg_temp.check('잘못된 문제가 하나라도 있으면 거절(정답 번호가 선택지 밖)', (select public.edu_bank_put(current_setting('t.t'),'T:1',4,'1',
  '[{"prompt":"좋은 문제","answer":1},{"prompt":"나쁜 문제","choices":["가","나"],"answer":5}]'::jsonb)::jsonb ->> 'error') = 'invalid item');
select pg_temp.check('  → 이전 문제 2개가 그대로 남아 있다', (select count(*) from public.edu_questions where school_code = 'T:1' and class_name = '1') = 2);
select pg_temp.check('선택지가 1개뿐이면 거절', (select public.edu_bank_put(current_setting('t.t'),'T:1',4,'1','[{"prompt":"x","choices":["하나"],"answer":0}]'::jsonb)::jsonb ->> 'error') = 'invalid item');
select pg_temp.check('선택지가 5개면 거절', (select public.edu_bank_put(current_setting('t.t'),'T:1',4,'1','[{"prompt":"x","choices":["1","2","3","4","5"],"answer":0}]'::jsonb)::jsonb ->> 'error') = 'invalid item');
select pg_temp.check('정답이 숫자가 아니면 거절', (select public.edu_bank_put(current_setting('t.t'),'T:1',4,'1','[{"prompt":"x","answer":"abc"}]'::jsonb)::jsonb ->> 'error') = 'invalid item');
select pg_temp.check('문제 글이 비었으면 거절', (select public.edu_bank_put(current_setting('t.t'),'T:1',4,'1','[{"prompt":"","answer":1}]'::jsonb)::jsonb ->> 'error') = 'invalid item');
select pg_temp.check('문제 글이 200자를 넘으면 거절', (select public.edu_bank_put(current_setting('t.t'),'T:1',4,'1', jsonb_build_array(jsonb_build_object('prompt', repeat('가', 201), 'answer', 1)))::jsonb ->> 'error') = 'invalid item');
select pg_temp.check('배열이 아니면 거절', (select public.edu_bank_put(current_setting('t.t'),'T:1',4,'1','{"a":1}'::jsonb)::jsonb ->> 'error') = 'invalid items');
select pg_temp.check('201문제는 거절', (select public.edu_bank_put(current_setting('t.t'),'T:1',4,'1', (select jsonb_agg(jsonb_build_object('prompt','p','answer',1)) from generate_series(1,201)))::jsonb ->> 'error') = 'invalid items');
select pg_temp.check('200문제는 올릴 수 있다', (select public.edu_bank_put(current_setting('t.t'),'T:1',4,'1', (select jsonb_agg(jsonb_build_object('prompt','p'||g,'answer',g)) from generate_series(1,200) g))::jsonb ->> 'count') = '200');
select pg_temp.check('  → 새로 올리면 이전 것을 통째로 바꾼다(200개)', (select count(*) from public.edu_questions where school_code = 'T:1' and class_name = '1') = 200);
select pg_temp.check('빈 목록을 올리면 비운다', (select public.edu_bank_put(current_setting('t.t'),'T:1',4,'1','[]'::jsonb)::jsonb ->> 'count') = '0');
select pg_temp.check('  → 학생에게도 비어 있다', (select jsonb_array_length(public.edu_bank_for_me(current_setting('t.b'))::jsonb -> 'items')) = 0);
select pg_temp.check('SQL 주입 같은 글은 그냥 글자로 저장된다', (select public.edu_bank_put(current_setting('t.t'),'T:1',4,'1','[{"prompt":"x''); drop table public.scores; --","answer":1}]'::jsonb)::jsonb ->> 'count') = '1');
select pg_temp.check('  → 표가 그대로 있고 글자도 그대로다', exists (select 1 from public.scores) and (select prompt from public.edu_questions where school_code = 'T:1' and class_name = '1' limit 1) like 'x%drop table%');
-- #endregion

-- #region 학급 공지
select pg_temp.check('학생은 공지를 올릴 수 없다', (select public.edu_notice_post(current_setting('t.b'),'T:1',4,'1','안녕')::jsonb ->> 'error') = 'not a teacher of this class');
select pg_temp.check('다른 반에는 올릴 수 없다', (select public.edu_notice_post(current_setting('t.t'),'T:1',4,'2','안녕')::jsonb ->> 'error') = 'not a teacher of this class');
select pg_temp.check('열쇠가 틀리면 거절(공지)', (select public.edu_notice_post('nope','T:1',4,'1','안녕')::jsonb ->> 'error') = 'session not found');
select pg_temp.check('빈 공지는 거절', (select public.edu_notice_post(current_setting('t.t'),'T:1',4,'1','   ')::jsonb ->> 'error') = 'invalid body');
select pg_temp.check('121자 공지는 거절', (select public.edu_notice_post(current_setting('t.t'),'T:1',4,'1', repeat('가',121))::jsonb ->> 'error') = 'invalid body');
select pg_temp.check('교사가 공지를 올린다', (select public.edu_notice_post(current_setting('t.t'),'T:1',4,'1','내일은 체험학습 날이에요')::jsonb ->> 'ok') = 'true');
select pg_temp.check('같은 반 학생이 공지를 본다', (select public.edu_notice_for_me(current_setting('t.b'))::jsonb -> 'items' -> 0 ->> 'body') = '내일은 체험학습 날이에요');
select pg_temp.check('다른 반 학생은 못 본다', (select public.edu_notice_for_me(current_setting('t.c'))::jsonb -> 'items') = '[]'::jsonb);
select pg_temp.check('열쇠가 틀리면 거절(보기)', (select public.edu_notice_for_me('nope')::jsonb ->> 'error') = 'session not found');
select public.edu_notice_post(current_setting('t.t'),'T:1',4,'1','공지 '||g) from generate_series(1,6) g;
select pg_temp.check('최근 5개만 보인다(가장 새 것이 먼저)', (select jsonb_array_length(public.edu_notice_for_me(current_setting('t.b'))::jsonb -> 'items')) = 5
  and (select public.edu_notice_for_me(current_setting('t.b'))::jsonb -> 'items' -> 0 ->> 'body') = '공지 6');
select pg_temp.check('하루에 20개를 넘기면 거절', (select count(*) from generate_series(1,20) g where (public.edu_notice_post(current_setting('t.t'),'T:1',4,'1','도배 '||g)::jsonb ->> 'error') = 'too many today') >= 1);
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

-- #region 월간 MVP
select pg_temp.check('이번 달 반별 MVP: 1반은 학생가(90점 중 50), 2반은 학생다', (
  select (j -> 'rows' -> 0 ->> 'class_name') = '1' and (j -> 'rows' -> 0 ->> 'student_no') = '1'
     and (j -> 'rows' -> 1 ->> 'class_name') = '2' and (j -> 'rows' -> 1 ->> 'student_no') = '3'
    from (select public.edu_month_mvp('T:1')::jsonb as j) x));
select pg_temp.check('월 키 형식', (select public.edu_month_mvp('T:1')::jsonb ->> 'month') ~ '^[0-9]{4}-[0-9]{2}$');
select pg_temp.check('다른 학교는 비어 있다', (select public.edu_month_mvp('OTHER')::jsonb -> 'rows') = '[]'::jsonb);
select pg_temp.check('지난 달(기록 없음)은 비어 있다', (select public.edu_month_mvp('T:1','2020-01')::jsonb -> 'rows') = '[]'::jsonb);
update public.scores set points = points + 500 where uid = current_setting('t.ub');
select pg_temp.check('점수가 오른 학생이 1반 MVP 가 된다', (select public.edu_month_mvp('T:1')::jsonb -> 'rows' -> 0 ->> 'student_no') = '2');
-- #endregion

-- #region 접속 현황(관리자)
select pg_temp.check('신호가 없으면 접속자가 없다', (select count(*) from public.edu_admin_online()) = 0);
select pg_temp.check('열쇠가 틀리면 신호를 거절한다', (select public.edu_heartbeat('nope')::jsonb ->> 'error') = 'session not found');
select pg_temp.check('학생이 신호를 보낸다', (select public.edu_heartbeat(current_setting('t.b'))::jsonb ->> 'ok') = 'true');
select pg_temp.check('  → 접속자 1명(학생나, 학교·반·번호 포함)', (select count(*) from public.edu_admin_online()) = 1
  and (select username from public.edu_admin_online()) = '학생나'
  and (select student_no from public.edu_admin_online()) = '2'
  and (select school from public.edu_admin_online()) = '시험초');
select pg_temp.check('  → 몇 초 전인지 나온다(0~5초)', (select seconds_ago from public.edu_admin_online()) between 0 and 5);
select public.edu_heartbeat(current_setting('t.c'));
select pg_temp.check('두 번째 학생도 잡힌다(2명, 최근 순서)', (select count(*) from public.edu_admin_online()) = 2
  and (select username from public.edu_admin_online() limit 1) = '학생다');
select pg_temp.check('요약 숫자: 3분 안 2명, 전체 계정 수 포함', (select public.edu_admin_stats()::jsonb ->> 'online_3min') = '2'
  and (select (public.edu_admin_stats()::jsonb ->> 'total_users')::int) >= 3);
-- 시간이 지난 것처럼 만들어 본다
update public.edu_users set last_seen_at = now() - interval '5 minutes' where username_key = '학생나';
select pg_temp.check('5분 전 신호는 3분 기준에서 빠지고 10분 기준에서는 보인다', (select count(*) from public.edu_admin_online(3)) = 1 and (select count(*) from public.edu_admin_online(10)) = 2);
select pg_temp.check('요약: 3분 1명 · 10분 2명 · 24시간 2명', (select public.edu_admin_stats()::jsonb ->> 'online_3min') = '1'
  and (select public.edu_admin_stats()::jsonb ->> 'online_10min') = '2' and (select public.edu_admin_stats()::jsonb ->> 'active_24h') = '2');
update public.edu_users set last_seen_at = now() - interval '30 minutes' where username_key = '학생나';
select pg_temp.check('분 수는 1~1440 으로 보정된다(0, 음수, 너무 큰 값도 오류 없이)', (select count(*) from public.edu_admin_online(0)) >= 0 and (select count(*) from public.edu_admin_online(-5)) >= 0 and (select count(*) from public.edu_admin_online(999999)) = 2 and (select count(*) from public.edu_admin_online(null)) >= 0);
-- 30초 제한: 방금 보낸 신호는 다시 보내도 시각이 바뀌지 않는다
select public.edu_heartbeat(current_setting('t.c'));
create temp table hb as select last_seen_at as t1 from public.edu_users where username_key = '학생다';
select public.edu_heartbeat(current_setting('t.c'));
select pg_temp.check('30초 안에 또 보내도 시각을 바꾸지 않는다(부하 방지)', (select last_seen_at from public.edu_users where username_key = '학생다') = (select t1 from hb));
-- 권한: 학생(anon)·로그인 사용자(authenticated)는 관리자 함수를 부를 수 없다
do $$
declare ok_anon boolean := true; ok_auth boolean := true;
begin
  begin
    set local role anon;
    perform * from public.edu_admin_online();
  exception when insufficient_privilege then ok_anon := false;
  end;
  reset role;
  begin
    set local role authenticated;
    perform public.edu_admin_stats();
  exception when insufficient_privilege then ok_auth := false;
  end;
  reset role;
  if ok_anon or ok_auth then
    raise exception 'FAIL: 관리자 함수를 학생 권한으로 부를 수 있다 (anon=%, authenticated=%)', ok_anon, ok_auth;
  end if;
  raise notice 'ok  - 관리자 함수는 anon · authenticated 가 부를 수 없다';
end $$;
do $$
declare ok boolean := false;
begin
  set local role anon;
  perform public.edu_heartbeat('x');   -- 학생용 신호 함수는 anon 이 불러야 한다
  ok := true;
  reset role;
  if not ok then raise exception 'FAIL: heartbeat 를 anon 이 못 부른다'; end if;
  raise notice 'ok  - heartbeat 는 anon 이 부를 수 있다';
end $$;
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
select pg_temp.check('월간 기록도 함께 사라졌다', not exists (select 1 from public.edu_monthly where uid = current_setting('t.ua')));
select pg_temp.check('주간 기록도 함께 사라졌다', not exists (select 1 from public.edu_weekly where uid = current_setting('t.ua')));
select pg_temp.check('다른 사람 기록은 그대로', exists (select 1 from public.scores where uid = current_setting('t.ub')) and exists (select 1 from public.scores where uid = current_setting('t.uc')));
-- #endregion
