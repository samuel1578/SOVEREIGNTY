-- ============================================================================================================
-- rollback/0010_audio_uploads.down.sql — undoes 0010_audio_uploads.sql.
-- Re-run : safe (if exists).
-- Warning: with mocks off, requestUpload and the audio/lesson saves call claim_upload_ticket, so they fail
--          (an error state with a retry) until 0010 is applied again. Objects already in R2 are not removed.
-- ============================================================================================================

drop trigger if exists trg_20_r2_key on public.lessons;
drop trigger if exists trg_20_r2_key on public.audio_tracks;
drop function if exists private.guard_r2_key();
drop function if exists private.r2_key_attachable(text, uuid);
drop index if exists public.lessons_r2_key_unique;
drop index if exists public.audio_tracks_r2_key_unique;
drop function if exists public.claim_upload_ticket(uuid);
drop table if exists public.upload_tickets;

delete from private.schema_migrations where version = '0010';
