#!/usr/bin/env bash
# 이벤트 상태 조회 부하 시험 (로컬/CI 의 임시 PostgreSQL 전용 — 운영 서버에는 절대 실행하지 않는다)
# 사용: PGHOST=... PGUSER=... PGDATABASE=... bash test/edu/sql/event-load.sh [초]
set -euo pipefail
SEC="${1:-8}"
psql -q -v ON_ERROR_STOP=1 <<'SQL' >/dev/null
drop table if exists public.zz_loadtok;
create table public.zz_loadtok (n int primary key, token text);
do $$ declare i int; t text; begin
  for i in 1..100 loop
    perform public.edu_register('load' || i, 'abc123');
    insert into public.zz_loadtok values (i, public.edu_login('load' || i, 'abc123')::jsonb ->> 'token');
  end loop;
end $$;
SQL
cat > /tmp/event-load.pgb <<'PGB'
\set i random(1,100)
select public.edu_event_state((select token from public.zz_loadtok where n = :i));
PGB
for c in 10 25 50 100; do
  echo "== 가상 사용자 $c 명, ${SEC}초 =="
  pgbench -n -c "$c" -j 4 -T "$SEC" -f /tmp/event-load.pgb 2>&1 | grep -E "tps|latency average|failed"
done
psql -q -c "drop table public.zz_loadtok" >/dev/null
psql -q -c "delete from public.edu_users where username_key like 'load%'" >/dev/null
