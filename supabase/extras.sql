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

-- #region 실행 권한
do $$
declare
  fn text;
begin
  foreach fn in array array[
    'edu_delete_account(text,text)', 'edu_teacher_classes(text)', 'edu_class_report(text,text,int,text)',
    'edu_teacher_clear_nickname(text,text)', 'edu_send_praise(text,text,int)', 'edu_my_praise(text)'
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
