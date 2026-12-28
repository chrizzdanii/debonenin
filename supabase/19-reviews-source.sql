-- "How did you hear about us" + customer reviews. Run ONCE in the Supabase SQL editor. Safe to run twice.
alter table users add column if not exists heard text;
create table if not exists reviews (uid integer primary key references users(id) on delete cascade, name text not null, stars int not null check (stars between 1 and 5), body text not null, approved boolean not null default false, at timestamptz not null default now());
do $$ begin
  alter table public.reviews enable row level security;
  if exists (select 1 from pg_roles where rolname='anon') then revoke all on public.reviews from anon; end if;
  if exists (select 1 from pg_roles where rolname='authenticated') then revoke all on public.reviews from authenticated; end if;
  if exists (select 1 from pg_roles where rolname='dv_app') then
    grant select,insert,update,delete on public.reviews to dv_app;
    drop policy if exists dv_app_all on public.reviews;
    create policy dv_app_all on public.reviews for all to dv_app using (true) with check (true);
  end if;
end $$;
