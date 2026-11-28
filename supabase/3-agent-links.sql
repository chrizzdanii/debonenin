-- Run this ONCE in the Supabase SQL editor if your database already existed before the agent registration links.
-- (A brand new database gets this table from 1-schema.sql.) It is safe to run twice.
create table if not exists agent_links (
  token text primary key,
  note text,
  created timestamptz default now(),
  created_by text,
  expires_at timestamptz,
  revoked_at timestamptz,
  used_by integer references users(id),
  used_at timestamptz
);

alter table public.agent_links enable row level security;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke all on public.agent_links from anon; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then revoke all on public.agent_links from authenticated; end if;
  if exists (select 1 from pg_roles where rolname = 'dv_app') then
    grant select, insert, update, delete on public.agent_links to dv_app;
    drop policy if exists dv_app_all on public.agent_links;
    create policy dv_app_all on public.agent_links for all to dv_app using (true) with check (true);
  end if;
end $$;
