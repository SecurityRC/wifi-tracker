#!/bin/bash
# Local copy of what Supabase runs: Postgres plus PostgREST. Needs Postgres 16 and a postgrest binary in $PR.
set -e; D=/tmp/wtpg; B=/usr/lib/postgresql/16/bin; pkill postgrest || true; su postgres -c "$B/pg_ctl -D $D stop -m immediate" 2>/dev/null || true; rm -rf $D
su postgres -c "$B/initdb -D $D -A trust >/dev/null && $B/pg_ctl -D $D -o '-p 5544 -k /tmp' -l /tmp/wtpg.log -w start >/dev/null"
Q="psql -h /tmp -p 5544 -U postgres -v ON_ERROR_STOP=1 -q"
$Q -c "create role anon nologin; create role authenticated nologin; create role authenticator login noinherit; grant anon, authenticated to authenticator; alter default privileges in schema public grant all on functions to anon, authenticated; alter default privileges in schema public grant all on tables to anon, authenticated"
$Q -f db/setup.sql; $Q -f db/setup.sql
printf 'db-uri="postgres://authenticator@localhost:5544/postgres"\ndb-schemas="public"\ndb-anon-role="anon"\nserver-port=5545\n' > /tmp/pr.conf
nohup ${PR:-/home/claude/prbin/postgrest} /tmp/pr.conf > /tmp/pr.log 2>&1 &
sleep 2
