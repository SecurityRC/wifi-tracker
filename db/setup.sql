-- Convention Wi-Fi tracker: database setup. Safe to run again.
-- Paste all of this into the Supabase SQL Editor and press Run.
-- Every table sits in the private schema "app". The web page can only call the wt_ functions at the end,
-- and each one checks who is signed in.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists app;
revoke all on schema app from public, anon, authenticated;

create table if not exists app.users(
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 40),
  role text not null check (role in ('admin','crew','helper')),
  pin text not null, active boolean not null default true,
  fails int not null default 0, locks int not null default 0, locked_until timestamptz,
  last_seen timestamptz, created_at timestamptz not null default now());
create unique index if not exists users_name on app.users (lower(name));
create table if not exists app.sessions(
  token bytea primary key, user_id uuid not null references app.users on delete cascade,
  expires_at timestamptz not null);
create index if not exists sessions_user on app.sessions(user_id);
create sequence if not exists app.seq;
create table if not exists app.docs(
  coll text not null, id text not null, data jsonb, seq bigint not null,
  owner uuid, owner_name text, updated_by uuid, updated_at timestamptz not null default now(),
  primary key (coll, id));
create index if not exists docs_seq on app.docs(seq);
create table if not exists app.files(
  id text primary key, data text not null, owner uuid, created_at timestamptz not null default now());
alter table app.users enable row level security;
alter table app.sessions enable row level security;
alter table app.docs enable row level security;
alter table app.files enable row level security;

-- helpers, not callable from the web page
create or replace function app.new_pin() returns text language plpgsql volatile set search_path='' as $$
declare b bytea; p text;
begin
  loop
    b := extensions.gen_random_bytes(4);
    p := lpad(((get_byte(b,0)::bigint*16777216 + get_byte(b,1)*65536 + get_byte(b,2)*256 + get_byte(b,3)) % 1000000)::text, 6, '0');
    exit when p !~ '^(\d)\1{5}$' and p not in ('123456','654321','012345');
  end loop;
  return p;
end $$;
create or replace function app.hash(p text) returns text language sql volatile set search_path='' as
$$ select extensions.crypt(p, extensions.gen_salt('bf', 10)) $$;
create or replace function app.merge(a jsonb, b jsonb) returns jsonb language sql immutable set search_path='' as $$
  select coalesce(a,'{}'::jsonb) || coalesce((select jsonb_object_agg(k, case
    when jsonb_typeof(v)='object' and jsonb_typeof(a->k)='object' then (a->k) || v else v end) from jsonb_each(b) e(k,v)), '{}'::jsonb) $$;
create or replace function app.who(p_token text) returns app.users language plpgsql volatile set search_path='' as $$
declare u app.users; t bytea := sha256(convert_to(coalesce(p_token,''),'UTF8'));
begin
  select x.* into u from app.sessions s join app.users x on x.id = s.user_id
    where s.token = t and s.expires_at > now() and x.active;
  if u.id is null then return null; end if;
  if u.last_seen is null or u.last_seen < now() - interval '10 minutes' then
    update app.users set last_seen = now() where id = u.id;
    update app.sessions set expires_at = now() + interval '45 days' where token = t;
  end if;
  return u;
end $$;
-- Run by hand in the SQL Editor to create or rescue an administrator. Returns the PIN once.
create or replace function app.make_admin(p_name text) returns text language plpgsql volatile set search_path='' as $$
declare p text := app.new_pin();
begin
  insert into app.users(name, role, pin) values (trim(p_name), 'admin', app.hash(p))
  on conflict (lower(name)) do update set role='admin', pin=excluded.pin, active=true, fails=0, locks=0, locked_until=null;
  return p;
end $$;

-- functions the web page calls
create or replace function public.wt_signin(p_name text, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare u app.users; t text; ok boolean;
begin
  select * into u from app.users where lower(name) = lower(trim(coalesce(p_name,''))) for update;
  if u.id is not null and u.locked_until > now() then
    return jsonb_build_object('err','locked','minutes', ceil(extract(epoch from u.locked_until - now())/60)); end if;
  ok := extensions.crypt(left(coalesce(p_pin,''),20), coalesce(u.pin, '$2a$10$abcdefghijklmnopqrstuuKcU0vFMnXWbmTG3nR0YpFJ1i6yYV3xW')) = u.pin;
  if u.id is null or not u.active or ok is not true then
    if u.id is not null then
      if u.fails + 1 >= 5 then
        update app.users set fails = 0, locks = locks + 1, locked_until = now() + least(interval '15 minutes' * power(2, least(locks,7)), interval '24 hours') where id = u.id;
      else update app.users set fails = fails + 1 where id = u.id; end if;
    end if;
    return jsonb_build_object('err','wrong'); end if;
  update app.users set fails = 0, locks = 0, locked_until = null, last_seen = now() where id = u.id;
  delete from app.sessions where expires_at < now();
  t := encode(extensions.gen_random_bytes(32),'hex');
  insert into app.sessions values (sha256(convert_to(t,'UTF8')), u.id, now() + interval '45 days');
  return jsonb_build_object('token', t, 'id', u.id, 'name', u.name, 'role', u.role);
end $$;

create or replace function public.wt_signout(p_token text) returns jsonb
language sql volatile security definer set search_path='' as $$
  with d as (delete from app.sessions where token = sha256(convert_to(coalesce(p_token,''),'UTF8')) returning 1)
  select jsonb_build_object('ok', true) from (select count(*) from d) x $$;

create or replace function public.wt_pull(p_token text, p_since bigint) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare u app.users := app.who(p_token); top bigint; rows jsonb; n int; last bigint;
begin
  if u.id is null then return jsonb_build_object('err','signin'); end if;
  select coalesce(max(seq),0) into top from app.docs;
  select coalesce(jsonb_agg(jsonb_build_array(coll,id,data) order by seq),'[]'), count(*), max(seq) into rows, n, last from (
    select coll,id,data,seq from app.docs where seq > p_since and (u.role <> 'helper' or coll in ('tally','splash')) order by seq limit 1000) q;
  return jsonb_build_object('id',u.id,'name',u.name,'role',u.role,'reset', p_since > top,'docs',rows,'more', n = 1000,
    'seq', case when n = 1000 then last else top end,
    'venue', (select extract(epoch from created_at)::bigint from app.files where id='venue' and u.role <> 'helper'));
end $$;

create or replace function public.wt_push(p_token text, p_op text, p_coll text, p_id text, p_data jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare u app.users := app.who(p_token); d app.docs; v jsonb := p_data; mine boolean;
begin
  if u.id is null then return jsonb_build_object('err','signin'); end if;
  if p_op is null or p_coll is null or p_id is null or p_op not in ('set','merge','del')
     or p_coll not in ('places','readings','issues','photos','splash','tally') or p_id !~ '^[A-Za-z0-9_-]{1,60}$'
     or (p_op <> 'del' and (v is null or jsonb_typeof(v) <> 'object' or pg_column_size(v) > case when p_coll='tally' then 200000 else 16000 end))
  then return jsonb_build_object('err','invalid'); end if;
  if u.role = 'helper' and p_coll <> 'tally' then return jsonb_build_object('err','denied'); end if;
  -- one writer at a time, so a phone reading by sequence number can never skip a change
  perform pg_advisory_xact_lock(72727);
  select * into d from app.docs where coll = p_coll and id = p_id;
  mine := d.owner is null or d.owner = u.id or u.role = 'admin';
  if d.id is not null and d.data is not null and not mine and (p_op = 'del' or p_coll in ('tally','photos','splash')) then
    return jsonb_build_object('err','denied'); end if;
  if p_op = 'del' then
    update app.docs set data = null, seq = nextval('app.seq'), updated_by = u.id, updated_at = now() where coll = p_coll and id = p_id;
    if p_coll = 'photos' then delete from app.files where id = 'photo-' || p_id; end if;
    return jsonb_build_object('ok', true); end if;
  if d.id is null and (select count(*) from app.docs) >= 20000 then return jsonb_build_object('err','full'); end if;
  if p_op = 'merge' then v := app.merge(d.data, v); end if;
  -- names come from the sign-in, never from the phone
  if p_coll <> 'tally' then v := v || jsonb_build_object('by', coalesce(case when p_coll = 'places' then null else d.owner_name end, u.name)); end if;
  insert into app.docs(coll,id,data,seq,owner,owner_name,updated_by) values (p_coll,p_id,v,nextval('app.seq'),u.id,u.name,u.id)
  on conflict (coll,id) do update set data = excluded.data, seq = excluded.seq, updated_by = excluded.updated_by, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.wt_file_get(p_token text, p_id text) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare u app.users := app.who(p_token);
begin
  if u.id is null then return jsonb_build_object('err','signin'); end if;
  -- helpers only get the pictures an admin has shared in the guide
  if u.role = 'helper' and not exists (select 1 from app.docs g join app.users o on o.id = g.owner and o.role = 'admin', jsonb_array_elements(case when jsonb_typeof(g.data->'pics')='array' then g.data->'pics' else '[]' end) x
    where g.coll='splash' and g.id='guide' and 'photo-' || (x->>1) = p_id) then return jsonb_build_object('err','denied'); end if;
  return jsonb_build_object('data', (select data from app.files where id = p_id));
end $$;

create or replace function public.wt_file_put(p_token text, p_id text, p_data text) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare u app.users := app.who(p_token);
begin
  if u.id is null then return jsonb_build_object('err','signin'); end if;
  if p_id = 'venue' then
    if u.role <> 'admin' then return jsonb_build_object('err','denied'); end if;
    if p_data is null or length(p_data) > 6000000 or left(p_data,1) <> '{' then return jsonb_build_object('err','invalid'); end if;
  else
    if u.role = 'helper' then return jsonb_build_object('err','denied'); end if;
    if p_id is null or p_id !~ '^photo-[A-Za-z0-9_-]{1,60}$' or p_data is null or p_data !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' or length(p_data) > 900000
      then return jsonb_build_object('err','invalid'); end if;
    if (select count(*) from app.files) > 400 then return jsonb_build_object('err','full'); end if;
    if exists (select 1 from app.files where id = p_id and owner <> u.id) then return jsonb_build_object('err','denied'); end if;
  end if;
  insert into app.files(id,data,owner) values (p_id,p_data,u.id) on conflict (id) do update set data = excluded.data, created_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- the upload half of the speed test: checks who it is, then throws the data away
create or replace function public.wt_sink(p_token text, p_data text) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare u app.users := app.who(p_token);
begin
  if u.id is null then return jsonb_build_object('err','signin'); end if;
  return jsonb_build_object('ok', length(p_data) <= 1200000);
end $$;

-- p_do: list, add, role, pin, off, on
create or replace function public.wt_people(p_token text, p_do text, p_id uuid default null, p_name text default null, p_role text default null) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare u app.users := app.who(p_token); p text; x app.users;
begin
  if u.id is null then return jsonb_build_object('err','signin'); end if;
  if u.role <> 'admin' then return jsonb_build_object('err','denied'); end if;
  perform pg_advisory_xact_lock(72728);
  if p_do in ('add','on') and (select count(*) from app.users where active) >= 20 then return jsonb_build_object('err','limit'); end if;
  if p_do in ('add','role') and coalesce(p_role,'') not in ('admin','crew','helper') then return jsonb_build_object('err','invalid'); end if;
  if p_do = 'add' then
    if char_length(trim(coalesce(p_name,''))) not between 2 and 40 then return jsonb_build_object('err','invalid'); end if;
    if exists (select 1 from app.users where lower(name) = lower(trim(p_name))) then return jsonb_build_object('err','taken'); end if;
    p := app.new_pin(); insert into app.users(name,role,pin) values (trim(p_name),p_role,app.hash(p));
  elsif p_do <> 'list' then
    select * into x from app.users where id = p_id;
    if x.id is null then return jsonb_build_object('err','invalid'); end if;
    if x.id = u.id and p_do in ('role','off') then return jsonb_build_object('err','self'); end if;
    if p_do = 'role' then update app.users set role = p_role where id = x.id;
    elsif p_do = 'on' then update app.users set active = true where id = x.id;
    elsif p_do = 'off' then update app.users set active = false where id = x.id; delete from app.sessions where user_id = x.id;
    elsif p_do = 'pin' then p := app.new_pin(); update app.users set pin = app.hash(p), fails = 0, locks = 0, locked_until = null where id = x.id;
      delete from app.sessions where user_id = x.id and x.id <> u.id;
    else return jsonb_build_object('err','invalid'); end if;
  end if;
  return jsonb_build_object('pin', p, 'people', (select jsonb_agg(jsonb_build_object('id',id,'name',name,'role',role,'active',active,
    'locked', coalesce(locked_until > now(), false), 'seen', extract(epoch from last_seen)*1000) order by not active, lower(name)) from app.users));
end $$;

revoke all on all tables in schema app from public, anon, authenticated;
revoke all on all functions in schema app from public, anon, authenticated;
do $$ declare f record; begin
  for f in select oid::regprocedure as s from pg_proc where pronamespace = 'public'::regnamespace and proname like 'wt\_%' loop
    execute format('revoke all on function %s from public, authenticated', f.s);
    execute format('grant execute on function %s to anon', f.s);
  end loop; end $$;
notify pgrst, 'reload schema';
