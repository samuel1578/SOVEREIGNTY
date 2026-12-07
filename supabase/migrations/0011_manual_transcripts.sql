-- ============================================================================================================
-- 0011_manual_transcripts.sql
-- Purpose : discard a pending transcript draft (PLAN.md Sprint 5.9a, D24/D27, R-05).
--           Manual transcripts already live in `lessons`/`audio_tracks` as approved text plus a draft, and approval
--           is already `public.approve_transcript(kind, item, version)` (0008). This migration adds the one missing
--           action: the owner may throw the draft away without changing the approved text. A stale screen cannot
--           discard someone else's newer draft (the item's `updated_at` is the version).
-- Requires: 0000-0005, 0008 (private.is_owner, transcript columns).
-- Re-run  : safe (create or replace; idempotent grants).
-- Rollback: supabase/rollback/0011_manual_transcripts.down.sql
-- D45     : 0000-0010 are not edited; this file changes them forward.
-- D47     : approved text keeps its approval stamp. When a lesson's file is replaced the app keeps the approved text
--           public (D24) and clears only the stamp, so "approved text, no stamp" means "not approved for this
--           audio". Discarding a draft then returns to 'none', never 'approved' (PLAN.md 5.9a). Approved text written
--           before stamps existed (the DEV seed) is stamped once below so it is not mistaken for that state.
-- ============================================================================================================

-- ---------- Legacy approved text gets its stamp (once; safe to re-run) ------------------------------------------
-- Runs as the database owner, so guard_content does not apply. Rows with a stamp are untouched.
update public.lessons set transcript_approved_at = updated_at
 where transcript_md is not null and transcript_approved_at is null and r2_key is null;
update public.audio_tracks set transcript_approved_at = updated_at
 where transcript_md is not null and transcript_approved_at is null;

-- ---------- Discard the stored draft by version ---------------------------------------------------------------
-- Security definer because the draft column is not granted to the API roles; the checks guard_content would make
-- are made here. Owner-only: an assistant may draft and approve an unpublished transcript (D27), but only the
-- owner may discard one (PLAN.md 5.9a). The approved text, approval stamp and public page are untouched.
create or replace function public.discard_transcript(kind text, item uuid, version timestamptz)
returns timestamptz language plpgsql volatile security definer set search_path = '' as $$
declare
  approved text;
  approved_at timestamptz;
  draft text;
  stored timestamptz;
  next_status public.transcript_status;
begin
  if not private.is_owner() then
    raise exception 'Only the owner can discard a transcript draft.' using errcode = '42501';
  end if;
  if kind = 'lessons' then
    select l.transcript_md, l.transcript_approved_at, l.transcript_draft_md, l.updated_at into approved, approved_at, draft, stored
      from public.lessons l where l.id = item for update;
  elsif kind = 'audio' then
    select t.transcript_md, t.transcript_approved_at, t.transcript_draft_md, t.updated_at into approved, approved_at, draft, stored
      from public.audio_tracks t where t.id = item for update;
  else
    raise exception 'Nothing here yet.' using errcode = '22023';
  end if;
  if not found then
    raise exception 'Nothing here yet.' using errcode = 'P0002';
  end if;
  if version is null or stored is distinct from version then
    raise exception 'This transcript changed since you opened it.' using errcode = 'RT409';
  end if;
  if draft is null or btrim(draft) = '' then
    raise exception 'There is no draft to discard.' using errcode = '22023';
  end if;
  -- Approved text that belongs to the current audio keeps the item republishable. A replaced file keeps its old text
  -- public (D24) but without a stamp (D47), so discarding cannot make old text look approved for new audio.
  next_status := case when approved is not null and btrim(approved) <> '' and approved_at is not null
                      then 'approved' else 'none' end;
  if kind = 'lessons' then
    update public.lessons l set transcript_draft_md = null, transcript_status = next_status
      where l.id = item returning l.updated_at into stored;
  else
    update public.audio_tracks t set transcript_draft_md = null, transcript_status = next_status
      where t.id = item returning t.updated_at into stored;
  end if;
  return stored;
end
$$;
revoke all on function public.discard_transcript(text, uuid, timestamptz) from public, anon;
grant execute on function public.discard_transcript(text, uuid, timestamptz) to authenticated;

insert into private.schema_migrations (version) values ('0011') on conflict (version) do nothing;
