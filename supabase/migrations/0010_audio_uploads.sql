-- ============================================================================================================
-- 0010_audio_uploads.sql
-- Purpose : single-use upload tickets for audio files (PLAN.md Sprint 5.8, D30/D31, F-10).
--           A ticket records who may upload, the object key, the declared name/type/size and an expiry. The
--           browser receives a presigned PUT for `upload_key` only. The server claims the ticket atomically,
--           checks the stored object (HEAD + magic bytes), copies it to its final `audio/` key and deletes the
--           staging object. A key that was never issued, was issued to someone else, expired or was already
--           used is refused.
-- Requires: 0000-0005 (private.is_staff, profiles, lessons, audio_tracks). Independent of 0006-0009.
-- Content : lessons.r2_key and audio_tracks.r2_key become unique, and an API role may set one only to the key of a
--           ticket it claimed itself that no other row uses (trg_20_r2_key, SECURITY-REVIEW.md §8 S-01).
-- Re-run  : safe (create table if not exists, create or replace function, drop policy if exists, idempotent
--           grants/indexes).
-- Rollback: supabase/rollback/0010_audio_uploads.down.sql
-- D45     : 0000-0009 are not edited; this file changes them forward.
-- Windows : TICKET_HOURS = 6 (below, in the default and the check constraint). The presigned PUT itself lives
--           15 minutes (PRESIGN_SECONDS in lib/r2.ts). A large file on a slow connection may take longer than the
--           URL's window to finish uploading; the ticket is still valid when the server confirms it.
-- Staging : objects are PUT under `uploads/` and moved to `audio/` once verified. A lifecycle rule on the
--           audio bucket (delete `uploads/` after one day) removes abandoned uploads; the app also best-effort
--           deletes the staging object when verification or the database write fails.
-- ============================================================================================================

-- ---------- The ticket ----------------------------------------------------------------------------------------
-- created_by defaults to the signed-in user, which RLS then checks; the server never sends another person's id.
create table if not exists public.upload_tickets (
  id            uuid primary key default gen_random_uuid(),
  created_by    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  upload_key    text not null unique check (upload_key ~ '^uploads/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp3|m4a)$'),
  r2_key        text not null unique check (r2_key ~ '^audio/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp3|m4a)$'),
  original_name text not null check (char_length(original_name) between 1 and 255),
  declared_mime text not null check (declared_mime in ('audio/mpeg', 'audio/mp4', 'audio/x-m4a')),
  declared_size bigint not null check (declared_size > 0 and declared_size <= 314572800),
  -- TICKET_HOURS = 6: outlives the 15-minute URL so a slow 300 MB upload can still be confirmed.
  expires_at    timestamptz not null default now() + interval '6 hours',
  used_at       timestamptz,
  created_at    timestamptz not null default now(),
  -- A ticket can't be made longer-lived than six hours, whatever an insert asks for.
  constraint upload_tickets_expiry_window check (expires_at <= created_at + interval '6 hours')
);

comment on table public.upload_tickets is
  'Single-use audio upload permits (PLAN.md 5.8). Staff only; the server claims one atomically, verifies the object, then moves it from uploads/ to audio/.';
comment on column public.upload_tickets.expires_at is
  'TICKET_HOURS = 6 after created_at. Longer than the 15-minute presigned URL so a slow upload can still be confirmed.';
comment on constraint upload_tickets_expiry_window on public.upload_tickets is
  'TICKET_HOURS = 6: no ticket may be made longer-lived than that.';

-- Pending tickets are looked up by their owner; expiry is the cleanup key.
create index if not exists upload_tickets_pending_idx on public.upload_tickets (created_by, expires_at) where used_at is null;
create index if not exists upload_tickets_expiry_idx on public.upload_tickets (expires_at);

alter table public.upload_tickets enable row level security;

-- ---------- Grants and policies -------------------------------------------------------------------------------
-- A staff member may create a ticket for themselves and read their own. There is no UPDATE or DELETE grant:
-- claiming happens in the security-definer function below, which is the only way `used_at` changes.
revoke all on public.upload_tickets from anon, authenticated;
grant select, insert on public.upload_tickets to authenticated;

drop policy if exists upload_tickets_select on public.upload_tickets;
create policy upload_tickets_select on public.upload_tickets for select to authenticated
  using (created_by = (select auth.uid()) and (select private.is_staff()));

drop policy if exists upload_tickets_insert on public.upload_tickets;
create policy upload_tickets_insert on public.upload_tickets for insert to authenticated
  with check (created_by = (select auth.uid()) and (select private.is_staff()));

-- ---------- Claim one ticket, atomically ----------------------------------------------------------------------
-- Runs as its owner so it can set used_at without an UPDATE grant. The WHERE clause is the whole check: the
-- caller's own row, still unused and still in date. Anything else is the same plain refusal, so a caller
-- learns nothing about a key issued to someone else.
create or replace function public.claim_upload_ticket(ticket uuid)
returns table (r2_key text, original_name text, declared_mime text, declared_size bigint)
language plpgsql security definer set search_path = '' as $$
declare
  claimed public.upload_tickets;
begin
  if not private.is_staff() then
    raise exception 'This area is for the team only.' using errcode = '42501';
  end if;

  update public.upload_tickets t
     set used_at = now()
   where t.id = ticket
     and t.created_by = (select auth.uid())
     and t.used_at is null
     and t.expires_at > now()
  returning * into claimed;

  if claimed.id is null then
    raise exception 'This upload link has expired or was already used. Please upload the file again.'
      using errcode = 'RT410';
  end if;

  return query select claimed.r2_key, claimed.original_name, claimed.declared_mime, claimed.declared_size;
end
$$;
revoke all on function public.claim_upload_ticket(uuid) from public, anon;
grant execute on function public.claim_upload_ticket(uuid) to authenticated;

-- ---------- An object key on a content row comes only from the caller's own claimed ticket ------------------
-- SECURITY-REVIEW.md §8 S-01. `authenticated` has INSERT/UPDATE on lessons and audio_tracks (0004), and guard_content
-- protects r2_key only on live rows. Without this, staff could point a draft row at another item's object through the
-- Data API, and the app's clean-up (removeAudio, a replaced lesson file) would then delete that object. So: one object
-- belongs to one row, and only the person who claimed its ticket may attach it. The service role and the database owner
-- (fixtures, jobs) are not checked, as in guard_content.
create unique index if not exists lessons_r2_key_unique on public.lessons (r2_key) where r2_key is not null;
create unique index if not exists audio_tracks_r2_key_unique on public.audio_tracks (r2_key) where r2_key is not null;

-- Security definer: the caller may not read r2_key on either table (D35), and must not see other people's tickets.
create or replace function private.r2_key_attachable(object_key text, row_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from public.upload_tickets t
      where t.r2_key = object_key and t.created_by = (select auth.uid()) and t.used_at is not null)
    and not exists (select 1 from public.lessons l where l.r2_key = object_key and l.id <> row_id)
    and not exists (select 1 from public.audio_tracks a where a.r2_key = object_key and a.id <> row_id)
$$;
revoke all on function private.r2_key_attachable(text, uuid) from public, anon;
grant execute on function private.r2_key_attachable(text, uuid) to authenticated;

-- Security invoker on purpose (like guard_content): current_user is the caller's role.
create or replace function private.guard_r2_key()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if new.r2_key is null then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if new.r2_key is not distinct from old.r2_key then
      return new;
    end if;
  end if;
  if not private.r2_key_attachable(new.r2_key, new.id) then
    raise exception 'This upload link has expired or was already used. Please upload the file again.'
      using errcode = '42501';
  end if;
  return new;
end
$$;
revoke all on function private.guard_r2_key() from public, anon, authenticated;

drop trigger if exists trg_20_r2_key on public.lessons;
create trigger trg_20_r2_key before insert or update of r2_key on public.lessons
  for each row execute function private.guard_r2_key();
drop trigger if exists trg_20_r2_key on public.audio_tracks;
create trigger trg_20_r2_key before insert or update of r2_key on public.audio_tracks
  for each row execute function private.guard_r2_key();

insert into private.schema_migrations (version) values ('0010') on conflict (version) do nothing;
