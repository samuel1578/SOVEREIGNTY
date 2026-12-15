-- ============================================================================================================
-- rollback/0016_audio_files.down.sql - undoes 0016_audio_files.sql.
-- Re-run  : safe (if exists, if not exists).
-- Refuses : while one object is used by two items (two lessons, two tracks, or a lesson and a track): 0010's rule
--           "one object, one row" can't hold again. It stops with an error and changes nothing; give each item its
--           own file (or remove the file from one of them) and run it again.
-- Warning : deploy the app version before 0016 first. That app writes r2_key directly, which works again here.
--           r2_key, mime and size_bytes are already filled on every row (0016 kept them in step), so playback is
--           unchanged. Objects in R2 are not touched.
-- ============================================================================================================

do $$
begin
  if exists (
    select r2_key from (
      select r2_key from public.lessons where r2_key is not null
      union all
      select r2_key from public.audio_tracks where r2_key is not null) k
    group by r2_key having count(*) > 1
  ) then
    raise exception 'An audio file is used by more than one lesson or track. Give each its own file, then run this again.';
  end if;
end
$$;

-- ---------- The picker, the recorder and the helpers --------------------------------------------------------------
drop function if exists public.admin_audio_files(text, timestamptz, uuid, int);
drop function if exists public.record_audio_file(uuid, text, bigint, int);

-- ---------- The attach guard of 0010 --------------------------------------------------------------------------------
drop trigger if exists trg_20_audio_file on public.lessons;
drop trigger if exists trg_20_audio_file on public.audio_tracks;
drop function if exists private.sync_audio_file();
drop function if exists private.backfill_audio_files();
drop function if exists private.audio_file_for_key(text, text, bigint, int);
drop function if exists private.audio_file_object(uuid);
drop trigger if exists trg_20_r2_key on public.lessons;
create trigger trg_20_r2_key before insert or update of r2_key on public.lessons
  for each row execute function private.guard_r2_key();
drop trigger if exists trg_20_r2_key on public.audio_tracks;
create trigger trg_20_r2_key before insert or update of r2_key on public.audio_tracks
  for each row execute function private.guard_r2_key();

-- ---------- r2_key is unique again (0002's constraint, 0010's index) --------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'lessons_r2_key_key') then
    alter table public.lessons add constraint lessons_r2_key_key unique (r2_key);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'audio_tracks_r2_key_key') then
    alter table public.audio_tracks add constraint audio_tracks_r2_key_key unique (r2_key);
  end if;
end
$$;
create unique index if not exists lessons_r2_key_unique on public.lessons (r2_key) where r2_key is not null;
create unique index if not exists audio_tracks_r2_key_unique on public.audio_tracks (r2_key) where r2_key is not null;

-- ---------- guard_content as 0004 wrote it ------------------------------------------------------------------------
create or replace function private.guard_content()
returns trigger language plpgsql set search_path = '' as $$
declare
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  live boolean := (o->>'status') = 'published';
  always_owner text[] := array['status', 'published_at'];
  live_owner text[] := '{}';
  transcript text[] := '{}';
  k text;
begin
  if current_user not in ('anon', 'authenticated') or private.is_owner() then
    return new;
  end if;
  case tg_table_name
    when 'lessons' then
      always_owner := always_owner || array['is_preview'];
      live_owner := array['tier_id', 'module_id', 'r2_key', 'mime', 'size_bytes', 'duration_seconds'];
      transcript := array['transcript_md', 'transcript_draft_md', 'transcript_status', 'transcript_approved_at', 'transcript_approved_by'];
    when 'audio_tracks' then
      if not private.can('edit_images') then always_owner := always_owner || array['cover_key']; end if;
      live_owner := array['category_id', 'r2_key', 'mime', 'size_bytes', 'duration_seconds'];
      transcript := array['transcript_md', 'transcript_draft_md', 'transcript_status', 'transcript_approved_at', 'transcript_approved_by'];
    when 'audio_categories' then
      always_owner := always_owner || array['slug'];
    when 'course_modules' then
      always_owner := always_owner || array['tier_id'];
    else
      null;
  end case;
  foreach k in array always_owner || case when live then live_owner else '{}'::text[] end loop
    if (o->k) is distinct from (n->k) then
      raise exception 'Only the owner can change % here.', k using errcode = '42501';
    end if;
  end loop;
  foreach k in array transcript loop
    if (o->k) is distinct from (n->k)
       and not private.can(case when live then 'edit_live_transcript' else 'edit_unpublished_transcript' end) then
      raise exception 'Only the owner can change the transcript of live content.' using errcode = '42501';
    end if;
  end loop;
  return new;
end
$$;
revoke all on function private.guard_content() from public, anon, authenticated;

-- ---------- Playback as 0012 wrote it -------------------------------------------------------------------------------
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

-- ---------- The columns and the library ----------------------------------------------------------------------------
drop index if exists public.lessons_audio_file_idx;
drop index if exists public.audio_tracks_audio_file_idx;
alter table public.lessons drop column if exists audio_file_id;
alter table public.audio_tracks drop column if exists audio_file_id;
drop table if exists public.audio_files;

delete from private.schema_migrations where version = '0016';
