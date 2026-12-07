-- ============================================================================================================
-- 0012_playback_progress.sql
-- Purpose : signed playback and free-audio progress (PLAN.md Sprint 5.10, B3c; roadmap S4.P3/S3.P2; D35/D36).
--           1. private.can_play_audio(track): staff, or a published track in a published category that has a file.
--              A published track in a draft category is not playable (D36 point 2).
--           2. public.playback_key(kind, item): one call that asks "may this caller receive a GET URL?" and, only
--              when the answer is yes, returns the object key to sign. Lessons use private.can_play_lesson (preview
--              or owned; staff always). Audio uses can_play_audio. It runs with the caller's own session, so no
--              service-role read is needed (SECURITY-REVIEW.md §8 S-05, D47). A refused caller gets no key.
--           3. public.audio_progress: a member's free-audio position, own rows only, written only for playable
--              audio (the same rule as playback). It mirrors lesson_progress so /api/progress keeps one shape.
-- Requires: 0000-0005 (private.is_staff/is_owner, private.set_updated_at, the content tables).
-- Re-run  : safe (create table if not exists, create or replace, idempotent grants and policies).
-- Rollback: supabase/rollback/0012_playback_progress.down.sql
-- D45     : 0000-0011 are not edited; this file changes them forward.
-- ============================================================================================================

-- ---------- May the current user play this audio? -----------------------------------------------------------
-- Security definer because anon/authenticated may not read r2_key (D35) and the category status must be checked
-- even when the track row is public. Staff preview any item, as in the mock.
create or replace function private.can_play_audio(track uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_staff() or exists (
    select 1 from public.audio_tracks t
    join public.audio_categories c on c.id = t.category_id
    where t.id = track
      and t.status = 'published'
      and c.status = 'published'
      and t.r2_key is not null
  )
$$;
revoke all on function private.can_play_audio(uuid) from public;
grant execute on function private.can_play_audio(uuid) to anon, authenticated, service_role;

-- ---------- The one question the app asks before signing, and the key it signs --------------------------------
-- A wrapper because PostgREST exposes only the public schema. It checks the caller's own session/entitlement, never a
-- value sent by the browser. Always one row: (false, null) for a refusal, an unknown kind or an unknown id;
-- (true, null) when the item may be played but has no file yet; (true, key) otherwise. Returning the key to a caller
-- who may play the item reveals nothing new: the presigned URL the app gives them contains the same key in its path.
-- r2_key stays ungranted on the tables (D35); this is the only way an API role reads it outside the staff functions.
drop function if exists public.playback_allowed(text, uuid);
create or replace function public.playback_key(kind text, item uuid)
returns table (allowed boolean, object_key text) language sql stable security definer set search_path = '' as $$
  with permission as (
    select coalesce(case kind
      when 'lesson' then private.can_play_lesson(item)
      when 'audio'  then private.can_play_audio(item)
      else false
    end, false) as ok
  )
  select p.ok,
         case when not p.ok then null
              when kind = 'lesson' then (select l.r2_key from public.lessons l where l.id = item)
              else (select t.r2_key from public.audio_tracks t where t.id = item)
         end
    from permission p
$$;
revoke all on function public.playback_key(text, uuid) from public;
grant execute on function public.playback_key(text, uuid) to anon, authenticated, service_role;

-- ---------- Free-audio progress -----------------------------------------------------------------------------
create table if not exists public.audio_progress (
  user_id          uuid not null references public.profiles (id) on delete cascade,
  track_id         uuid not null references public.audio_tracks (id) on delete cascade,
  position_seconds int not null default 0 check (position_seconds between 0 and 86400),
  completed_at     timestamptz,
  updated_at       timestamptz not null default now(),
  primary key (user_id, track_id)
);
alter table public.audio_progress enable row level security;
create index if not exists audio_progress_user_idx on public.audio_progress (user_id, updated_at desc);

drop trigger if exists trg_90_updated_at on public.audio_progress;
create trigger trg_90_updated_at before update on public.audio_progress
  for each row execute function private.set_updated_at();

-- The same column grant as lesson_progress: members write their own rows; anon has none.
revoke all on public.audio_progress from anon, authenticated;
grant select, insert, update on public.audio_progress to authenticated;

-- Own rows only, and only for audio the caller may play. The owner reads all for support.
drop policy if exists audio_progress_select on public.audio_progress;
create policy audio_progress_select on public.audio_progress for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_owner()));
drop policy if exists audio_progress_insert on public.audio_progress;
create policy audio_progress_insert on public.audio_progress for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_play_audio(track_id));
drop policy if exists audio_progress_update on public.audio_progress;
create policy audio_progress_update on public.audio_progress for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.can_play_audio(track_id));

insert into private.schema_migrations (version) values ('0012') on conflict (version) do nothing;
