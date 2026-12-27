-- One welcome bonus per person. Run ONCE in the Supabase SQL editor. Safe to run twice and never deletes data.
create table if not exists bonus_claims (
  uid integer primary key references users(id),
  email_key text not null unique, phone_key text unique, device text, ip text, at timestamptz not null default now()
);
-- remember everyone who already received it
insert into bonus_claims(uid,email_key,phone_key)
select u.id, md5(case when split_part(lower(u.email),'@',2) in ('gmail.com','googlemail.com')
    then replace(split_part(split_part(lower(u.email),'@',1),'+',1),'.','') || '@gmail.com'
    else split_part(split_part(lower(u.email),'@',1),'+',1) || '@' || split_part(lower(u.email),'@',2) end), md5(u.phone)
from users u where exists (select 1 from tx t where t.uid=u.id and t.svc='Bonus credit')
on conflict do nothing;
do $$
declare t text := 'bonus_claims';
begin
  execute format('alter table public.%I enable row level security', t);
  if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on public.%I from anon', t); end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on public.%I from authenticated', t); end if;
  if exists (select 1 from pg_roles where rolname = 'dv_app') then
    execute format('grant select, insert, update, delete on public.%I to dv_app', t);
    execute format('drop policy if exists dv_app_all on public.%I', t);
    execute format('create policy dv_app_all on public.%I for all to dv_app using (true) with check (true)', t);
  end if;
end $$;
