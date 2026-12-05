-- ============================================================================================================
-- rollback/0007_staff_sessions.down.sql — undoes 0007_staff_sessions.sql.
-- Re-run: safe. The recorded staff devices are lost, so every staff member's next sign-in counts as a new device.
-- Warning: with mocks off, the app refuses admin work without public.session_started_at() (an unknown session start
-- fails closed), so after this rollback staff can't use the admin until 0007 is applied again or the app is rolled back.
-- ============================================================================================================

drop function if exists public.note_staff_device(text);
drop table if exists private.staff_devices;
drop function if exists public.session_started_at();

delete from private.schema_migrations where version = '0007';
