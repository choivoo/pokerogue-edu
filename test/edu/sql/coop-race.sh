#!/usr/bin/env bash
# C37: 여러 명이 동시에 같은 방에 참가하려 해도 방 인원은 2명을 넘지 않는다.
# 사용: PGHOST=... PGUSER=... PGDATABASE=... bash test/edu/sql/coop-race.sh
set -euo pipefail
PSQL="psql -X -q -t -A -v ON_ERROR_STOP=1"

$PSQL -c "truncate public.edu_users cascade" >/dev/null
tokens=()
for i in $(seq 1 9); do
  $PSQL -c "select public.edu_register('racer$i','abc123')" >/dev/null
  tokens+=("$($PSQL -c "select public.edu_login('racer$i','abc123')::jsonb ->> 'token'")")
done

room=$($PSQL -c "select public.edu_coop_create('${tokens[0]}','1.0.1','방장')::jsonb")
code=$(echo "$room" | python3 -c "import json,sys; print(json.load(sys.stdin)['room']['code'])")
room_id=$(echo "$room" | python3 -c "import json,sys; print(json.load(sys.stdin)['room']['id'])")

# 8명이 동시에 참가 요청
out=$(mktemp -d)
for i in $(seq 1 8); do
  ( $PSQL -c "select public.edu_coop_join('${tokens[$i]}','$code','1.0.1','손님$i')::jsonb ->> 'error'" > "$out/$i.txt" ) &
done
wait

ok=$(grep -c '^$' "$out"/*.txt | awk -F: '{s+=$2} END {print s}')   # 오류 없음(빈 줄) = 참가 성공
full=$(cat "$out"/*.txt | grep -c '^room full$' || true)
members=$($PSQL -c "select count(*) from public.edu_coop_members where room_id = '$room_id'")
echo "성공 $ok · 거부(room full) $full · 방 인원 $members"
[ "$ok" -eq 1 ] || { echo "FAIL: 참가에 성공한 사람이 1명이 아님"; exit 1; }
[ "$full" -eq 7 ] || { echo "FAIL: 나머지 7명이 거부되지 않음"; exit 1; }
[ "$members" -eq 2 ] || { echo "FAIL: 방 인원이 2명이 아님"; exit 1; }
echo "ALL RACE CHECKS PASSED"
