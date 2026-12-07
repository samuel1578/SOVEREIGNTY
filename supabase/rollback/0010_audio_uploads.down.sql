-- ============================================================================================================
-- rollback/0010_audio_uploads.down.sql — undoes 0010_audio_uploads.sql.
-- Re-run : safe (if exists).
-- Warning: with mocks off, requestUpload and the audio/lesson saves call claim_upload_ticket, so they fail
--          (an error state with a retry) until 0010 is applied again. Objects already in R2 are not removed.
-- ============================================================================================================

drop function if exists public.claim_upload_ticket(uuid);
drop table if exists public.upload_tickets;

delete from private.schema_migrations where version = '0010';
