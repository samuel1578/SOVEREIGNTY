-- ============================================================================================================
-- rollback/0011_manual_transcripts.down.sql - undoes 0011_manual_transcripts.sql.
-- Re-run  : safe (if exists).
-- Warning: with mocks off, discarding a transcript draft fails (an error state) until 0011 is applied again.
--          No transcript text is changed here.
-- ============================================================================================================

drop function if exists public.discard_transcript(text, uuid, timestamptz);

delete from private.schema_migrations where version = '0011';
