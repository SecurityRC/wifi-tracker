-- Fake people and readings for trying the app. Prints each PIN once.
create temp table if not exists s(name text, role text, pin text);
truncate s;
insert into s select n, r, app.new_pin() from (values ('Admin One','admin'),('Tester One','crew'),('Tester Two','crew'),('Helper One','helper'),('Helper Two','helper')) v(n,r);
insert into app.users(name,role,pin) select name,role,app.hash(pin) from s
  on conflict (lower(name)) do update set pin = excluded.pin, role = excluded.role, active = true, fails = 0, locks = 0, locked_until = null;
insert into app.docs(coll,id,data,seq,owner,owner_name)
select c, i, d::jsonb || jsonb_build_object('at', (extract(epoch from now())*1000)::bigint, 'by','Tester One'), nextval('app.seq'), (select id from app.users where name='Tester One'), 'Tester One' from (values
 ('readings','sample1','{"place":"p1","conn":"yes","sig":"strong","down":18,"up":9,"text":"yes","video":"yes","crowd":"some","ev":"Sample event"}'),
 ('readings','sample2','{"place":"p7","conn":"yes","sig":"weak","down":2.1,"up":0.8,"text":"yes","video":"no","crowd":"busy","ev":"Sample event"}'),
 ('readings','sample3','{"place":"p19","conn":"no","crowd":"busy","ev":"Sample event"}'),
 ('places','r105','{"label":"Sample Desk","needs":{"tv":"need","laptop":"ok"}}'),
 ('issues','sample4','{"title":"Sample problem: laptop keeps dropping","place":"r105","st":"open","urg":true,"who":"","note":""}')) v(c,i,d)
on conflict (coll,id) do nothing;
select name, role, pin from s order by role, name;
