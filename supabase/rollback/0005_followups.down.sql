-- ============================================================================================================
-- rollback/0005_followups.down.sql — undoes 0005_followups.sql, back to the state 0004 left.
-- Re-run: safe. Rate-limit counts are lost (they are short-lived by design).
-- ============================================================================================================

-- 3. Rate limits
drop function if exists public.rate_limit_hit(text, int, int);
drop function if exists private.rate_limit_hit(text, int, int);
drop index if exists private.rate_limits_expires_idx;
alter table private.rate_limits drop column if exists expires_at;

-- 2. Audio visibility as in 0004
drop policy if exists audio_tracks_select on public.audio_tracks;
create policy audio_tracks_select on public.audio_tracks for select to anon, authenticated
  using (status = 'published' or (select private.is_staff()));
drop function if exists private.audio_category_published(uuid);

-- 1. Helpers back on private."current_role"()
create or replace function private."current_role"()
returns public.app_role language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = (select auth.uid())
$$;
revoke all on function private."current_role"() from public;
grant execute on function private."current_role"() to anon, authenticated, service_role;

create or replace function private.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private."current_role"() in ('owner', 'assistant'), false)
$$;
create or replace function private.is_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private."current_role"() = 'owner', false)
$$;
create or replace function private.can(action text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case private."current_role"()
    when 'owner' then true
    when 'assistant' then action = any (array['write_content', 'edit_unpublished_transcript', 'write_coaching_settings'])
    else false
  end
$$;
drop function if exists private.user_role();

delete from private.schema_migrations where version = '0005';
