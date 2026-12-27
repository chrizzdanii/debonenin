-- Extra profile details. Run ONCE in the Supabase SQL editor. Safe to run twice and never deletes data.
create table if not exists profiles (
  uid integer primary key references users(id),
  gender text not null default '', dob text not null default '', state text not null default '',
  city text not null default '', address text not null default ''
);
do $$
declare t text := 'profiles';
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
