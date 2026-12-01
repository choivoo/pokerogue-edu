-- 1.2.0 추가 서버 기능: 계정 삭제 · 교사 권한 · 칭찬 문구(스티커)
-- schema.sql 을 먼저 실행한 뒤 이 파일 전체를 SQL Editor 에서 Run 하세요. (두 번 실행해도 안전합니다)

-- #region 교사 권한 (운영자가 SQL 로 지정한 계정만 교사)
-- 교사 지정 방법(운영자만, SQL Editor):
--   insert into public.edu_teachers (user_id, school_code, grade, class_name)
--   select id, '교육청코드:학교코드', 4, '1' from public.edu_users where username_key = lower('교사계정');
create table if not exists public.edu_teachers (
  user_id     uuid not null references public.edu_users (id) on delete cascade,
  school_code text not null,
  grade       int  not null check (grade between 1 and 6),
  class_name  text not null check (char_length(class_name) between 1 and 8),
  primary key (user_id, school_code, grade, class_name)
);

-- 칭찬 문구: 정해진 문구 번호만 보낼 수 있다 (자유 글 없음)
create table if not exists public.edu_praise (
  id         bigint generated always as identity primary key,
  from_uid   uuid not null references public.edu_users (id) on delete cascade,
  to_uid     uuid not null references public.edu_users (id) on delete cascade,
  phrase     int  not null check (phrase between 0 and 7),
  created_at timestamptz not null default now()
);
create index if not exists edu_praise_to_idx   on public.edu_praise (to_uid, created_at desc);
create index if not exists edu_praise_from_idx on public.edu_praise (from_uid, created_at desc);

alter table public.edu_teachers enable row level security;
alter table public.edu_praise   enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.edu_teachers, public.edu_praise from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.edu_teachers, public.edu_praise from authenticated;
  end if;
end $$;
-- #endregion

-- #region 주간 반 대항전: 점수가 오를 때마다 이번 주 증가분을 따로 쌓는다 (scores 의 점수 변화를 트리거가 지켜본다)
create table if not exists public.edu_weekly (
  uid         text not null,
  week        text not null,          -- 예: 2026-W49 (한국 시간 기준 월요일 시작)
  school_code text not null,
  grade       int  not null,
  class_name  text not null,
  points      int  not null default 0 check (points >= 0),
  primary key (uid, week)
);
create index if not exists edu_weekly_class_idx on public.edu_weekly (school_code, week, grade, class_name);
alter table public.edu_weekly enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.edu_weekly from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.edu_weekly from authenticated;
  end if;
end $$;

create or replace function public.edu_weekly_key(p_at timestamptz default now())
returns text
language sql
immutable
as $$ select to_char(p_at at time zone 'Asia/Seoul', 'IYYY-"W"IW') $$;

-- 월별 증가분 (월간 MVP 용): 한국 시간 기준으로 점수가 오른 달에 쌓는다 (주가 달을 걸쳐도 정확하다)
create table if not exists public.edu_monthly (
  uid         text not null,
  month       text not null,          -- 예: 2026-12
  school_code text not null,
  grade       int  not null,
  class_name  text not null,
  points      int  not null default 0 check (points >= 0),
  primary key (uid, month)
);
create index if not exists edu_monthly_class_idx on public.edu_monthly (school_code, month, grade, class_name);
alter table public.edu_monthly enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.edu_monthly from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.edu_monthly from authenticated;
  end if;
end $$;

create or replace function public.edu_scores_weekly_trg()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_delta int := case when tg_op = 'INSERT' then new.points else new.points - old.points end;
begin
  if v_delta > 0 then
    insert into public.edu_weekly (uid, week, school_code, grade, class_name, points)
    values (new.uid, public.edu_weekly_key(), new.school_code, new.grade, new.class_name, v_delta)
    on conflict (uid, week) do update
      set points = public.edu_weekly.points + v_delta,
          school_code = excluded.school_code, grade = excluded.grade, class_name = excluded.class_name;
    insert into public.edu_monthly (uid, month, school_code, grade, class_name, points)
    values (new.uid, to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM'), new.school_code, new.grade, new.class_name, v_delta)
    on conflict (uid, month) do update
      set points = public.edu_monthly.points + v_delta,
          school_code = excluded.school_code, grade = excluded.grade, class_name = excluded.class_name;
  end if;
  return new;
end $$;

drop trigger if exists edu_scores_weekly on public.scores;
create trigger edu_scores_weekly after insert or update of points on public.scores
  for each row execute function public.edu_scores_weekly_trg();

-- 같은 학교의 반별 주간 점수 (기본: 이번 주). 한 반의 학생 수가 달라도 공평하게 1인당 평균도 함께 준다.
create or replace function public.edu_weekly_class_totals(p_school_code text, p_week text default null)
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object('week', coalesce(p_week, public.edu_weekly_key()), 'rows', coalesce(json_agg(r order by r.average desc, r.points desc), '[]'::json))
    from (
      select grade, class_name, sum(points)::int as points, count(*)::int as students, (sum(points) / count(*))::int as average
        from public.edu_weekly
       where school_code = p_school_code and week = coalesce(p_week, public.edu_weekly_key()) and points > 0
       group by grade, class_name
    ) r
$$;
-- #endregion

-- #region 계정 삭제: 비밀번호를 다시 확인한 뒤 계정·세이브·랭킹·협동 기록을 모두 지운다
create or replace function public.edu_delete_account(p_token text, p_password text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_id   uuid := public.edu_user_from_token(p_token);
  v_hash text;
begin
  if v_id is null then
    return json_build_object('ok', false, 'error', 'session not found');
  end if;
  select password_hash into v_hash from public.edu_users where id = v_id;
  if v_hash is null or v_hash <> crypt(coalesce(p_password, ''), v_hash) then
    return json_build_object('ok', false, 'error', 'password doesn''t match');
  end if;
  delete from public.edu_weekly where uid = v_id::text;
  delete from public.edu_monthly where uid = v_id::text;
  delete from public.scores where uid = v_id::text;
  delete from public.edu_users where id = v_id;  -- 세션 · 세이브 · 교사 · 칭찬 · 협동 기록은 함께 지워진다(cascade)
  return json_build_object('ok', true);
end $$;
-- #endregion

-- #region 교사: 내 학급 목록 · 학급 현황 · 부적절한 별명 지우기
create or replace function public.edu_teacher_classes(p_token text)
returns json
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_id uuid := public.edu_user_from_token(p_token);
begin
  if v_id is null then
    return json_build_object('ok', false, 'error', 'session not found');
  end if;
  return json_build_object('ok', true, 'classes', coalesce((
    select json_agg(json_build_object('school_code', school_code, 'grade', grade, 'class_name', class_name) order by grade, class_name)
      from public.edu_teachers where user_id = v_id), '[]'::json));
end $$;

create or replace function public.edu_class_report(p_token text, p_school_code text, p_grade int, p_class_name text)
returns json
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_id uuid := public.edu_user_from_token(p_token);
begin
  if v_id is null then
    return json_build_object('ok', false, 'error', 'session not found');
  end if;
  if not exists (select 1 from public.edu_teachers
                  where user_id = v_id and school_code = p_school_code and grade = p_grade and class_name = p_class_name) then
    return json_build_object('ok', false, 'error', 'not a teacher of this class');
  end if;
  return json_build_object('ok', true, 'rows', coalesce((
    select json_agg(to_jsonb(s) - 'updated_at' order by s.student_no, s.subject)
      from public.scores s
     where s.school_code = p_school_code and s.grade = p_grade and s.class_name = p_class_name), '[]'::json));
end $$;

create or replace function public.edu_teacher_clear_nickname(p_token text, p_uid text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_id uuid := public.edu_user_from_token(p_token);
  n int;
begin
  if v_id is null then
    return json_build_object('ok', false, 'error', 'session not found');
  end if;
  update public.scores s set nickname = ''
   where s.uid = p_uid
     and exists (select 1 from public.edu_teachers t
                  where t.user_id = v_id and t.school_code = s.school_code and t.grade = s.grade and t.class_name = s.class_name);
  get diagnostics n = row_count;
  if n = 0 then
    return json_build_object('ok', false, 'error', 'not a teacher of this student');
  end if;
  return json_build_object('ok', true);
end $$;
-- #endregion

-- #region 칭찬 문구: 같은 반 친구에게만, 한 사람에게 하루 3번 · 하루 전체 10번까지
create or replace function public.edu_send_praise(p_token text, p_to_uid text, p_phrase int)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_id uuid := public.edu_user_from_token(p_token);
  v_to uuid;
begin
  if v_id is null then
    return json_build_object('ok', false, 'error', 'session not found');
  end if;
  if p_phrase is null or p_phrase not between 0 and 7 then
    return json_build_object('ok', false, 'error', 'invalid phrase');
  end if;
  if p_to_uid is null or p_to_uid !~ '^[0-9a-f-]{36}$' then
    return json_build_object('ok', false, 'error', 'invalid target');
  end if;
  v_to := p_to_uid::uuid;
  if v_to = v_id then
    return json_build_object('ok', false, 'error', 'cannot send to yourself');
  end if;
  -- 두 사람이 같은 학교·학년·반으로 랭킹에 올라 있어야 한다
  if not exists (
    select 1 from public.scores a join public.scores b
      on a.school_code = b.school_code and a.grade = b.grade and a.class_name = b.class_name
     where a.uid = v_id::text and b.uid = v_to::text
  ) then
    return json_build_object('ok', false, 'error', 'not in the same class');
  end if;
  if (select count(*) from public.edu_praise where from_uid = v_id and to_uid = v_to and created_at > now() - interval '1 day') >= 3 then
    return json_build_object('ok', false, 'error', 'too many for this friend');
  end if;
  if (select count(*) from public.edu_praise where from_uid = v_id and created_at > now() - interval '1 day') >= 10 then
    return json_build_object('ok', false, 'error', 'too many today');
  end if;
  insert into public.edu_praise (from_uid, to_uid, phrase) values (v_id, v_to, p_phrase);
  return json_build_object('ok', true);
end $$;

-- 받은 칭찬 문구 (보낸 사람의 별명 · 번호만 보인다, 최근 20개)
create or replace function public.edu_my_praise(p_token text)
returns json
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_id uuid := public.edu_user_from_token(p_token);
begin
  if v_id is null then
    return json_build_object('ok', false, 'error', 'session not found');
  end if;
  return json_build_object('ok', true, 'items', coalesce((
    select json_agg(x order by x.at desc) from (
      select p.phrase, p.created_at as at,
             (select s.nickname from public.scores s where s.uid = p.from_uid::text limit 1) as nickname,
             (select s.student_no from public.scores s where s.uid = p.from_uid::text limit 1) as student_no
        from public.edu_praise p where p.to_uid = v_id order by p.created_at desc limit 20) x), '[]'::json));
end $$;
-- #endregion

-- #region 선생님 문제 은행 (#12): 교사가 반별 문제를 올리고, 같은 반 학생이 받아 푼다
create table if not exists public.edu_questions (
  id          bigint generated always as identity primary key,
  teacher_id  uuid not null references public.edu_users (id) on delete cascade,
  school_code text not null,
  grade       int  not null check (grade between 1 and 6),
  class_name  text not null check (char_length(class_name) between 1 and 8),
  prompt      text not null check (char_length(prompt) between 1 and 200),
  choices     jsonb,                                  -- 선택형이면 문자열 2~4개, 숫자 입력형이면 null
  answer      int  not null,                          -- 선택형: 정답 번호(0부터), 숫자형: 정답 숫자
  hint        text not null default '' check (char_length(hint) <= 200),
  explanation text not null default '' check (char_length(explanation) <= 200),
  created_at  timestamptz not null default now()
);
create index if not exists edu_questions_class_idx on public.edu_questions (school_code, grade, class_name);
alter table public.edu_questions enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.edu_questions from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.edu_questions from authenticated;
  end if;
end $$;

-- 교사가 자기 반의 문제 은행을 통째로 바꾼다(빈 목록이면 비운다). 한 반에 최대 200문제.
create or replace function public.edu_bank_put(p_token text, p_school_code text, p_grade int, p_class_name text, p_items jsonb)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_id uuid := public.edu_user_from_token(p_token);
  it   jsonb;
  n    int := 0;
begin
  if v_id is null then
    return json_build_object('ok', false, 'error', 'session not found');
  end if;
  if not exists (select 1 from public.edu_teachers
                  where user_id = v_id and school_code = p_school_code and grade = p_grade and class_name = p_class_name) then
    return json_build_object('ok', false, 'error', 'not a teacher of this class');
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 200 then
    return json_build_object('ok', false, 'error', 'invalid items');
  end if;
  -- 먼저 전부 검사한다 (하나라도 틀리면 아무것도 바꾸지 않는다)
  for it in select * from jsonb_array_elements(p_items) loop
    if jsonb_typeof(it) <> 'object'
       or coalesce(char_length(it ->> 'prompt'), 0) not between 1 and 200
       or coalesce(char_length(it ->> 'hint'), 0) > 200
       or coalesce(char_length(it ->> 'explanation'), 0) > 200
       or (it ->> 'answer') !~ '^[0-9]{1,6}$' then
      return json_build_object('ok', false, 'error', 'invalid item', 'index', n);
    end if;
    if it -> 'choices' is not null and jsonb_typeof(it -> 'choices') <> 'null' then
      if jsonb_typeof(it -> 'choices') <> 'array'
         or jsonb_array_length(it -> 'choices') not between 2 and 4
         or (select bool_or(jsonb_typeof(c) <> 'string' or char_length(c #>> '{}') not between 1 and 40) from jsonb_array_elements(it -> 'choices') c)
         or (it ->> 'answer')::int >= jsonb_array_length(it -> 'choices') then
        return json_build_object('ok', false, 'error', 'invalid item', 'index', n);
      end if;
    end if;
    n := n + 1;
  end loop;
  delete from public.edu_questions where teacher_id = v_id and school_code = p_school_code and grade = p_grade and class_name = p_class_name;
  insert into public.edu_questions (teacher_id, school_code, grade, class_name, prompt, choices, answer, hint, explanation)
  select v_id, p_school_code, p_grade, p_class_name, x ->> 'prompt',
         case when jsonb_typeof(x -> 'choices') = 'array' then x -> 'choices' else null end,
         (x ->> 'answer')::int, coalesce(x ->> 'hint', ''), coalesce(x ->> 'explanation', '')
    from jsonb_array_elements(p_items) x;
  return json_build_object('ok', true, 'count', n);
end $$;

-- 학생(교사 포함)이 자기 반의 문제 은행을 받는다. 반은 계정에 저장된 학습 설정(학교·학년·반)으로 정한다.
create or replace function public.edu_bank_for_me(p_token text)
returns json
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_id uuid := public.edu_user_from_token(p_token);
  v_p  jsonb;
begin
  if v_id is null then
    return json_build_object('ok', false, 'error', 'session not found');
  end if;
  select profile into v_p from public.edu_users where id = v_id;
  if v_p is null or (v_p ->> 'grade') !~ '^[1-6]$' then
    return json_build_object('ok', true, 'items', '[]'::json);
  end if;
  return json_build_object('ok', true, 'items', coalesce((
    select json_agg(json_build_object('prompt', q.prompt, 'choices', q.choices, 'answer', q.answer, 'hint', q.hint, 'explanation', q.explanation) order by q.id)
      from public.edu_questions q
     where q.school_code = v_p #>> '{school,code}' and q.grade = (v_p ->> 'grade')::int and q.class_name = btrim(coalesce(v_p ->> 'className', ''))), '[]'::json));
end $$;
-- #endregion

-- #region 학급 공지 (#30): 교사가 반에 짧은 공지를 올리고, 같은 반 학생이 본다 (최근 5개)
create table if not exists public.edu_notices (
  id          bigint generated always as identity primary key,
  teacher_id  uuid not null references public.edu_users (id) on delete cascade,
  school_code text not null,
  grade       int  not null check (grade between 1 and 6),
  class_name  text not null check (char_length(class_name) between 1 and 8),
  body        text not null check (char_length(body) between 1 and 120),
  created_at  timestamptz not null default now()
);
create index if not exists edu_notices_class_idx on public.edu_notices (school_code, grade, class_name, created_at desc);
alter table public.edu_notices enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.edu_notices from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.edu_notices from authenticated;
  end if;
end $$;

create or replace function public.edu_notice_post(p_token text, p_school_code text, p_grade int, p_class_name text, p_body text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_id uuid := public.edu_user_from_token(p_token);
  v_body text := btrim(coalesce(p_body, ''));
begin
  if v_id is null then
    return json_build_object('ok', false, 'error', 'session not found');
  end if;
  if not exists (select 1 from public.edu_teachers
                  where user_id = v_id and school_code = p_school_code and grade = p_grade and class_name = p_class_name) then
    return json_build_object('ok', false, 'error', 'not a teacher of this class');
  end if;
  if char_length(v_body) not between 1 and 120 then
    return json_build_object('ok', false, 'error', 'invalid body');
  end if;
  -- 한 교사가 한 반에 하루 20개까지
  if (select count(*) from public.edu_notices where teacher_id = v_id and school_code = p_school_code and grade = p_grade
        and class_name = p_class_name and created_at > now() - interval '1 day') >= 20 then
    return json_build_object('ok', false, 'error', 'too many today');
  end if;
  insert into public.edu_notices (teacher_id, school_code, grade, class_name, body) values (v_id, p_school_code, p_grade, p_class_name, v_body);
  -- 오래된 공지는 반마다 최근 50개만 남긴다
  delete from public.edu_notices where id in (
    select id from public.edu_notices where school_code = p_school_code and grade = p_grade and class_name = p_class_name
     order by created_at desc, id desc offset 50);
  return json_build_object('ok', true);
end $$;

create or replace function public.edu_notice_for_me(p_token text)
returns json
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_id uuid := public.edu_user_from_token(p_token);
  v_p  jsonb;
begin
  if v_id is null then
    return json_build_object('ok', false, 'error', 'session not found');
  end if;
  select profile into v_p from public.edu_users where id = v_id;
  if v_p is null or (v_p ->> 'grade') !~ '^[1-6]$' then
    return json_build_object('ok', true, 'items', '[]'::json);
  end if;
  return json_build_object('ok', true, 'items', coalesce((
    select json_agg(x order by x.at desc) from (
      select n.body, n.created_at as at from public.edu_notices n
       where n.school_code = v_p #>> '{school,code}' and n.grade = (v_p ->> 'grade')::int and n.class_name = btrim(coalesce(v_p ->> 'className', ''))
       order by n.created_at desc, n.id desc limit 5) x), '[]'::json));
end $$;
-- #endregion

-- #region 월간 MVP (#135): 이번 달(한국 시간) 우리 학교 반별 1등 학생 — 주간 증가분을 월별로 합친다
create or replace function public.edu_month_mvp(p_school_code text, p_month text default null)
returns json
language sql
stable
security definer
set search_path = public
as $$
  with m as (select coalesce(p_month, to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM')) as month),
  ranked as (
    select mo.*, row_number() over (partition by mo.grade, mo.class_name order by mo.points desc, mo.uid) as rn
      from public.edu_monthly mo, m
     where mo.school_code = p_school_code and mo.month = m.month and mo.points > 0
  )
  select json_build_object('month', (select month from m), 'rows', coalesce(json_agg(json_build_object(
           'grade', r.grade, 'class_name', r.class_name, 'points', r.points,
           'nickname', (select s.nickname from public.scores s where s.uid = r.uid limit 1),
           'student_no', (select s.student_no from public.scores s where s.uid = r.uid limit 1)) order by r.grade, r.class_name), '[]'::json))
    from ranked r where r.rn = 1
$$;
-- #endregion

-- #region 접속 현황 (관리자용): 클라이언트가 1분마다 보내는 "살아 있음" 신호로 지금 접속 중인 사람을 센다
alter table public.edu_users add column if not exists last_seen_at timestamptz;

-- 학생 화면이 부른다: 로그인한 본인의 마지막 접속 시각만 갱신한다 (30초 안에 또 오면 무시)
create or replace function public.edu_heartbeat(p_token text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_id uuid := public.edu_user_from_token(p_token);
begin
  if v_id is null then
    return json_build_object('ok', false, 'error', 'session not found');
  end if;
  update public.edu_users set last_seen_at = now()
   where id = v_id and (last_seen_at is null or last_seen_at < now() - interval '30 seconds');
  return json_build_object('ok', true);
end $$;

-- 관리자 전용: 최근 N분(기본 3분) 안에 신호를 보낸 사람 목록. SQL Editor 에서만 부른다.
--   select * from public.edu_admin_online();      -- 최근 3분
--   select * from public.edu_admin_online(10);    -- 최근 10분
create or replace function public.edu_admin_online(p_minutes int default 3)
returns table (
  username     text,
  school       text,
  grade        text,
  class_name   text,
  student_no   text,
  nickname     text,
  last_seen_at timestamptz,
  seconds_ago  int
)
language sql
stable
security definer
set search_path = public
as $$
  select u.username,
         u.profile #>> '{school,name}',
         u.profile ->> 'grade',
         u.profile ->> 'className',
         u.profile ->> 'studentNo',
         u.profile ->> 'nickname',
         u.last_seen_at,
         extract(epoch from (now() - u.last_seen_at))::int
    from public.edu_users u
   where u.last_seen_at > now() - make_interval(mins => greatest(1, least(coalesce(p_minutes, 3), 1440)))
   order by u.last_seen_at desc
$$;

-- 관리자 전용: 접속 요약 숫자 (이름 없음)
--   select public.edu_admin_stats();
create or replace function public.edu_admin_stats()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'online_3min',  (select count(*) from public.edu_users where last_seen_at > now() - interval '3 minutes'),
    'online_10min', (select count(*) from public.edu_users where last_seen_at > now() - interval '10 minutes'),
    'active_24h',   (select count(*) from public.edu_users where last_seen_at > now() - interval '24 hours'),
    'active_7d',    (select count(*) from public.edu_users where last_seen_at > now() - interval '7 days'),
    'total_users',  (select count(*) from public.edu_users),
    'checked_at',   now())
$$;

-- 관리자 함수는 학생(anon)·로그인 사용자(authenticated) 가 부를 수 없게 막는다 (이름·학교·반 정보가 들어 있다)
revoke all on function public.edu_admin_online(int) from public, anon, authenticated;
revoke all on function public.edu_admin_stats() from public, anon, authenticated;
-- #endregion

-- #region 실행 권한
do $$
declare
  fn text;
begin
  foreach fn in array array[
    'edu_delete_account(text,text)', 'edu_teacher_classes(text)', 'edu_class_report(text,text,int,text)',
    'edu_teacher_clear_nickname(text,text)', 'edu_send_praise(text,text,int)', 'edu_my_praise(text)', 'edu_weekly_class_totals(text,text)', 'edu_bank_put(text,text,int,text,jsonb)', 'edu_bank_for_me(text)', 'edu_notice_post(text,text,int,text,text)', 'edu_notice_for_me(text)', 'edu_month_mvp(text,text)', 'edu_heartbeat(text)'
  ] loop
    execute format('revoke execute on function public.%s from public', fn);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('grant execute on function public.%s to anon', fn);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('grant execute on function public.%s to authenticated', fn);
    end if;
  end loop;
end $$;
-- #endregion
