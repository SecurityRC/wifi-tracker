-- Removes every entry, photo and person except administrators. The floor plan stays. This cannot be undone.
update app.docs set data = null, seq = nextval('app.seq') where data is not null;
delete from app.files where id <> 'venue';
delete from app.users where role <> 'admin';
