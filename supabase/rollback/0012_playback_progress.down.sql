-- ============================================================================================================
-- rollback/0012_playback_progress.down.sql - undoes 0012_playback_progress.sql.
-- Re-run  : safe (if exists).
-- Warning: with mocks off, playback URLs and free-audio progress fail until 0012 is applied again.
--          Removing audio_progress discards members' saved free-audio positions.
-- ============================================================================================================

drop table if exists public.audio_progress;

drop function if exists public.playback_key(text, uuid);
drop function if exists public.playback_allowed(text, uuid);
drop function if exists private.can_play_audio(uuid);

delete from private.schema_migrations where version = '0012';
