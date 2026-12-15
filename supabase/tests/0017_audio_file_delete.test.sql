-- ============================================================================================================
-- supabase/tests/0017_audio_file_delete.test.sql
-- Migration 0017: the owner deletes an unused audio file (D54).
-- Proves:
--   delete_audio_file exists, is security definer with an empty search_path, anon can't call it; a member and an
--   assistant are refused (42501), even for an unused file; a file used by a lesson or by a track is refused
--   (23503) with a plain sentence and stays; the owner deletes an unused file and gets its key back; deleting it
--   again is P0002; the migration is recorded.
-- Run   : in the SQL Editor of the DEV project, after migrations 0000-0017 (the seed is optional).
--         Self-contained; everything it creates is rolled back. "All pass" = the run ends with no error. A failure
--         raises "N test(s) failed" (finish(true)); see supabase/tests/README.md.
-- ============================================================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- ---------- Fixture (as the database owner; everything is rolled back) -----------------------------------------
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-a000-000000000001', 'rts-test-owner-0017@example.test',     'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000002', 'rts-test-assistant-0017@example.test', 'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000003', 'rts-test-member-0017@example.test',    'authenticated', 'authenticated', '{}');
update public.profiles set role = 'owner'     where id = '00000000-0000-4000-a000-000000000001';
update public.profiles set role = 'assistant' where id = '00000000-0000-4000-a000-000000000002';

insert into public.audio_files (id, r2_key, mime, bytes, duration_seconds, original_name) values
  ('00000000-0000-4000-c000-000000000001', 'test/lesson-0017.mp3', 'audio/mpeg', 1000, 60, 'Lesson file.mp3'),
  ('00000000-0000-4000-c000-000000000002', 'test/track-0017.mp3',  'audio/mpeg', 1000, 60, 'Track file.mp3'),
  ('00000000-0000-4000-c000-000000000009', 'test/unused-0017.mp3', 'audio/mpeg', 999,  10, 'Unused.mp3');
insert into public.audio_categories (id, slug, title, status) values
  ('00000000-0000-4000-b000-000000000001', 'rts-test-cat-0017', 'Category', 'published');
insert into public.tiers (id, slug, name, theme_key, status) values
  ('00000000-0000-4000-b000-000000000021', 'rts-test-tier-0017', 'Tier', 'brown', 'draft');
insert into public.course_modules (id, tier_id, title, status) values
  ('00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021', 'Module', 'draft');
insert into public.lessons (id, module_id, tier_id, slug, title, status, audio_file_id) values
  ('00000000-0000-4000-b000-000000000041', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021',
   'draft-0017', 'Draft lesson', 'draft', '00000000-0000-4000-c000-000000000001');
insert into public.audio_tracks (id, category_id, slug, title, status, audio_file_id) values
  ('00000000-0000-4000-b000-000000000011', '00000000-0000-4000-b000-000000000001', 'rts-test-draft-0017', 'Draft audio', 'draft',
   '00000000-0000-4000-c000-000000000002');

-- ---------- Structure and grants -------------------------------------------------------------------------------
select has_function('public', 'delete_audio_file', array['uuid'], 'public.delete_audio_file(uuid) exists');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = 'public.delete_audio_file(uuid)'::regprocedure),
  'it is security definer with an empty search_path');
select ok(not has_function_privilege('anon', 'public.delete_audio_file(uuid)', 'execute'), 'anon cannot call it');
select ok(has_function_privilege('authenticated', 'public.delete_audio_file(uuid)', 'execute'),
  'signed-in callers can call it; the function checks the role');

-- ---------- A member and an assistant ---------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000003', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($sql$ select public.delete_audio_file('00000000-0000-4000-c000-000000000009') $sql$,
  '42501', 'Only the owner can delete audio files.', 'a member is refused');
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($sql$ select public.delete_audio_file('00000000-0000-4000-c000-000000000009') $sql$,
  '42501', 'Only the owner can delete audio files.', 'an assistant is refused, even for an unused file');

-- ---------- The owner -------------------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($sql$ select public.delete_audio_file('00000000-0000-4000-c000-000000000001') $sql$,
  '23503', 'This file is still used by a lesson or a free audio. Remove it from them first.', 'a file a lesson uses is refused');
select throws_ok($sql$ select public.delete_audio_file('00000000-0000-4000-c000-000000000002') $sql$,
  '23503', 'This file is still used by a lesson or a free audio. Remove it from them first.', 'a file a track uses is refused');
select is(public.delete_audio_file('00000000-0000-4000-c000-000000000009'), 'test/unused-0017.mp3',
  'the owner deletes an unused file and gets its key back, for the object');
select throws_ok($sql$ select public.delete_audio_file('00000000-0000-4000-c000-000000000009') $sql$,
  'P0002', 'This audio file no longer exists.', 'a file already deleted is reported as gone');

-- ---------- What the rows hold now (as the database owner) -------------------------------------------------------
reset role;
select is((select count(*)::int from public.audio_files where id = '00000000-0000-4000-c000-000000000009'), 0, 'the unused row is gone');
select is((select count(*)::int from public.audio_files where id in ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-c000-000000000002')), 2,
  'the files in use are still there');

select ok(exists (select 1 from private.schema_migrations where version = '0017'), 'migration 0017 is recorded');

select * from finish(true);
rollback;
