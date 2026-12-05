-- ============================================================================================================
-- 0007_staff_sessions.sql
-- Purpose : staff sign-in (PLAN.md Sprint 5.4; docs/DECISIONS.md D33, D40). Numbered 0007 because 0006 is reserved
--           for Sprint 5.5b (site copy); the two are independent, so 0006 may run after this file.
--           1. public.session_started_at(): when the caller's current session began (auth.sessions.created_at for
--              the JWT's session_id). The app refuses admin work once a staff session is older than its time box
--              (lib/staff-session.ts, 12 hours). Supabase's own time-boxed sessions need the Pro plan.
--           2. private.staff_devices and public.note_staff_device(fingerprint): the devices each staff member has
--              signed in from, as salted hashes only (lib/staff-device.ts). A first-seen device gets an alert email.
-- Requires: 0000–0005
-- Re-run  : safe (create … if not exists; create or replace; on conflict do nothing).
-- Rollback: supabase/rollback/0007_staff_sessions.down.sql
-- ============================================================================================================

-- ---------- 1. Session start --------------------------------------------------------------------------------
-- Reads auth.sessions, which the Data API roles can't, so it is security definer. It only ever answers for the
-- caller's own current session: the session id comes from the verified JWT and must belong to auth.uid().
-- A missing or malformed session_id answers null (the app treats an unknown start as expired: sign in again).
create or replace function public.session_started_at()
returns timestamptz language sql stable security definer set search_path = '' as $$
  select s.created_at
  from auth.sessions s
  where (select auth.jwt() ->> 'session_id') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    and s.id = ((select auth.jwt() ->> 'session_id'))::uuid
    and s.user_id = (select auth.uid())
$$;
revoke all on function public.session_started_at() from public, anon;
grant execute on function public.session_started_at() to authenticated;

-- ---------- 2. Staff devices --------------------------------------------------------------------------------
create table if not exists private.staff_devices (
  user_id       uuid not null references auth.users (id) on delete cascade,
  -- HMAC-SHA256 of a coarse browser, operating system and network, keyed with the server's salt. Nothing readable.
  fingerprint   text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  primary key (user_id, fingerprint)
);
revoke all on private.staff_devices from public, anon, authenticated;

-- Called by the app right after sign-in, with the signed-in user's own client. Staff only: anyone else gets
-- 'not-staff' and nothing is stored. Answers 'new' the first time a device is seen for this person, else 'known'.
create or replace function public.note_staff_device(fingerprint text)
returns text language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  me uuid := (select auth.uid());
  inserted boolean;
begin
  if me is null or not (select private.is_staff()) then
    return 'not-staff';
  end if;
  if note_staff_device.fingerprint is null or note_staff_device.fingerprint !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid device fingerprint' using errcode = '22023';
  end if;
  insert into private.staff_devices (user_id, fingerprint) values (me, note_staff_device.fingerprint)
  on conflict (user_id, fingerprint) do update set last_seen_at = now()
  returning (xmax = 0) into inserted;
  return case when inserted then 'new' else 'known' end;
end
$$;
revoke all on function public.note_staff_device(text) from public, anon;
grant execute on function public.note_staff_device(text) to authenticated;

insert into private.schema_migrations (version) values ('0007') on conflict (version) do nothing;
