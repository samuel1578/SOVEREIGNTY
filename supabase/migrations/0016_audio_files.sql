-- ============================================================================================================
-- 0016_audio_files.sql
-- Purpose : uploaded audio becomes a library of files that lessons and tracks point at (D54, the expand step).
--           1. public.audio_files: one row per verified object in R2 (id, r2_key, mime, bytes, duration, original
--              name, uploader, time). Staff read it; members and anon don't; no API role inserts, updates or deletes
--              it. Rows come only from the server: public.record_audio_file() after a verified upload, the backfill
--              below, and the legacy path of the trigger in 4.
--           2. lessons.audio_file_id and audio_tracks.audio_file_id: nullable and NOT unique, so one file can be
--              used by several items. Backfilled from the existing r2_keys (names and uploaders from upload_tickets
--              where known) without touching updated_at, the activity log or the cache triggers.
--           3. r2_key stops being unique (0002's column constraint and 0010's partial index). It stays, filled by the
--              trigger in 4 from the file, until 0017 drops it.
--           4. private.sync_audio_file(), trg_20_audio_file (replacing 0010's trg_20_r2_key): when audio_file_id
--              changes, r2_key/mime/size_bytes follow it. Staff with write_content may attach ANY file to a row they
--              may write; on a live row guard_content (5) keeps the change the owner's. A write that still sets
--              r2_key directly (the app before this release, fixtures, the SQL editor) keeps 0010's rule for API
--              roles (the caller's own claimed ticket, used by no other row) and is linked to its file.
--           5. private.guard_content(): 0004's function with audio_file_id added to the owner-only-on-live fields of
--              lessons and audio_tracks. Nothing else changes.
--           6. private.can_play_audio() and public.playback_key() read the file through audio_file_id.
--              public.admin_lessons() / admin_audio_tracks() return `setof` the table, so audio_file_id is in them
--              with no change. The app's publish check ("has audio") reads audio_file_id (lib/backend/content.ts).
--           7. public.admin_audio_files(search, before_at, before_id, max_rows): staff only (42501), keyset pages
--              newest first by (created_at, id), searching file names and the titles of the items that use a file,
--              each file with the lessons and tracks using it.
--           8. public.record_audio_file(ticket, mime, bytes, duration_seconds): staff only, for a ticket the caller
--              claimed; returns the file's id. Repeating it for the same ticket returns the same row.
-- Requires: 0000-0005, 0010 (upload_tickets, private.r2_key_attachable), 0012 (playback_key) and 0013
--           (trg_95_revalidate, switched off during the backfill).
-- Re-run  : safe (if not exists, create or replace, drop ... if exists; the backfill only fills what is missing).
-- Rollback: supabase/rollback/0016_audio_files.down.sql (refuses while a file is used by two items).
-- Release : apply in DEV -> run supabase/tests/0016_audio_files.test.sql -> deploy the app -> check by hand.
--           0017 (drop r2_key and its trigger) is a separate, later step (docs/DECISIONS.md D54).
-- D45     : 0000-0015 are not edited; this file changes them forward.
-- ============================================================================================================

-- ---------- 1. The library ------------------------------------------------------------------------------------
-- r2_key has no shape check: DEV holds seed keys that predate 0010's `audio/<uuid>.<ext>` shape.
create table if not exists public.audio_files (
  id               uuid primary key default gen_random_uuid(),
  r2_key           text not null unique check (char_length(r2_key) between 1 and 1024),
  mime             text check (mime in ('audio/mpeg', 'audio/mp4')),
  bytes            bigint check (bytes > 0 and bytes <= 314572800),
  duration_seconds int not null default 0 check (duration_seconds between 0 and 86400),
  original_name    text not null default '' check (char_length(original_name) <= 255),
  uploaded_by      uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now()
);
comment on table public.audio_files is
  'Verified audio objects in R2 (D54). Lessons and tracks point at one with audio_file_id; one file may be used by many. Staff read; only the server writes.';

-- The picker's order, newest first, and the cursor it pages by.
create index if not exists audio_files_created_idx on public.audio_files (created_at desc, id desc);

alter table public.audio_files enable row level security;
revoke all on public.audio_files from anon, authenticated;
grant select on public.audio_files to authenticated;
drop policy if exists audio_files_select on public.audio_files;
create policy audio_files_select on public.audio_files for select to authenticated
  using ((select private.is_staff()));

-- ---------- 2. Which file each item uses ---------------------------------------------------------------------
alter table public.lessons add column if not exists audio_file_id uuid references public.audio_files (id) on delete restrict;
alter table public.audio_tracks add column if not exists audio_file_id uuid references public.audio_files (id) on delete restrict;
create index if not exists lessons_audio_file_idx on public.lessons (audio_file_id) where audio_file_id is not null;
create index if not exists audio_tracks_audio_file_idx on public.audio_tracks (audio_file_id) where audio_file_id is not null;

-- ---------- 3. One object, many rows -------------------------------------------------------------------------
alter table public.lessons drop constraint if exists lessons_r2_key_key;
alter table public.audio_tracks drop constraint if exists audio_tracks_r2_key_key;
drop index if exists public.lessons_r2_key_unique;
drop index if exists public.audio_tracks_r2_key_unique;

-- ---------- Helpers (security definer: the trigger runs as the caller, who may not read tickets or r2_key) -----
-- The file's object, type and size, for the trigger to copy onto the row.
create or replace function private.audio_file_object(file uuid)
returns table (r2_key text, mime text, bytes bigint) language sql stable security definer set search_path = '' as $$
  select f.r2_key, f.mime, f.bytes from public.audio_files f where f.id = file
$$;
revoke all on function private.audio_file_object(uuid) from public, anon;
grant execute on function private.audio_file_object(uuid) to authenticated, service_role;

-- The file for an object key, created if it doesn't exist yet. The name and uploader come from the key's upload
-- ticket when there is one; otherwise the name is the key's last part and the uploader is unknown.
create or replace function private.audio_file_for_key(object_key text, file_mime text, file_bytes bigint, seconds int)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  found_id uuid;
begin
  select f.id into found_id from public.audio_files f where f.r2_key = object_key;
  if found_id is not null then
    return found_id;
  end if;
  insert into public.audio_files (r2_key, mime, bytes, duration_seconds, original_name, uploaded_by, created_at)
  select object_key,
         case when file_mime in ('audio/mpeg', 'audio/mp4') then file_mime end,
         case when file_bytes > 0 and file_bytes <= 314572800 then file_bytes end,
         greatest(0, least(86400, coalesce(seconds, 0))),
         left(coalesce(t.original_name, regexp_replace(object_key, '^.*/', '')), 255),
         t.created_by,
         coalesce(t.used_at, t.created_at, now())
    from (select 1) one
    left join public.upload_tickets t on t.r2_key = object_key
  on conflict (r2_key) do nothing
  returning id into found_id;
  if found_id is null then
    select f.id into found_id from public.audio_files f where f.r2_key = object_key;
  end if;
  return found_id;
end
$$;
revoke all on function private.audio_file_for_key(text, text, bigint, int) from public, anon;
grant execute on function private.audio_file_for_key(text, text, bigint, int) to authenticated, service_role;

-- ---------- 4. audio_file_id leads; r2_key follows ------------------------------------------------------------
-- Security invoker on purpose (like guard_content): current_user is the caller's role. RLS has already decided that
-- the caller may write this row (write_content), and trg_10_guard that an assistant isn't changing a live one.
create or replace function private.sync_audio_file()
returns trigger language plpgsql set search_path = '' as $$
declare
  api boolean := current_user in ('anon', 'authenticated');
  file_changed boolean;
  key_changed boolean;
  f record;
begin
  if tg_op = 'INSERT' then
    file_changed := new.audio_file_id is not null;
    key_changed := new.r2_key is not null;
  else
    file_changed := new.audio_file_id is distinct from old.audio_file_id;
    key_changed := new.r2_key is distinct from old.r2_key;
  end if;

  if file_changed then
    if api and not private.can('write_content') then
      raise exception 'This area is for the team only.' using errcode = '42501';
    end if;
    if new.audio_file_id is null then
      new.r2_key := null;
      new.mime := null;
      new.size_bytes := null;
      return new;
    end if;
    select * into f from private.audio_file_object(new.audio_file_id);
    if not found then
      raise exception 'Choose an audio file from the list.' using errcode = '23503';
    end if;
    new.r2_key := f.r2_key;
    new.mime := f.mime;
    new.size_bytes := f.bytes;
    return new;
  end if;

  if key_changed then
    -- The legacy path: an object key written directly. 0010's rule still holds for the API roles.
    if new.r2_key is null then
      new.audio_file_id := null;
      return new;
    end if;
    if api and not private.r2_key_attachable(new.r2_key, new.id) then
      raise exception 'This upload link has expired or was already used. Please upload the file again.'
        using errcode = '42501';
    end if;
    new.audio_file_id := private.audio_file_for_key(new.r2_key, new.mime, new.size_bytes, new.duration_seconds);
  end if;
  return new;
end
$$;
revoke all on function private.sync_audio_file() from public, anon, authenticated;

drop trigger if exists trg_20_r2_key on public.lessons;
drop trigger if exists trg_20_r2_key on public.audio_tracks;
drop trigger if exists trg_20_audio_file on public.lessons;
create trigger trg_20_audio_file before insert or update of audio_file_id, r2_key on public.lessons
  for each row execute function private.sync_audio_file();
drop trigger if exists trg_20_audio_file on public.audio_tracks;
create trigger trg_20_audio_file before insert or update of audio_file_id, r2_key on public.audio_tracks
  for each row execute function private.sync_audio_file();

-- ---------- 2b. Backfill ---------------------------------------------------------------------------------------
-- A function so the pgTAP file can run the same backfill on its own fixture rows. Only rows with a key and no file
-- are touched. The row triggers that would bump updated_at (the transcript version, R-05), write the activity log,
-- ask for a cache refresh or re-check the row are switched off for these two updates only: the playable object is
-- the same before and after, so nothing anyone sees changes. Runs as the database owner (ALTER TABLE ... TRIGGER).
create or replace function private.backfill_audio_files()
returns int language plpgsql volatile set search_path = '' as $$
declare
  n int := 0;
  m int := 0;
begin
  insert into public.audio_files (r2_key, mime, bytes, duration_seconds, original_name, uploaded_by, created_at)
  select distinct on (x.r2_key) x.r2_key,
         case when x.mime in ('audio/mpeg', 'audio/mp4') then x.mime end,
         case when x.size_bytes > 0 and x.size_bytes <= 314572800 then x.size_bytes end,
         greatest(0, least(86400, x.duration_seconds)),
         left(coalesce(t.original_name, regexp_replace(x.r2_key, '^.*/', '')), 255),
         t.created_by,
         coalesce(t.used_at, x.created_at)
    from (select l.r2_key, l.mime, l.size_bytes, l.duration_seconds, l.created_at from public.lessons l
           where l.r2_key is not null and l.audio_file_id is null
          union all
          select a.r2_key, a.mime, a.size_bytes, a.duration_seconds, a.created_at from public.audio_tracks a
           where a.r2_key is not null and a.audio_file_id is null) x
    left join public.upload_tickets t on t.r2_key = x.r2_key
   order by x.r2_key, x.created_at
  on conflict (r2_key) do nothing;

  alter table public.lessons disable trigger trg_10_guard, disable trigger trg_20_audio_file,
    disable trigger trg_90_updated_at, disable trigger trg_audit, disable trigger trg_95_revalidate;
  update public.lessons l set audio_file_id = f.id
    from public.audio_files f where f.r2_key = l.r2_key and l.audio_file_id is null;
  get diagnostics n = row_count;
  alter table public.lessons enable trigger trg_10_guard, enable trigger trg_20_audio_file,
    enable trigger trg_90_updated_at, enable trigger trg_audit, enable trigger trg_95_revalidate;

  alter table public.audio_tracks disable trigger trg_10_guard, disable trigger trg_20_audio_file,
    disable trigger trg_90_updated_at, disable trigger trg_audit, disable trigger trg_95_revalidate;
  update public.audio_tracks a set audio_file_id = f.id
    from public.audio_files f where f.r2_key = a.r2_key and a.audio_file_id is null;
  get diagnostics m = row_count;
  alter table public.audio_tracks enable trigger trg_10_guard, enable trigger trg_20_audio_file,
    enable trigger trg_90_updated_at, enable trigger trg_audit, enable trigger trg_95_revalidate;
  return n + m;
end
$$;
revoke all on function private.backfill_audio_files() from public, anon, authenticated;

select private.backfill_audio_files();

-- ---------- 5. guard_content: audio_file_id is the owner's on live rows -----------------------------------------
-- 0004's function, unchanged except for audio_file_id in the two live_owner lists.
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
      live_owner := array['tier_id', 'module_id', 'audio_file_id', 'r2_key', 'mime', 'size_bytes', 'duration_seconds'];
      transcript := array['transcript_md', 'transcript_draft_md', 'transcript_status', 'transcript_approved_at', 'transcript_approved_by'];
    when 'audio_tracks' then
      if not private.can('edit_images') then always_owner := always_owner || array['cover_key']; end if;
      live_owner := array['category_id', 'audio_file_id', 'r2_key', 'mime', 'size_bytes', 'duration_seconds'];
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

-- ---------- 6. Playback reads the file ---------------------------------------------------------------------------
create or replace function private.can_play_audio(track uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_staff() or exists (
    select 1 from public.audio_tracks t
    join public.audio_categories c on c.id = t.category_id
    where t.id = track
      and t.status = 'published'
      and c.status = 'published'
      and t.audio_file_id is not null
  )
$$;
revoke all on function private.can_play_audio(uuid) from public;
grant execute on function private.can_play_audio(uuid) to anon, authenticated, service_role;

-- Same contract as 0012: always one row; (false, null) refused, (true, null) playable with no file, (true, key).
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
              when kind = 'lesson' then (select f.r2_key from public.lessons l
                                           join public.audio_files f on f.id = l.audio_file_id where l.id = item)
              else (select f.r2_key from public.audio_tracks t
                      join public.audio_files f on f.id = t.audio_file_id where t.id = item)
         end
    from permission p
$$;
revoke all on function public.playback_key(text, uuid) from public;
grant execute on function public.playback_key(text, uuid) to anon, authenticated, service_role;

-- ---------- 7. The picker ----------------------------------------------------------------------------------------
-- Newest first by (created_at, id). `search` matches the file's name or the title of an item using it, case
-- insensitive, as plain text (% and _ are not wildcards). The cursor is a row comparison, so a page without a search
-- reads audio_files_created_idx from the cursor on. `used_in` lists the lessons and tracks using each file.
create or replace function public.admin_audio_files(search text default null, before_at timestamptz default null,
  before_id uuid default null, max_rows int default 20)
returns table (id uuid, original_name text, mime text, bytes bigint, duration_seconds int, uploaded_by uuid,
  uploader_name text, created_at timestamptz, used_in jsonb)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  lim int := least(greatest(coalesce(admin_audio_files.max_rows, 20), 1), 100);
  pattern text := case when nullif(btrim(coalesce(admin_audio_files.search, '')), '') is null then null
                       else '%' || replace(replace(replace(btrim(admin_audio_files.search), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;
begin
  if not private.is_staff() then
    raise exception 'This area is for the team only.' using errcode = '42501';
  end if;
  return query
    with page as (
      select f.* from public.audio_files f
      where (admin_audio_files.before_at is null
             or (f.created_at, f.id) < (admin_audio_files.before_at, coalesce(admin_audio_files.before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
        and (pattern is null
             or f.original_name ilike pattern
             or exists (select 1 from public.lessons l where l.audio_file_id = f.id and l.title ilike pattern)
             or exists (select 1 from public.audio_tracks a where a.audio_file_id = f.id and a.title ilike pattern))
      order by f.created_at desc, f.id desc
      limit lim
    )
    select p.id, p.original_name, p.mime, p.bytes, p.duration_seconds, p.uploaded_by,
      coalesce(nullif(pr.preferred_name, ''), nullif(pr.full_name, '')),
      p.created_at,
      coalesce((select jsonb_agg(u order by u->>'title') from (
          select jsonb_build_object('kind', 'lesson', 'id', l.id, 'title', l.title, 'status', l.status,
                   'tier_id', l.tier_id, 'module_id', l.module_id) u
            from public.lessons l where l.audio_file_id = p.id
          union all
          select jsonb_build_object('kind', 'audio', 'id', a.id, 'title', a.title, 'status', a.status,
                   'category_id', a.category_id)
            from public.audio_tracks a where a.audio_file_id = p.id) x), '[]'::jsonb)
    from page p
    left join public.profiles pr on pr.id = p.uploaded_by
    order by p.created_at desc, p.id desc;
end
$$;
comment on function public.admin_audio_files(text, timestamptz, uuid, int) is
  'The audio picker (D54): files newest first by (created_at, id), with the items using each. Pass the last row''s created_at and id for the next page. Staff only.';
revoke all on function public.admin_audio_files(text, timestamptz, uuid, int) from public, anon;
grant execute on function public.admin_audio_files(text, timestamptz, uuid, int) to authenticated;

-- ---------- 8. A verified upload becomes a file --------------------------------------------------------------------
-- Called by the server after it has claimed the ticket, checked the object and moved it to its final key
-- (lib/backend/uploads.ts verifyUpload). Only the caller's own claimed ticket; anything else is the same refusal as a
-- used or expired ticket. Repeating it returns the same row.
create or replace function public.record_audio_file(ticket uuid, file_mime text, file_bytes bigint, seconds int)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  t public.upload_tickets;
  file_id uuid;
begin
  if not private.is_staff() then
    raise exception 'This area is for the team only.' using errcode = '42501';
  end if;
  select * into t from public.upload_tickets u
   where u.id = ticket and u.created_by = (select auth.uid()) and u.used_at is not null;
  if t.id is null then
    raise exception 'This upload link has expired or was already used. Please upload the file again.'
      using errcode = 'RT410';
  end if;
  if file_mime is null or file_mime not in ('audio/mpeg', 'audio/mp4') or file_bytes is null or file_bytes < 1 or file_bytes > 314572800 then
    raise exception 'Some of these details are not valid.' using errcode = '22023';
  end if;
  insert into public.audio_files (r2_key, mime, bytes, duration_seconds, original_name, uploaded_by)
  values (t.r2_key, file_mime, file_bytes, greatest(0, least(86400, coalesce(seconds, 0))), left(t.original_name, 255), t.created_by)
  on conflict (r2_key) do nothing
  returning id into file_id;
  if file_id is null then
    select f.id into file_id from public.audio_files f where f.r2_key = t.r2_key;
  end if;
  return file_id;
end
$$;
revoke all on function public.record_audio_file(uuid, text, bigint, int) from public, anon;
grant execute on function public.record_audio_file(uuid, text, bigint, int) to authenticated;

insert into private.schema_migrations (version) values ('0016') on conflict (version) do nothing;
