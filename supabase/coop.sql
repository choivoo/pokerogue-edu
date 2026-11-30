-- 포케로그_국영수(초등) 1.0.1 CO-OP — 협동 플레이 서버 (Supabase)
--
-- 먼저 supabase/schema.sql 을 실행한 뒤, 이 파일 전체를 SQL Editor 에 붙여 넣고 Run 을 누르세요.
-- (여러 번 실행해도 안전합니다. 기존 계정·세이브·랭킹 데이터는 건드리지 않습니다.)
--
-- 구조
--  * 협동 테이블은 인터넷에서 직접 읽거나 쓸 수 없고, 아래의 함수(edu_coop_*)로만 다룹니다.
--  * 모든 함수는 로그인 열쇠(token)로 본인을 확인하고, 방 참가 자격과 순서를 서버가 검사합니다.
--  * 방에는 최대 2명만 들어올 수 있습니다. (방 줄을 잠근 뒤 인원을 세므로 동시에 눌러도 3명이 되지 않습니다)
--  * 실시간 알림 대신, 방 상태(rev)를 짧은 주기로 물어보는 방식을 씁니다.
--    (이 게임의 계정은 Supabase Auth 가 아니라서 Realtime 의 접근 제어를 쓸 수 없기 때문입니다)

-- #region 테이블

create table if not exists public.edu_coop_rooms (
  id          uuid primary key default gen_random_uuid(),
  code        text        not null,
  host_id     uuid        not null references public.edu_users (id) on delete cascade,
  status      text        not null default 'WAITING'
              check (status in ('WAITING', 'STARTING', 'IN_GAME', 'PAUSED', 'COMPLETED', 'CLOSED', 'EXPIRED')),
  version     text        not null default '',
  rev         int         not null default 0,
  floor       int         not null default 1 check (floor between 1 and 200),
  created_at  timestamptz not null default now(),
  last_active timestamptz not null default now()
);

-- 진행 중인 방 사이에서는 참가 코드가 겹치지 않는다
create unique index if not exists edu_coop_rooms_open_code
  on public.edu_coop_rooms (code) where status in ('WAITING', 'STARTING', 'IN_GAME', 'PAUSED');

create table if not exists public.edu_coop_members (
  room_id   uuid not null references public.edu_coop_rooms (id) on delete cascade,
  user_id   uuid not null references public.edu_users (id) on delete cascade,
  seat      int  not null check (seat in (1, 2)),
  nickname  text not null default '',
  ready     boolean     not null default false,
  -- 상대에게 보여 줄 수 있는 학습 설정(과목·난이도만). 학교·반·번호는 넣지 않는다.
  learning  jsonb       not null default '{}'::jsonb,
  last_seen timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id),
  unique (room_id, seat)
);
create index if not exists edu_coop_members_user_idx on public.edu_coop_members (user_id);

create table if not exists public.edu_coop_gates (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.edu_coop_rooms (id) on delete cascade,
  floor      int  not null,
  status     text not null default 'CHOOSING' check (status in ('CHOOSING', 'SOLVING', 'COMPLETE')),
  multiplier numeric(3, 1),
  created_at timestamptz not null default now(),
  unique (room_id, floor)
);

create table if not exists public.edu_coop_gate_players (
  gate_id  uuid not null references public.edu_coop_gates (id) on delete cascade,
  user_id  uuid not null references public.edu_users (id) on delete cascade,
  choice   text check (choice in ('solve', 'rest')),
  -- 이 사람 전용 문제 씨앗. 두 사람이 서로 다른 문제를 받도록 서버가 따로 뽑아 준다.
  seed     text,
  solved   boolean not null default false,
  attempts int     not null default 0,
  claimed  boolean not null default false,
  primary key (gate_id, user_id)
);

-- 함께 하는 한 판의 씨앗과, 사람마다 고른 스타팅 포켓몬 (두 기기가 같은 판을 만들기 위해 필요)
alter table public.edu_coop_rooms   add column if not exists seed text;
alter table public.edu_coop_members add column if not exists starters jsonb;

-- 협동 배틀의 입력 기록: 결정이 필요한 화면에서 조작하는 사람의 버튼 입력을 순서대로 쌓아 두면, 상대 기기가 같은 순서로 따라 한다
create table if not exists public.edu_coop_inputs (
  id         bigserial primary key,
  room_id    uuid not null references public.edu_coop_rooms (id) on delete cascade,
  seat       int  not null check (seat in (1, 2)),
  mode       int  not null,
  phase      text not null check (char_length(phase) <= 60),
  button     int  not null check (button between 0 and 40),
  created_at timestamptz not null default now()
);
create index if not exists edu_coop_inputs_room_idx on public.edu_coop_inputs (room_id, id);

-- 협동 체크포인트: 층이 시작될 때 판 전체를 한 번 저장해 두면, 나중에 두 사람이 다시 모여 이어서 할 수 있다
create table if not exists public.edu_coop_checkpoints (
  room_id    uuid primary key references public.edu_coop_rooms (id) on delete cascade,
  wave       int  not null,
  data       text not null check (char_length(data) <= 3000000),
  updated_at timestamptz not null default now()
);

-- #endregion

-- #region 접근 권한: 협동 테이블은 함수로만

alter table public.edu_coop_rooms        enable row level security;
alter table public.edu_coop_members      enable row level security;
alter table public.edu_coop_gates        enable row level security;
alter table public.edu_coop_gate_players enable row level security;
alter table public.edu_coop_inputs       enable row level security;
alter table public.edu_coop_checkpoints  enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.edu_coop_rooms, public.edu_coop_members, public.edu_coop_gates, public.edu_coop_gate_players, public.edu_coop_inputs, public.edu_coop_checkpoints from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on public.edu_coop_rooms, public.edu_coop_members, public.edu_coop_gates, public.edu_coop_gate_players, public.edu_coop_inputs, public.edu_coop_checkpoints from authenticated;
  end if;
end $$;

-- #endregion

-- #region 내부 도구 (밖에서 부를 수 없음)

create or replace function public.edu_coop_err(p_error text)
returns json language sql immutable as $$ select json_build_object('ok', false, 'error', p_error) $$;

-- 헷갈리는 글자(0, O, 1, I)를 뺀 6글자 코드
create or replace function public.edu_coop_new_code()
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  v_code text;
  i int;
begin
  for attempt in 1..50 loop
    bytes := gen_random_bytes(6);
    v_code := '';
    for i in 0..5 loop
      v_code := v_code || substr(chars, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    if not exists (
      select 1 from public.edu_coop_rooms
      where code = v_code and status in ('WAITING', 'STARTING', 'IN_GAME', 'PAUSED')
    ) then
      return v_code;
    end if;
  end loop;
  raise exception 'could not make a room code';
end $$;

-- 방 상태를 한 덩어리로 만든다. 상대의 문제 씨앗·정답 관련 정보는 넣지 않는다.
create or replace function public.edu_coop_snapshot(p_room uuid, p_user uuid)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  r public.edu_coop_rooms;
  v_members json;
  v_gate json;
  g public.edu_coop_gates;
  me public.edu_coop_gate_players;
  other public.edu_coop_gate_players;
begin
  select * into r from public.edu_coop_rooms where id = p_room;
  if not found then
    return null;
  end if;

  select coalesce(json_agg(json_build_object(
           'seat', m.seat,
           'nickname', m.nickname,
           'ready', m.ready,
           'host', (m.user_id = r.host_id),
           'me', (m.user_id = p_user),
           'online', (m.last_seen > now() - interval '15 seconds'),
           'learning', m.learning
         ) order by m.seat), '[]'::json)
    into v_members
    from public.edu_coop_members m where m.room_id = p_room;

  select * into g from public.edu_coop_gates where room_id = p_room and floor = r.floor;
  if found then
    select * into me from public.edu_coop_gate_players where gate_id = g.id and user_id = p_user;
    select * into other from public.edu_coop_gate_players where gate_id = g.id and user_id <> p_user;
    v_gate := json_build_object(
      'id', g.id,
      'floor', g.floor,
      'status', g.status,
      'multiplier', g.multiplier,
      'myChoice', me.choice,
      'partnerChosen', (other.choice is not null),
      -- 상대의 선택은 두 사람이 모두 정한 뒤에만 보여 준다
      'partnerChoice', case when g.status = 'CHOOSING' then null else other.choice end,
      'mySeed', case when g.status = 'CHOOSING' or me.choice <> 'solve' then null else me.seed end,
      'mySolved', coalesce(me.solved, false),
      'partnerSolved', coalesce(other.solved, false),
      'myAttempts', coalesce(me.attempts, 0),
      'partnerAttempts', coalesce(other.attempts, 0),
      'myClaimed', coalesce(me.claimed, false),
      'partnerClaimed', coalesce(other.claimed, false)
    );
  end if;

  return json_build_object(
    'ok', true,
    'room', json_build_object('id', r.id, 'code', r.code, 'status', r.status, 'rev', r.rev,
                              'floor', r.floor, 'version', r.version),
    'members', v_members,
    'gate', v_gate
  );
end $$;

-- #endregion

-- #region 방 만들기 · 참가 · 대기실

create or replace function public.edu_coop_create(p_token text, p_version text, p_nickname text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  v_room uuid;
  v_nick text := left(btrim(coalesce(p_nickname, '')), 12);
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  if char_length(coalesce(p_version, '')) not between 1 and 20 then
    return public.edu_coop_err('invalid version');
  end if;
  -- 오래 비어 있던 방은 정리한다
  update public.edu_coop_rooms set status = 'EXPIRED'
   where status = 'WAITING' and last_active < now() - interval '2 hours';
  if exists (
    select 1 from public.edu_coop_members m join public.edu_coop_rooms r on r.id = m.room_id
     where m.user_id = v_user and r.status in ('WAITING', 'STARTING', 'IN_GAME', 'PAUSED')
  ) then
    return public.edu_coop_err('already in room');
  end if;
  -- 방을 마구 만드는 것을 막는다 (1시간에 20개)
  if (select count(*) from public.edu_coop_rooms where host_id = v_user and created_at > now() - interval '1 hour') >= 20 then
    return public.edu_coop_err('try again later');
  end if;

  insert into public.edu_coop_rooms (code, host_id, version)
  values (public.edu_coop_new_code(), v_user, p_version)
  returning id into v_room;
  insert into public.edu_coop_members (room_id, user_id, seat, nickname)
  values (v_room, v_user, 1, v_nick);
  return public.edu_coop_snapshot(v_room, v_user);
end $$;

create or replace function public.edu_coop_join(p_token text, p_code text, p_version text, p_nickname text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  r public.edu_coop_rooms;
  v_nick text := left(btrim(coalesce(p_nickname, '')), 12);
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  if upper(btrim(coalesce(p_code, ''))) !~ '^[A-Z2-9]{6}$' then
    return public.edu_coop_err('invalid code');
  end if;
  -- 방 줄을 잠근다: 동시에 여러 명이 들어오려 해도 한 명씩 차례로 검사한다
  select * into r from public.edu_coop_rooms
   where code = upper(btrim(p_code)) and status in ('WAITING', 'STARTING', 'IN_GAME', 'PAUSED')
   for update;
  if not found then
    return public.edu_coop_err('room not found');
  end if;
  -- 이미 이 방 사람이면(다시 접속) 그대로 돌려준다
  if exists (select 1 from public.edu_coop_members where room_id = r.id and user_id = v_user) then
    if r.host_id = v_user then
      return public.edu_coop_err('already in room');
    end if;
    update public.edu_coop_members set last_seen = now() where room_id = r.id and user_id = v_user;
    return public.edu_coop_snapshot(r.id, v_user);
  end if;
  if r.status <> 'WAITING' then
    return public.edu_coop_err('room not joinable');
  end if;
  if r.version <> coalesce(p_version, '') then
    return public.edu_coop_err('version mismatch');
  end if;
  if exists (
    select 1 from public.edu_coop_members m join public.edu_coop_rooms o on o.id = m.room_id
     where m.user_id = v_user and o.status in ('WAITING', 'STARTING', 'IN_GAME', 'PAUSED')
  ) then
    return public.edu_coop_err('in other room');
  end if;
  if (select count(*) from public.edu_coop_members where room_id = r.id) >= 2 then
    return public.edu_coop_err('room full');
  end if;

  insert into public.edu_coop_members (room_id, user_id, seat, nickname) values (r.id, v_user, 2, v_nick);
  update public.edu_coop_rooms set rev = rev + 1, last_active = now() where id = r.id;
  return public.edu_coop_snapshot(r.id, v_user);
end $$;

-- 내가 들어가 있는 진행 중인 방 (이어하기 · 다시 접속)
create or replace function public.edu_coop_mine(p_token text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  v_room uuid;
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  select r.id into v_room
    from public.edu_coop_members m join public.edu_coop_rooms r on r.id = m.room_id
   where m.user_id = v_user and r.status in ('WAITING', 'STARTING', 'IN_GAME', 'PAUSED')
   order by r.created_at desc limit 1;
  if v_room is null then
    return json_build_object('ok', true, 'room', null);
  end if;
  update public.edu_coop_members set last_seen = now() where room_id = v_room and user_id = v_user;
  return public.edu_coop_snapshot(v_room, v_user);
end $$;

-- 방 상태 조회 (짧은 주기로 부르면 접속 상태도 함께 갱신된다)
create or replace function public.edu_coop_state(p_token text, p_room uuid)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  if not exists (select 1 from public.edu_coop_members where room_id = p_room and user_id = v_user) then
    return public.edu_coop_err('not a member');
  end if;
  update public.edu_coop_members set last_seen = now() where room_id = p_room and user_id = v_user;
  return public.edu_coop_snapshot(p_room, v_user);
end $$;

create or replace function public.edu_coop_ready(p_token text, p_room uuid, p_ready boolean, p_learning jsonb)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  r public.edu_coop_rooms;
  v_learning jsonb;
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  select * into r from public.edu_coop_rooms where id = p_room for update;
  if not found or not exists (select 1 from public.edu_coop_members where room_id = p_room and user_id = v_user) then
    return public.edu_coop_err('not a member');
  end if;
  if r.status <> 'WAITING' then
    return public.edu_coop_err('room not waiting');
  end if;
  -- 상대에게 보이는 것은 과목·난이도뿐. 그 밖의 값은 버린다.
  v_learning := jsonb_strip_nulls(jsonb_build_object(
    'subject', case when p_learning ->> 'subject' in ('kor', 'eng', 'math') then p_learning ->> 'subject' end,
    'difficulty', case when p_learning ->> 'difficulty' in ('easy', 'normal', 'hard', 'extreme') then p_learning ->> 'difficulty' end
  ));
  -- 학습 설정을 하지 않으면 준비 완료가 될 수 없다
  if coalesce(p_ready, false) and (v_learning ->> 'subject') is null then
    return public.edu_coop_err('learning not set');
  end if;
  update public.edu_coop_members
     set ready = coalesce(p_ready, false), learning = v_learning, last_seen = now()
   where room_id = p_room and user_id = v_user;
  update public.edu_coop_rooms set rev = rev + 1, last_active = now() where id = p_room;
  return public.edu_coop_snapshot(p_room, v_user);
end $$;

create or replace function public.edu_coop_leave(p_token text, p_room uuid)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  r public.edu_coop_rooms;
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  select * into r from public.edu_coop_rooms where id = p_room for update;
  if not found or not exists (select 1 from public.edu_coop_members where room_id = p_room and user_id = v_user) then
    return public.edu_coop_err('not a member');
  end if;
  if r.status = 'WAITING' then
    -- 대기실: 방장이 나가면 방이 닫히고, 참가자가 나가면 자리가 빈다
    if r.host_id = v_user then
      update public.edu_coop_rooms set status = 'CLOSED', rev = rev + 1 where id = p_room;
    else
      delete from public.edu_coop_members where room_id = p_room and user_id = v_user;
      update public.edu_coop_rooms set rev = rev + 1, last_active = now() where id = p_room;
      update public.edu_coop_members set ready = false where room_id = p_room;
    end if;
  else
    -- 게임 중에 나가면 방을 멈춘다. 방과 두 사람의 기록은 남아서 나중에 이어서 할 수 있다.
    update public.edu_coop_rooms set status = 'PAUSED', rev = rev + 1, last_active = now()
     where id = p_room and status in ('STARTING', 'IN_GAME');
  end if;
  return json_build_object('ok', true);
end $$;

-- 방장이 게임 시작: 두 사람이 모두 있고 준비 완료여야 한다
create or replace function public.edu_coop_start(p_token text, p_room uuid)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  r public.edu_coop_rooms;
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  select * into r from public.edu_coop_rooms where id = p_room for update;
  if not found or not exists (select 1 from public.edu_coop_members where room_id = p_room and user_id = v_user) then
    return public.edu_coop_err('not a member');
  end if;
  if r.host_id <> v_user then
    return public.edu_coop_err('host only');
  end if;
  if r.status <> 'WAITING' then
    return public.edu_coop_err('room not waiting');
  end if;
  if (select count(*) from public.edu_coop_members where room_id = p_room) <> 2 then
    return public.edu_coop_err('need two players');
  end if;
  if exists (select 1 from public.edu_coop_members where room_id = p_room and not ready) then
    return public.edu_coop_err('not ready');
  end if;
  update public.edu_coop_rooms
     set status = 'IN_GAME', rev = rev + 1, last_active = now(), seed = encode(gen_random_bytes(12), 'hex')
   where id = p_room;
  return public.edu_coop_snapshot(p_room, v_user);
end $$;

-- #endregion

-- #region 협동 문제 관문
--  규칙: 최소 한 명은 풀어야 한다. 한 명만 풀면 보상 ×1.0, 두 명이 모두 풀어 맞히면 ×2.0, 둘 다 쉬면 진행 불가.
--  참여 선택은 문제 씨앗을 받기 전에 확정되고, 확정된 뒤에는 바꿀 수 없다.

-- 지금 층의 관문 열기 (이미 있으면 그대로)
create or replace function public.edu_coop_gate_open(p_token text, p_room uuid)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  r public.edu_coop_rooms;
  g public.edu_coop_gates;
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  select * into r from public.edu_coop_rooms where id = p_room for update;
  if not found or not exists (select 1 from public.edu_coop_members where room_id = p_room and user_id = v_user) then
    return public.edu_coop_err('not a member');
  end if;
  if r.status <> 'IN_GAME' then
    return public.edu_coop_err('room not in game');
  end if;
  select * into g from public.edu_coop_gates where room_id = p_room and floor = r.floor;
  if not found then
    insert into public.edu_coop_gates (room_id, floor) values (p_room, r.floor) returning * into g;
    insert into public.edu_coop_gate_players (gate_id, user_id)
      select g.id, user_id from public.edu_coop_members where room_id = p_room;
    update public.edu_coop_rooms set rev = rev + 1, last_active = now() where id = p_room;
  end if;
  return public.edu_coop_snapshot(p_room, v_user);
end $$;

create or replace function public.edu_coop_gate_choose(p_token text, p_room uuid, p_choice text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  r public.edu_coop_rooms;
  g public.edu_coop_gates;
  me public.edu_coop_gate_players;
  other public.edu_coop_gate_players;
  v_both_solve boolean;
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  if p_choice not in ('solve', 'rest') then
    return public.edu_coop_err('invalid choice');
  end if;
  select * into r from public.edu_coop_rooms where id = p_room for update;
  if not found or not exists (select 1 from public.edu_coop_members where room_id = p_room and user_id = v_user) then
    return public.edu_coop_err('not a member');
  end if;
  select * into g from public.edu_coop_gates where room_id = p_room and floor = r.floor for update;
  if not found then
    return public.edu_coop_err('gate not open');
  end if;
  if g.status <> 'CHOOSING' then
    return public.edu_coop_err('choice locked');
  end if;
  select * into me from public.edu_coop_gate_players where gate_id = g.id and user_id = v_user;
  if me.choice is not null then
    return public.edu_coop_err('already chosen');
  end if;
  select * into other from public.edu_coop_gate_players where gate_id = g.id and user_id <> v_user;
  -- 둘 다 쉬는 것은 허용하지 않는다 (먼저 쉬기를 고른 사람이 있으면 나는 풀어야 한다)
  if p_choice = 'rest' and other.choice = 'rest' then
    return public.edu_coop_err('need a solver');
  end if;

  update public.edu_coop_gate_players set choice = p_choice where gate_id = g.id and user_id = v_user;

  if other.choice is not null then
    -- 두 사람이 모두 정했다: 선택을 잠그고, 푸는 사람마다 서로 다른 문제 씨앗을 준다
    v_both_solve := (p_choice = 'solve' and other.choice = 'solve');
    update public.edu_coop_gate_players
       set seed = encode(gen_random_bytes(6), 'hex')
     where gate_id = g.id and choice = 'solve';
    update public.edu_coop_gates
       set status = 'SOLVING', multiplier = case when v_both_solve then 2.0 else 1.0 end
     where id = g.id;
  end if;
  update public.edu_coop_rooms set rev = rev + 1, last_active = now() where id = p_room;
  return public.edu_coop_snapshot(p_room, v_user);
end $$;

-- 내 문제를 맞혔다고 알린다. 푸는 사람이 모두 맞히면 관문이 열린다.
-- (정답 판정은 문제를 만든 기기에서 하고, 서버는 누가 풀기로 했는지·순서·중복을 검사한다)
create or replace function public.edu_coop_gate_submit(p_token text, p_room uuid, p_attempts int)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  r public.edu_coop_rooms;
  g public.edu_coop_gates;
  me public.edu_coop_gate_players;
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  select * into r from public.edu_coop_rooms where id = p_room for update;
  if not found or not exists (select 1 from public.edu_coop_members where room_id = p_room and user_id = v_user) then
    return public.edu_coop_err('not a member');
  end if;
  select * into g from public.edu_coop_gates where room_id = p_room and floor = r.floor for update;
  if not found then
    return public.edu_coop_err('gate not open');
  end if;
  select * into me from public.edu_coop_gate_players where gate_id = g.id and user_id = v_user;
  -- 이미 맞힌 사람이 다시 보내도 그대로 (네트워크 재전송 대비)
  if me.solved then
    return public.edu_coop_snapshot(p_room, v_user);
  end if;
  if g.status <> 'SOLVING' then
    return public.edu_coop_err('gate not solving');
  end if;
  if me.choice is distinct from 'solve' then
    return public.edu_coop_err('not a solver');
  end if;
  update public.edu_coop_gate_players
     set solved = true, attempts = least(greatest(coalesce(p_attempts, 1), 1), 99)
   where gate_id = g.id and user_id = v_user;
  if not exists (select 1 from public.edu_coop_gate_players where gate_id = g.id and choice = 'solve' and not solved) then
    update public.edu_coop_gates set status = 'COMPLETE' where id = g.id;
  end if;
  update public.edu_coop_rooms set rev = rev + 1, last_active = now() where id = p_room;
  return public.edu_coop_snapshot(p_room, v_user);
end $$;

-- 보상 받기: 관문이 열린 뒤 사람마다 딱 한 번. 받을 배율(1.0 또는 2.0)을 알려 준다.
create or replace function public.edu_coop_reward_claim(p_token text, p_room uuid)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  r public.edu_coop_rooms;
  g public.edu_coop_gates;
  v_changed int;
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  select * into r from public.edu_coop_rooms where id = p_room for update;
  if not found or not exists (select 1 from public.edu_coop_members where room_id = p_room and user_id = v_user) then
    return public.edu_coop_err('not a member');
  end if;
  select * into g from public.edu_coop_gates where room_id = p_room and floor = r.floor;
  if not found or g.status <> 'COMPLETE' then
    return public.edu_coop_err('gate not complete');
  end if;
  update public.edu_coop_gate_players set claimed = true
   where gate_id = g.id and user_id = v_user and not claimed;
  get diagnostics v_changed = row_count;
  if v_changed = 0 then
    -- 이미 받았다: 같은 보상을 두 번 주지 않는다
    return json_build_object('ok', false, 'error', 'already claimed');
  end if;
  update public.edu_coop_rooms set rev = rev + 1, last_active = now() where id = p_room;
  return json_build_object('ok', true, 'multiplier', g.multiplier, 'floor', g.floor);
end $$;

-- 다음 층으로: 두 사람이 모두 보상을 받은 뒤에만, 한 번만
create or replace function public.edu_coop_next_floor(p_token text, p_room uuid)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  r public.edu_coop_rooms;
  g public.edu_coop_gates;
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  select * into r from public.edu_coop_rooms where id = p_room for update;
  if not found or not exists (select 1 from public.edu_coop_members where room_id = p_room and user_id = v_user) then
    return public.edu_coop_err('not a member');
  end if;
  select * into g from public.edu_coop_gates where room_id = p_room and floor = r.floor;
  if not found or g.status <> 'COMPLETE' then
    return public.edu_coop_err('gate not complete');
  end if;
  if exists (select 1 from public.edu_coop_gate_players where gate_id = g.id and not claimed) then
    return public.edu_coop_err('reward not claimed');
  end if;
  if r.floor >= 200 then
    update public.edu_coop_rooms set status = 'COMPLETED', rev = rev + 1, last_active = now() where id = p_room;
  else
    update public.edu_coop_rooms set floor = floor + 1, rev = rev + 1, last_active = now() where id = p_room;
  end if;
  return public.edu_coop_snapshot(p_room, v_user);
end $$;

-- #endregion

-- #region 협동 배틀: 같은 판 만들기(씨앗 · 스타팅)와 입력 주고받기

-- 내가 고른 스타팅 포켓몬을 올린다 (한 번만). 두 사람이 모두 올리면 같은 판을 시작할 수 있다.
create or replace function public.edu_coop_starters_put(p_token text, p_room uuid, p_starters jsonb)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  r public.edu_coop_rooms;
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  select * into r from public.edu_coop_rooms where id = p_room for update;
  if not found or not exists (select 1 from public.edu_coop_members where room_id = p_room and user_id = v_user) then
    return public.edu_coop_err('not a member');
  end if;
  if r.status <> 'IN_GAME' then
    return public.edu_coop_err('room not in game');
  end if;
  if jsonb_typeof(p_starters) <> 'array' or jsonb_array_length(p_starters) not between 1 and 6
     or length(p_starters::text) > 20000 then
    return public.edu_coop_err('invalid starters');
  end if;
  if exists (select 1 from public.edu_coop_members where room_id = p_room and user_id = v_user and starters is not null) then
    return public.edu_coop_err('starters already set');
  end if;
  update public.edu_coop_members set starters = p_starters where room_id = p_room and user_id = v_user;
  update public.edu_coop_rooms set rev = rev + 1, last_active = now() where id = p_room;
  return json_build_object('ok', true);
end $$;

-- 같은 판을 만들기 위한 정보: 씨앗, 두 사람의 스타팅. 두 사람이 모두 올리기 전에는 ready=false.
create or replace function public.edu_coop_run_info(p_token text, p_room uuid)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  r public.edu_coop_rooms;
  v_ready boolean;
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  select * into r from public.edu_coop_rooms where id = p_room;
  if not found or not exists (select 1 from public.edu_coop_members where room_id = p_room and user_id = v_user) then
    return public.edu_coop_err('not a member');
  end if;
  v_ready := (select count(*) = 2 and bool_and(starters is not null) from public.edu_coop_members where room_id = p_room);
  return json_build_object(
    'ok', true,
    'seed', r.seed,
    'ready', coalesce(v_ready, false),
    'mySeat', (select seat from public.edu_coop_members where room_id = p_room and user_id = v_user),
    'starters', case when coalesce(v_ready, false) then
        (select json_agg(json_build_object('seat', seat, 'starters', starters) order by seat)
           from public.edu_coop_members where room_id = p_room)
      else null end
  );
end $$;

-- 조작하는 사람이 입력(버튼)을 올린다. 방 사람만, 게임 중에만, 너무 빠르지 않게.
create or replace function public.edu_coop_input_put(p_token text, p_room uuid, p_mode int, p_phase text, p_button int)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  r public.edu_coop_rooms;
  v_seat int;
  v_id bigint;
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  select * into r from public.edu_coop_rooms where id = p_room;
  select seat into v_seat from public.edu_coop_members where room_id = p_room and user_id = v_user;
  if not found or v_seat is null then
    return public.edu_coop_err('not a member');
  end if;
  if r.status <> 'IN_GAME' then
    return public.edu_coop_err('room not in game');
  end if;
  if p_button not between 0 and 40 or char_length(coalesce(p_phase, '')) not between 1 and 60 then
    return public.edu_coop_err('invalid input');
  end if;
  -- 자동 입력 프로그램이 마구 보내는 것을 막는다 (10초에 80개)
  if (select count(*) from public.edu_coop_inputs
       where room_id = p_room and seat = v_seat and created_at > now() - interval '10 seconds') >= 80 then
    return public.edu_coop_err('too fast');
  end if;
  insert into public.edu_coop_inputs (room_id, seat, mode, phase, button)
  values (p_room, v_seat, p_mode, p_phase, p_button)
  returning id into v_id;
  update public.edu_coop_members set last_seen = now() where room_id = p_room and user_id = v_user;
  return json_build_object('ok', true, 'id', v_id);
end $$;

-- after 보다 뒤의 입력들을 순서대로 돌려준다
create or replace function public.edu_coop_input_get(p_token text, p_room uuid, p_after bigint)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  if not exists (select 1 from public.edu_coop_members where room_id = p_room and user_id = v_user) then
    return public.edu_coop_err('not a member');
  end if;
  update public.edu_coop_members set last_seen = now() where room_id = p_room and user_id = v_user;
  return json_build_object('ok', true, 'inputs', coalesce((
    select json_agg(json_build_object('id', id, 'seat', seat, 'mode', mode, 'phase', phase, 'button', button) order by id)
      from (select * from public.edu_coop_inputs
             where room_id = p_room and id > coalesce(p_after, 0) order by id limit 300) q
  ), '[]'::json));
end $$;

-- 체크포인트 올리기: 더 뒤의 층만 덮어쓴다 (두 사람이 같은 층을 올려도 먼저 온 것 하나만 남는다)
create or replace function public.edu_coop_checkpoint_put(p_token text, p_room uuid, p_wave int, p_data text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  r public.edu_coop_rooms;
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  select * into r from public.edu_coop_rooms where id = p_room;
  if not found or not exists (select 1 from public.edu_coop_members where room_id = p_room and user_id = v_user) then
    return public.edu_coop_err('not a member');
  end if;
  if r.status not in ('IN_GAME', 'PAUSED') then
    return public.edu_coop_err('room not in game');
  end if;
  if p_wave not between 1 and 200 or char_length(coalesce(p_data, '')) not between 10 and 3000000 then
    return public.edu_coop_err('invalid checkpoint');
  end if;
  insert into public.edu_coop_checkpoints (room_id, wave, data) values (p_room, p_wave, p_data)
  on conflict (room_id) do update set wave = excluded.wave, data = excluded.data, updated_at = now()
   where excluded.wave > public.edu_coop_checkpoints.wave;
  return json_build_object('ok', true);
end $$;

create or replace function public.edu_coop_checkpoint_get(p_token text, p_room uuid)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  c public.edu_coop_checkpoints;
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  if not exists (select 1 from public.edu_coop_members where room_id = p_room and user_id = v_user) then
    return public.edu_coop_err('not a member');
  end if;
  select * into c from public.edu_coop_checkpoints where room_id = p_room;
  if not found then
    return json_build_object('ok', true, 'wave', null, 'data', null,
      'mySeat', (select seat from public.edu_coop_members where room_id = p_room and user_id = v_user));
  end if;
  return json_build_object('ok', true, 'wave', c.wave, 'data', c.data,
    'mySeat', (select seat from public.edu_coop_members where room_id = p_room and user_id = v_user));
end $$;

-- 멈춘 방을 이어서 시작: 방장만, 두 사람이 모두 접속해 있을 때만. 층은 체크포인트 층으로 되돌린다.
create or replace function public.edu_coop_resume(p_token text, p_room uuid)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  r public.edu_coop_rooms;
  c public.edu_coop_checkpoints;
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  select * into r from public.edu_coop_rooms where id = p_room for update;
  if not found or not exists (select 1 from public.edu_coop_members where room_id = p_room and user_id = v_user) then
    return public.edu_coop_err('not a member');
  end if;
  if r.host_id <> v_user then
    return public.edu_coop_err('host only');
  end if;
  if r.status <> 'PAUSED' then
    return public.edu_coop_err('room not paused');
  end if;
  select * into c from public.edu_coop_checkpoints where room_id = p_room;
  if not found then
    return public.edu_coop_err('no checkpoint');
  end if;
  if (select count(*) from public.edu_coop_members where room_id = p_room and last_seen > now() - interval '15 seconds') < 2 then
    return public.edu_coop_err('partner offline');
  end if;
  -- 체크포인트 층부터 다시 시작: 그 층 이후의 관문과 입력 기록을 지운다
  delete from public.edu_coop_gates where room_id = p_room and floor >= c.wave;
  delete from public.edu_coop_inputs where room_id = p_room;
  update public.edu_coop_rooms set status = 'IN_GAME', floor = c.wave, rev = rev + 1, last_active = now() where id = p_room;
  return public.edu_coop_snapshot(p_room, v_user);
end $$;

-- 판이 끝났다 (전멸 또는 200층 클리어). 두 사람 중 누가 불러도 한 번만 반영된다.
create or replace function public.edu_coop_finish(p_token text, p_room uuid, p_victory boolean)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_user uuid := public.edu_user_from_token(p_token);
  r public.edu_coop_rooms;
begin
  if v_user is null then
    return public.edu_coop_err('session not found');
  end if;
  select * into r from public.edu_coop_rooms where id = p_room for update;
  if not found or not exists (select 1 from public.edu_coop_members where room_id = p_room and user_id = v_user) then
    return public.edu_coop_err('not a member');
  end if;
  if r.status in ('IN_GAME', 'PAUSED') then
    update public.edu_coop_rooms
       set status = case when coalesce(p_victory, false) then 'COMPLETED' else 'CLOSED' end,
           rev = rev + 1, last_active = now()
     where id = p_room;
  end if;
  return json_build_object('ok', true);
end $$;

-- #endregion

-- #region 함수 실행 권한

revoke execute on function public.edu_coop_err(text) from public;
revoke execute on function public.edu_coop_new_code() from public;
revoke execute on function public.edu_coop_snapshot(uuid, uuid) from public;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'edu_coop_create(text,text,text)', 'edu_coop_join(text,text,text,text)', 'edu_coop_mine(text)',
    'edu_coop_state(text,uuid)', 'edu_coop_ready(text,uuid,boolean,jsonb)', 'edu_coop_leave(text,uuid)',
    'edu_coop_start(text,uuid)', 'edu_coop_gate_open(text,uuid)', 'edu_coop_gate_choose(text,uuid,text)',
    'edu_coop_gate_submit(text,uuid,int)', 'edu_coop_reward_claim(text,uuid)', 'edu_coop_next_floor(text,uuid)',
    'edu_coop_starters_put(text,uuid,jsonb)', 'edu_coop_run_info(text,uuid)',
    'edu_coop_input_put(text,uuid,int,text,int)', 'edu_coop_input_get(text,uuid,bigint)',
    'edu_coop_checkpoint_put(text,uuid,int,text)', 'edu_coop_checkpoint_get(text,uuid)', 'edu_coop_resume(text,uuid)', 'edu_coop_finish(text,uuid,boolean)'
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
