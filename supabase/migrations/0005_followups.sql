-- ============================================================================================================
-- 0005_followups.sql
-- Purpose : follow-ups to 0004 (PLAN.md Sprint 5.2 follow-ups, before 5.3):
--           1. private."current_role"() becomes private.user_role(). Only the helpers called it (is_staff, is_owner,
--              can); policies call those helpers, so they keep working unchanged. The old function is dropped.
--           2. Free audio: a track is public only when the track AND its category are published.
--           3. Shared rate limits: private.rate_limit_hit(key, max, window_seconds) on private.rate_limits, one
--              atomic statement that also deletes expired rows. public.rate_limit_hit is its Data API door,
--              executable by service_role only (lib/rate-limit.ts calls it with the server's secret key).
-- Requires: 0000–0004
-- Re-run  : safe (create or replace; add column if not exists; drop … if exists).
-- Rollback: supabase/rollback/0005_followups.down.sql
-- ============================================================================================================

-- ---------- 1. private.user_role() --------------------------------------------------------------------------
create or replace function private.user_role()
returns public.app_role language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = (select auth.uid())
$$;

create or replace function private.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.user_role() in ('owner', 'assistant'), false)
$$;

create or replace function private.is_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.user_role() = 'owner', false)
$$;

-- The assistant rules, in one place (unchanged from 0004 apart from the helper's name).
create or replace function private.can(action text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case private.user_role()
    when 'owner' then true
    when 'assistant' then action = any (array['write_content', 'edit_unpublished_transcript', 'write_coaching_settings'])
    else false
  end
$$;

revoke all on function private.user_role() from public;
grant execute on function private.user_role() to anon, authenticated, service_role;

drop function if exists private."current_role"();

-- ---------- 2. Audio: track and category must both be published ---------------------------------------------
create or replace function private.audio_category_published(category uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.audio_categories c where c.id = category and c.status = 'published')
$$;
revoke all on function private.audio_category_published(uuid) from public;
grant execute on function private.audio_category_published(uuid) to anon, authenticated, service_role;

drop policy if exists audio_tracks_select on public.audio_tracks;
create policy audio_tracks_select on public.audio_tracks for select to anon, authenticated
  using ((status = 'published' and (select private.audio_category_published(category_id))) or (select private.is_staff()));

-- ---------- 3. Rate limits ----------------------------------------------------------------------------------
-- Windows differ per limit (1 minute to 1 hour), so each row carries its own expiry: deleting "older than this
-- call's window" would wipe the longer windows of other limits.
alter table private.rate_limits add column if not exists expires_at timestamptz not null default now();
create index if not exists rate_limits_expires_idx on private.rate_limits (expires_at);

-- Counts one attempt for `key` in the current fixed window and says whether it is within `max`.
-- One statement: expired rows are deleted and the counter is upserted atomically (concurrent calls serialise on
-- the row). The key is an HMAC made by the server (lib/rate-limit.ts), never an address or an email.
create or replace function private.rate_limit_hit(key text, max int, window_seconds int)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  starts timestamptz;
  n int;
begin
  if key is null or char_length(key) not between 1 and 128 or max is null or max not between 1 and 100000
     or window_seconds is null or window_seconds not between 1 and 86400 then
    raise exception 'rate_limit_hit: invalid arguments' using errcode = '22023';
  end if;
  starts := to_timestamp(floor(extract(epoch from now()) / window_seconds) * window_seconds);
  with expired as (
    delete from private.rate_limits r where r.expires_at <= now()
  )
  insert into private.rate_limits as r (key, window_start, count, expires_at)
  values (rate_limit_hit.key, starts, 1, starts + make_interval(secs => window_seconds))
  on conflict (key, window_start) do update set count = r.count + 1
  returning r.count into n;
  return n <= max;
end
$$;
revoke all on function private.rate_limit_hit(text, int, int) from public, anon, authenticated;
grant execute on function private.rate_limit_hit(text, int, int) to service_role;

-- The Data API reaches public functions only. Invoker: whoever calls it needs EXECUTE on the private function too,
-- which only service_role has.
create or replace function public.rate_limit_hit(key text, max int, window_seconds int)
returns boolean language sql volatile security invoker set search_path = '' as $$
  select private.rate_limit_hit(key, max, window_seconds)
$$;
revoke all on function public.rate_limit_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, int, int) to service_role;

insert into private.schema_migrations (version) values ('0005') on conflict (version) do nothing;
