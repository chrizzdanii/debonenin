-- Run once in the Supabase SQL editor (safe to run again).
-- Lets the admin Users page show when each customer last logged in and was last active.
alter table users add column if not exists last_login timestamptz;
alter table users add column if not exists last_seen timestamptz;
-- Give existing users a starting point from their last transaction, so the column is not empty on day one.
update users u set last_seen = t.m from (select uid, max(at) m from tx group by uid) t where t.uid = u.id and u.last_seen is null;
