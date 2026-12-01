-- 1.2.1 ADMIN ABUSE EVENT: 서버가 시각만 보고 스스로 진행하는 주간 라이브 이벤트 (매주 수요일 12:00~13:20 KST)
-- schema.sql, coop.sql, extras.sql 을 먼저 실행한 뒤 이 파일 전체를 Run 하세요. (두 번 실행해도 안전합니다)
-- Run 하면 모두를 대상으로 자동 실행이 켜집니다(운영자가 직접 끈 적이 없을 때). 끄기: select public.edu_event_set_enabled(false);
-- 비상 정지: select public.edu_event_set_stopped(true);

-- #region 설정 · 권한 · 기록
create table if not exists public.edu_event_config (
  id      int primary key default 1 check (id = 1),
  enabled boolean not null default false,
  stopped boolean not null default false
);
insert into public.edu_event_config (id) values (1) on conflict do nothing;
-- 모두를 대상으로 자동 실행: 운영자가 한 번도 끄거나 켠 적이 없으면(감사 기록 없음) 이 파일을 Run 할 때 켠다.
-- 끄려면 select public.edu_event_set_enabled(false); (이후에는 다시 Run 해도 켜지지 않는다)

-- 이벤트 운영자: 닉네임이 아니라 계정 ID(user_id)로만 판정한다
create table if not exists public.edu_event_admins (
  user_id uuid primary key references public.edu_users (id) on delete cascade
);
-- 테스트 이벤트를 볼 수 있는 계정 (학생은 포함되지 않는다)
create table if not exists public.edu_event_testers (
  user_id uuid primary key references public.edu_users (id) on delete cascade
);
-- 공식 운영 계정 연결: 계정이 이미 있으면 ID 로 연결하고, 없으면 아무 일도 하지 않는다
insert into public.edu_event_admins (user_id)
select id from public.edu_users where username_key = lower('Play_Pig0802')
on conflict do nothing;

create table if not exists public.edu_event_runs (
  id        bigint generated always as identity primary key,
  kind      text not null check (kind = 'test'),
  starts_at timestamptz not null,
  ends_at   timestamptz not null check (ends_at > starts_at),
  created_by uuid references public.edu_users (id) on delete set null
);

-- 선물 수령: (판, 선물, 계정) 하나당 한 번만
create table if not exists public.edu_event_claims (
  run_key    text not null,
  gift_id    text not null,
  user_id    uuid not null references public.edu_users (id) on delete cascade,
  claimed_at timestamptz not null default now(),
  primary key (run_key, gift_id, user_id)
);

-- 서버 진행 기록: 예정 시각과 실제로 처음 관측된 시각의 차이(지연)
create table if not exists public.edu_event_log (
  run_key     text not null,
  phase       text not null,
  expected_at timestamptz not null,
  actual_at   timestamptz not null default now(),
  delay_ms    bigint not null,
  primary key (run_key, phase)
);

-- 감사 기록: 추가만 가능 (수정·삭제 불가)
create table if not exists public.edu_event_audit (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  actor  uuid,
  action text not null,
  detail text not null default ''
);
create or replace function public.edu_event_audit_guard() returns trigger language plpgsql as $$
begin
  raise exception 'audit log is append-only';
end $$;
drop trigger if exists edu_event_audit_ro on public.edu_event_audit;
create trigger edu_event_audit_ro before update or delete on public.edu_event_audit
  for each row execute function public.edu_event_audit_guard();

alter table public.edu_event_config  enable row level security;
alter table public.edu_event_admins  enable row level security;
alter table public.edu_event_testers enable row level security;
alter table public.edu_event_runs    enable row level security;
alter table public.edu_event_claims  enable row level security;
alter table public.edu_event_log     enable row level security;
alter table public.edu_event_audit   enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.edu_event_config, public.edu_event_admins, public.edu_event_testers, public.edu_event_runs,
      public.edu_event_claims, public.edu_event_log, public.edu_event_audit from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.edu_event_config, public.edu_event_admins, public.edu_event_testers, public.edu_event_runs,
      public.edu_event_claims, public.edu_event_log, public.edu_event_audit from authenticated;
  end if;
end $$;
update public.edu_event_config set enabled = true
 where id = 1 and not enabled
   and not exists (select 1 from public.edu_event_audit where action in ('sql_enable', 'enable', 'disable'));
-- #endregion

-- #region 시간 규칙 (서버 시각만이 기준): 첫 회 2026-12-02 12:00 KST, 이후 매주 수요일, 80분
create or replace function public.edu_event_first() returns timestamptz language sql immutable as
$$ select timestamp '2026-12-02 12:00' at time zone 'Asia/Seoul' $$;

-- 지금 기준 "진행 중이거나 다음에 올" 정기 회차의 시작 시각
create or replace function public.edu_event_slot(p_now timestamptz) returns timestamptz language plpgsql stable as $$
declare
  v_kst timestamp := p_now at time zone 'Asia/Seoul';
  v_back int := (extract(dow from v_kst)::int - 3 + 7) % 7;
  v_cur timestamptz := ((date_trunc('day', v_kst) - v_back * interval '1 day') + interval '12 hours') at time zone 'Asia/Seoul';
begin
  if v_cur < public.edu_event_first() then
    return public.edu_event_first();
  end if;
  if p_now >= v_cur + interval '80 minutes' then
    return v_cur + interval '7 days';
  end if;
  return v_cur;
end $$;

-- 12주 주제 순환 (연속으로 같은 주제가 나오지 않는다)
create or replace function public.edu_event_theme(p_slot timestamptz) returns int language sql immutable as
$$ select (floor(extract(epoch from (p_slot - public.edu_event_first())) / 604800)::int % 12 + 12) % 12 $$;

-- 주제별 혜택 배율 (서버가 값을 정한다. 클라이언트 값은 믿지 않는다)
create or replace function public.edu_event_theme_buffs(p_theme int, out exp numeric, out money numeric, out learn numeric, out luck numeric)
language sql immutable as $$
  select (array[2,1.5,1.5,2,2,1.5,1.5,2,1.5,2,2,2])[p_theme + 1]::numeric,
         (array[1.5,1.5,2,2,1.5,1.5,2,1.5,2,1.5,1.5,2])[p_theme + 1]::numeric,
         (array[2,1.5,1.5,1.5,2,2,2,1.5,1.5,1.5,2,2])[p_theme + 1]::numeric,
         (array[1,2,2,1,1,1,1.5,2,2,1.5,1,2])[p_theme + 1]::numeric
$$;

-- 선물 정의: (선물 번호, 열리는 경과 초, 종류, 값)
create or replace function public.edu_event_gifts(p_kind text)
returns table (gift_id text, open_sec int, reward text, amount int) language sql immutable as $$
  select * from (values
    ('o1', 600,  'money', 1000),
    ('o2', 2700, 'ball', 5),
    ('o3', 3600, 'money', 2000),
    ('o4', 4500, 'money', 3000),
    ('o5', 1500, 'ball', 10),
    ('o6', 3000, 'money', 3000)
  ) g(gift_id, open_sec, reward, amount) where p_kind = 'official'
  union all
  select * from (values ('t1', 25, 'money', 300)) g(gift_id, open_sec, reward, amount) where p_kind = 'test'
$$;

-- 룰렛(o1)·잭팟(o6)은 서버가 계정·선물마다 정해진 값으로 뽑는다 (무료 보상, 같은 요청은 항상 같은 결과)
create or replace function public.edu_event_gift_amount(p_run text, p_uid uuid, p_gift text, p_base int) returns int
language sql immutable as $$
  select case p_gift
    when 'o1' then (array[500, 1000, 1500, 2000, 3000])[abs(hashtext(p_run || p_uid::text || p_gift)) % 5 + 1]
    when 'o6' then (array[3000, 5000, 8000])[abs(hashtext(p_run || p_uid::text || p_gift)) % 3 + 1]
    else p_base end
$$;
-- #endregion

-- #region 상태 계산 (순수 함수 + 관측 기록)
create or replace function public.edu_event_is_admin(p_uid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.edu_event_admins where user_id = p_uid) $$;

create or replace function public.edu_event_is_tester(p_uid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select p_uid is not null and (exists (select 1 from public.edu_event_testers where user_id = p_uid) or public.edu_event_is_admin(p_uid)) $$;

-- 한 회차의 상태: p_kind official|test, 시작·끝, 지금
create or replace function public.edu_event_phase(p_start timestamptz, p_end timestamptz, p_now timestamptz, p_pre interval)
returns text language sql immutable as $$
  select case when p_now < p_start - p_pre then 'idle'
              when p_now < p_start then 'pre'
              when p_now < p_end then 'live'
              else 'ended' end
$$;

-- 관측 기록 (처음 본 순간만 남긴다)
create or replace function public.edu_event_observe(p_key text, p_phase text, p_expected timestamptz, p_now timestamptz) returns void
language sql security definer set search_path = public as $$
  insert into public.edu_event_log (run_key, phase, expected_at, actual_at, delay_ms)
  values (p_key, p_phase, p_expected, p_now, floor(extract(epoch from (p_now - p_expected)) * 1000))
  on conflict do nothing
$$;

-- 서버 스케줄러 틱: 시각만 보고 지금 단계를 기록한다 (pg_cron 이 있으면 매분 호출, 없으면 상태 조회 때마다 호출)
create or replace function public.edu_event_tick(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_slot timestamptz := public.edu_event_slot(p_now);
  v_key text := 'official:' || extract(epoch from v_slot)::bigint;
  v_n int := 0;
  r record;
begin
  if p_now >= v_slot then
    perform public.edu_event_observe(v_key, 'live', v_slot, p_now); v_n := v_n + 1;
  elsif p_now >= v_slot - interval '10 minutes' then
    perform public.edu_event_observe(v_key, 'pre', v_slot - interval '10 minutes', p_now); v_n := v_n + 1;
  end if;
  for r in select id, starts_at, ends_at from public.edu_event_runs where p_now >= starts_at - interval '1 hour' and p_now < ends_at + interval '1 hour' loop
    if p_now >= r.starts_at then
      perform public.edu_event_observe('test:' || r.id, 'live', r.starts_at, p_now); v_n := v_n + 1;
    end if;
    if p_now >= r.ends_at then
      perform public.edu_event_observe('test:' || r.id, 'ended', r.ends_at, p_now); v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $$;

-- 클라이언트가 조회하는 상태: 서버 시각 기준. 켜져 있지 않거나 비상 정지면 항상 idle
create or replace function public.edu_event_state(p_token text, p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.edu_user_from_token(p_token);
  v_cfg public.edu_event_config;
  v_slot timestamptz := public.edu_event_slot(p_now);
  v_end timestamptz := v_slot + interval '80 minutes';
  v_phase text;
  v_kind text := 'official';
  v_key text;
  v_theme int;
  v_start timestamptz;
  v_stop timestamptz;
  v_run public.edu_event_runs;
  v_elapsed int;
  v_b record;
  v_buff jsonb := '{}'::jsonb;
  v_claimed jsonb;
  v_gifts jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'login required');
  end if;
  select * into v_cfg from public.edu_event_config where id = 1;
  perform public.edu_event_tick(p_now);
  v_phase := public.edu_event_phase(v_slot, v_end, p_now, interval '10 minutes');
  v_start := v_slot; v_stop := v_end;
  v_theme := public.edu_event_theme(v_slot);
  v_key := 'official:' || extract(epoch from v_slot)::bigint;
  if v_cfg.stopped or not v_cfg.enabled then
    v_phase := 'idle';
  end if;
  -- 테스트 회차는 허락된 계정에게만 보이고, 진행 중이면 정기 회차보다 우선한다
  if public.edu_event_is_tester(v_uid) then
    select * into v_run from public.edu_event_runs
      where p_now >= starts_at - interval '1 minute' and p_now < ends_at order by starts_at limit 1;
    if found and not v_cfg.stopped then
      v_kind := 'test'; v_start := v_run.starts_at; v_stop := v_run.ends_at;
      v_key := 'test:' || v_run.id; v_theme := 99;
      v_phase := public.edu_event_phase(v_start, v_stop, p_now, interval '1 minute');
    end if;
  end if;
  v_elapsed := greatest(0, floor(extract(epoch from (p_now - v_start)))::int);
  if v_phase = 'live' then
    if v_kind = 'official' then
      -- 단계별로 켜진다: 경험치 0분, 게임머니 5분, 행운 15분, 학습 보상 30분
      select * into v_b from public.edu_event_theme_buffs(v_theme);
      v_buff := jsonb_build_object(
        'exp',   v_b.exp,
        'money', case when v_elapsed >= 300  then v_b.money else 1 end,
        'luck',  case when v_elapsed >= 900  then v_b.luck  else 1 end,
        'learn', case when v_elapsed >= 1800 then v_b.learn else 1 end);
    else
      -- 압축 테스트: 10초 경험치 x2, 20초 게임머니 x2, 30초 학습 보상 x2
      v_buff := jsonb_build_object(
        'exp',   case when v_elapsed >= 10 then 2 else 1 end,
        'money', case when v_elapsed >= 20 then 2 else 1 end,
        'learn', case when v_elapsed >= 30 then 2 else 1 end,
        'luck',  1);
    end if;
  end if;
  select coalesce(jsonb_agg(c.gift_id), '[]'::jsonb) into v_claimed
    from public.edu_event_claims c where c.run_key = v_key and c.user_id = v_uid;
  select coalesce(jsonb_agg(jsonb_build_object('id', g.gift_id, 'open', v_phase = 'live' and v_elapsed >= g.open_sec,
           'open_sec', g.open_sec, 'reward', g.reward, 'amount', g.amount)), '[]'::jsonb)
    into v_gifts from public.edu_event_gifts(v_kind) g;
  return jsonb_build_object('ok', true, 'server_now', p_now, 'phase', v_phase, 'kind', v_kind, 'run_key', v_key,
    'theme', v_theme, 'starts_at', v_start, 'ends_at', v_stop, 'elapsed', v_elapsed,
    'next_official', case when p_now >= v_end then v_slot + interval '7 days' else v_slot end,
    'buffs', v_buff, 'gifts', v_gifts, 'claimed', v_claimed, 'admin', public.edu_event_is_admin(v_uid));
end $$;
-- #endregion

-- #region 선물 수령 (서버가 한 번만 허락한다)
create or replace function public.edu_event_claim(p_token text, p_run_key text, p_gift text, p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.edu_user_from_token(p_token);
  v_st jsonb;
  v_g record;
  v_n int;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'login required');
  end if;
  v_st := public.edu_event_state(p_token, p_now);
  if (v_st ->> 'phase') <> 'live' or (v_st ->> 'run_key') <> p_run_key then
    return jsonb_build_object('ok', false, 'error', 'event not live');
  end if;
  select * into v_g from public.edu_event_gifts(v_st ->> 'kind') g where g.gift_id = p_gift;
  if not found or (v_st ->> 'elapsed')::int < v_g.open_sec then
    return jsonb_build_object('ok', false, 'error', 'gift not open');
  end if;
  insert into public.edu_event_claims (run_key, gift_id, user_id, claimed_at) values (p_run_key, p_gift, v_uid, p_now)
    on conflict do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then
    return jsonb_build_object('ok', true, 'already', true, 'reward', v_g.reward, 'amount', 0);
  end if;
  return jsonb_build_object('ok', true, 'already', false, 'reward', v_g.reward,
    'amount', public.edu_event_gift_amount(p_run_key, v_uid, p_gift, v_g.amount));
end $$;
-- #endregion

-- #region 운영자 기능 (허용 목록의 동작만. 임의 코드·SQL 실행 없음)
create or replace function public.edu_event_admin(p_token text, p_action text, p_arg int default 0, p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.edu_user_from_token(p_token);
  v_id bigint;
begin
  if v_uid is null or not public.edu_event_is_admin(v_uid) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_action = 'stop' then
    update public.edu_event_config set stopped = true where id = 1;
  elsif p_action = 'resume' then
    update public.edu_event_config set stopped = false where id = 1;
  elsif p_action = 'enable' then
    update public.edu_event_config set enabled = true where id = 1;
  elsif p_action = 'disable' then
    update public.edu_event_config set enabled = false where id = 1;
  elsif p_action = 'schedule_test' then
    if p_arg < 30 or p_arg > 3600 then
      return jsonb_build_object('ok', false, 'error', 'delay out of range');
    end if;
    insert into public.edu_event_runs (kind, starts_at, ends_at, created_by)
      values ('test', p_now + p_arg * interval '1 second', p_now + p_arg * interval '1 second' + interval '60 seconds', v_uid)
      returning id into v_id;
  else
    return jsonb_build_object('ok', false, 'error', 'unknown action');
  end if;
  insert into public.edu_event_audit (actor, action, detail) values (v_uid, p_action, p_arg::text);
  return jsonb_build_object('ok', true, 'run_id', v_id);
end $$;

-- 운영자 전용 (SQL Editor 에서만 호출 가능)
create or replace function public.edu_event_set_enabled(p_on boolean) returns void language sql security definer set search_path = public as $$
  update public.edu_event_config set enabled = p_on where id = 1;
  insert into public.edu_event_audit (action, detail) values ('sql_enable', p_on::text);
$$;
create or replace function public.edu_event_set_stopped(p_on boolean) returns void language sql security definer set search_path = public as $$
  update public.edu_event_config set stopped = p_on where id = 1;
  insert into public.edu_event_audit (action, detail) values ('sql_stop', p_on::text);
$$;
create or replace function public.edu_event_add_tester(p_username text) returns int language sql security definer set search_path = public as $$
  with i as (insert into public.edu_event_testers (user_id) select id from public.edu_users where username_key = lower(p_username)
             on conflict do nothing returning 1) select count(*)::int from i
$$;
-- #endregion

-- #region 권한
do $$
declare f text;
begin
  foreach f in array array[
    'edu_event_audit_guard()', 'edu_event_is_admin(uuid)', 'edu_event_is_tester(uuid)',
    'edu_event_observe(text,text,timestamptz,timestamptz)', 'edu_event_tick(timestamptz)',
    'edu_event_set_enabled(boolean)', 'edu_event_set_stopped(boolean)', 'edu_event_add_tester(text)'
  ] loop
    execute format('revoke all on function public.%s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on function public.%s from anon', f);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on function public.%s from authenticated', f);
    end if;
  end loop;
  foreach f in array array[
    'edu_event_state(text,timestamptz)', 'edu_event_claim(text,text,text,timestamptz)', 'edu_event_admin(text,text,int,timestamptz)'
  ] loop
    execute format('revoke all on function public.%s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('grant execute on function public.%s to anon', f);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('grant execute on function public.%s to authenticated', f);
    end if;
  end loop;
end $$;

-- 서버 스케줄러: pg_cron 이 켜져 있으면 매분 틱을 호출한다 (없으면 상태 조회 때 기록된다)
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule('edu_event_tick', '* * * * *', 'select public.edu_event_tick()');
  end if;
exception when others then
  raise notice 'pg_cron 등록을 건너뜁니다: %', sqlerrm;
end $$;
-- #endregion
