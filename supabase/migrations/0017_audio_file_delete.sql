-- ============================================================================================================
-- 0017_audio_file_delete.sql
-- Purpose : the owner deletes an audio file that nothing uses (D54). There is no automatic sweep.
--           public.delete_audio_file(file): owner only (42501). The file's row is locked first. If a lesson or a
--           track uses the file, by audio_file_id or by its key, the call is refused with 23503 and a plain sentence.
--           A file that is already gone is P0002. Otherwise the row is deleted and its R2 key returned; the app
--           deletes the object after this commits (lib/backend/content.ts deleteAudioFile).
--           The lock means a concurrent attach either waits and then fails its foreign key (on delete restrict),
--           or commits first and is seen by the check here.
-- Requires: 0000-0005 (private.is_owner), 0016 (audio_files, audio_file_id).
-- Re-run  : safe (create or replace).
-- Rollback: supabase/rollback/0017_audio_file_delete.down.sql
-- Release : apply in DEV -> run supabase/tests/0017_audio_file_delete.test.sql -> deploy the app -> check by hand.
--           The contract step (drop r2_key and its trigger) is 0018, a separate later step (docs/DECISIONS.md D54).
-- D45     : 0000-0016 are not edited.
-- ============================================================================================================

create or replace function public.delete_audio_file(file uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  k text;
begin
  if not private.is_owner() then
    raise exception 'Only the owner can delete audio files.' using errcode = '42501';
  end if;
  select f.r2_key into k from public.audio_files f where f.id = file for update;
  if k is null then
    raise exception 'This audio file no longer exists.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.lessons l where l.audio_file_id = file or l.r2_key = k)
     or exists (select 1 from public.audio_tracks a where a.audio_file_id = file or a.r2_key = k) then
    raise exception 'This file is still used by a lesson or a free audio. Remove it from them first.' using errcode = '23503';
  end if;
  delete from public.audio_files f where f.id = file;
  return k;
end
$$;
comment on function public.delete_audio_file(uuid) is
  'D54: the owner deletes an audio file no lesson or track uses; returns its R2 key for the app to delete the object.';
revoke all on function public.delete_audio_file(uuid) from public, anon;
grant execute on function public.delete_audio_file(uuid) to authenticated;

insert into private.schema_migrations (version) values ('0017') on conflict (version) do nothing;
