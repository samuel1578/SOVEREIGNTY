-- ============================================================================================================
-- rollback/0017_audio_file_delete.down.sql - undoes 0017_audio_file_delete.sql.
-- Re-run  : safe (if exists).
-- Warning : deploy the app version before 0017 first; the newer app's "Delete" in the audio picker calls this function.
--           Files already deleted are not restored (their R2 objects are gone too).
-- ============================================================================================================

drop function if exists public.delete_audio_file(uuid);

delete from private.schema_migrations where version = '0017';
