-- ============================================================================================================
-- supabase/tests/0007_staff_sessions.test.sql
-- Migration 0007: the staff session's start and the staff device record (PLAN.md Sprint 5.4, D40).
-- Proves:
--   session_started_at() answers only for the caller's own current session (another user's session id, a missing or
--   malformed one all answer null) and isn't callable by anon; staff_devices is closed to the Data API roles;
--   note_staff_device stores nothing for anon or members, answers 'new' then 'known' for staff, keeps one row per
--   device, refuses a malformed fingerprint, and stops recording once the person is demoted.
-- Run   : in the SQL Editor of the DEV project, after migrations 0000–0005 and 0007 (the seed is optional).
--         Self-contained; everything it creates is rolled back. "All pass" = the run ends with no error. A failure
--         raises "N test(s) failed" (finish(true)); see supabase/tests/README.md.
-- ============================================================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- ---------- Fixture (as the database owner; everything is rolled back) -----------------------------------------
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-a000-000000000001', 'rts-test-owner@example.test',     'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000002', 'rts-test-assistant@example.test', 'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000003', 'rts-test-member@example.test',    'authenticated', 'authenticated', '{}');
update public.profiles set role = 'owner'     where id = '00000000-0000-4000-a000-000000000001';
update public.profiles set role = 'assistant' where id = '00000000-0000-4000-a000-000000000002';
insert into auth.sessions (id, user_id, created_at, updated_at) values
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-a000-000000000001', '2026-12-05 08:00:00+00', now()),
  ('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-a000-000000000002', '2026-12-05 09:30:00+00', now());

-- ---------- Grants ----------------------------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.session_started_at()', 'execute'), 'anon cannot call session_started_at');
select ok(has_function_privilege('authenticated', 'public.session_started_at()', 'execute'), 'a signed-in user can call session_started_at');
select ok(not has_function_privilege('anon', 'public.note_staff_device(text)', 'execute'), 'anon cannot call note_staff_device');
select ok(not has_table_privilege('authenticated', 'private.staff_devices', 'select')
  and not has_table_privilege('authenticated', 'private.staff_devices', 'insert')
  and not has_table_privilege('anon', 'private.staff_devices', 'select'), 'staff_devices is closed to the Data API roles');

-- ---------- Session start ---------------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated',
  'session_id', '00000000-0000-4000-c000-000000000001')::text, true);
set local role authenticated;
select is(public.session_started_at(), '2026-12-05 08:00:00+00'::timestamptz, 'the owner gets the start of their own session');

reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated',
  'session_id', '00000000-0000-4000-c000-000000000002')::text, true);
set local role authenticated;
select is(public.session_started_at(), null, 'another user''s session id answers null');

reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select is(public.session_started_at(), null, 'no session id answers null');

reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated',
  'session_id', 'not-a-uuid')::text, true);
set local role authenticated;
select lives_ok($sql$ select public.session_started_at() $sql$, 'a malformed session id does not raise');
select is(public.session_started_at(), null, 'a malformed session id answers null');

-- ---------- Devices: a member ----------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000003', 'role', 'authenticated')::text, true);
set local role authenticated;
select is(public.note_staff_device(repeat('a', 64)), 'not-staff', 'a member is answered not-staff');

-- ---------- Devices: the assistant ------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
select is(public.note_staff_device(repeat('b', 64)), 'new', 'a first-seen device is new');
select is(public.note_staff_device(repeat('b', 64)), 'known', 'the same device again is known');
select is(public.note_staff_device(repeat('c', 64)), 'new', 'a second device is new');
select throws_ok($sql$ select public.note_staff_device('Not-A-Hash') $sql$, '22023', null, 'a malformed fingerprint is refused');

-- ---------- What was stored (as the database owner) -------------------------------------------------------------
reset role;
select is((select count(*)::int from private.staff_devices where user_id = '00000000-0000-4000-a000-000000000003'), 0, 'nothing is stored for a member');
select is((select count(*)::int from private.staff_devices where user_id = '00000000-0000-4000-a000-000000000002'), 2, 'one row per device for the assistant');

-- ---------- Demoted -------------------------------------------------------------------------------------------
update public.profiles set role = 'member' where id = '00000000-0000-4000-a000-000000000002';
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
select is(public.note_staff_device(repeat('d', 64)), 'not-staff', 'a demoted assistant is answered not-staff');

reset role;
select ok(exists (select 1 from private.schema_migrations where version = '0007'), 'migration 0007 is recorded');

select * from finish(true);
rollback;
