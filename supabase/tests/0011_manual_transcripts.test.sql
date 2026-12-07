-- ============================================================================================================
-- supabase/tests/0011_manual_transcripts.test.sql
-- Migration 0011: discard a pending manual transcript draft (PLAN.md Sprint 5.9a, D24/D27, R-05).
-- Proves:
--   the function is security definer with an empty search_path; anon cannot call it; members and assistants are
--   refused (owner only); a stale or missing version is refused with RT409; an item with no draft is refused; the
--   owner discards a lesson or audio draft without changing the approved text or its approval stamp, and the status
--   returns to approved only when approved text with its approval stamp exists; with no approved text, or text whose
--   stamp was cleared by a replaced file (D47), it returns to none; the version moves;
--   the migration is recorded.
-- Run   : in the SQL Editor of the DEV project, after migrations 0000-0005, 0008 and 0011 (the seed is optional).
--         Self-contained; everything it creates is rolled back. "All pass" = the run ends with no error. A failure
--         raises "N test(s) failed" (finish(true)); see supabase/tests/README.md.
-- ============================================================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

-- ---------- Fixture (as the database owner; everything is rolled back) -----------------------------------------
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-a000-000000000001', 'rts-test-owner-0011@example.test',     'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000002', 'rts-test-assistant-0011@example.test', 'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000003', 'rts-test-member-0011@example.test',    'authenticated', 'authenticated', '{}');
update public.profiles set role = 'owner'     where id = '00000000-0000-4000-a000-000000000001';
update public.profiles set role = 'assistant' where id = '00000000-0000-4000-a000-000000000002';

insert into public.audio_categories (id, slug, title, status) values
  ('00000000-0000-4000-b000-000000000001', 'rts-test-cat-0011', 'Category', 'published');
insert into public.tiers (id, slug, name, theme_key, status) values
  ('00000000-0000-4000-b000-000000000021', 'rts-test-tier-0011', 'Tier', 'brown', 'draft');
insert into public.course_modules (id, tier_id, title, status, sort_order) values
  ('00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021', 'Module', 'draft', 0);
insert into public.lessons (id, module_id, tier_id, slug, title, status, sort_order,
  transcript_md, transcript_draft_md, transcript_status, transcript_approved_at, transcript_approved_by) values
  ('00000000-0000-4000-b000-000000000041', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021',
   'one', 'Lesson one', 'draft', 0, 'approved one', 'draft one', 'draft', '2026-01-01 10:00:00+00',
   '00000000-0000-4000-a000-000000000001'),
  ('00000000-0000-4000-b000-000000000042', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021',
   'two', 'Lesson two', 'draft', 1, null, 'draft two', 'draft', null, null),
  ('00000000-0000-4000-b000-000000000043', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021',
   'three', 'Lesson three', 'draft', 2, 'approved three', null, 'approved', '2026-01-01 10:00:00+00',
   '00000000-0000-4000-a000-000000000001'),
  -- D47: the file was replaced after approval, so the text is still public (D24) but has no stamp.
  ('00000000-0000-4000-b000-000000000044', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021',
   'four', 'Lesson four', 'draft', 3, 'approved for the old file', 'draft four', 'draft', null, null);
insert into public.audio_tracks (id, category_id, slug, title, status, sort_order,
  transcript_md, transcript_draft_md, transcript_status, transcript_approved_at) values
  ('00000000-0000-4000-b000-000000000051', '00000000-0000-4000-b000-000000000001', 'audio-one', 'Audio one', 'draft', 0,
   'audio approved', 'audio draft', 'draft', '2026-01-01 10:00:00+00'),
  ('00000000-0000-4000-b000-000000000052', '00000000-0000-4000-b000-000000000001', 'audio-two', 'Audio two', 'draft', 1,
   null, 'audio draft only', 'draft', null);

-- ---------- Structure and grants -------------------------------------------------------------------------------
select ok(to_regprocedure('public.discard_transcript(text,uuid,timestamptz)') is not null,
  'the discard_transcript function exists');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc
  where oid = 'public.discard_transcript(text, uuid, timestamptz)'::regprocedure),
  'discard_transcript runs as its owner, with an empty search_path');
select ok(not has_function_privilege('anon', 'public.discard_transcript(text, uuid, timestamptz)', 'execute')
  and has_function_privilege('authenticated', 'public.discard_transcript(text, uuid, timestamptz)', 'execute'),
  'anon cannot call it; authenticated can (and the function checks the role)');

-- ---------- A member and an assistant are refused --------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000003', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($sql$ select public.discard_transcript('lessons', '00000000-0000-4000-b000-000000000041',
  (select updated_at from public.lessons where id = '00000000-0000-4000-b000-000000000041')) $sql$,
  '42501', null, 'a member cannot discard a transcript draft');

reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($sql$ select public.discard_transcript('lessons', '00000000-0000-4000-b000-000000000041',
  (select updated_at from public.lessons where id = '00000000-0000-4000-b000-000000000041')) $sql$,
  '42501', null, 'an assistant cannot discard a transcript draft, even on an unpublished item');

-- ---------- The owner: version and empty-draft refusals --------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($sql$ select public.discard_transcript('lessons', '00000000-0000-4000-b000-000000000041', '2000-01-01 00:00:00+00') $sql$,
  'RT409', null, 'a stale version is refused');
select throws_ok($sql$ select public.discard_transcript('lessons', '00000000-0000-4000-b000-000000000041', null) $sql$,
  'RT409', null, 'a missing version is refused');
select throws_ok($sql$ select public.discard_transcript('lessons', '00000000-0000-4000-b000-000000000043',
  (select updated_at from public.lessons where id = '00000000-0000-4000-b000-000000000043')) $sql$,
  '22023', null, 'an item with no draft is refused');

-- ---------- A lesson: approved text is untouched, status returns to approved -----------------------------------
select lives_ok($sql$ select public.discard_transcript('lessons', '00000000-0000-4000-b000-000000000041',
  (select updated_at from public.lessons where id = '00000000-0000-4000-b000-000000000041')) $sql$,
  'the owner discards a draft on a lesson that has approved text');
reset role;
select is((select transcript_md || '|' || coalesce(transcript_draft_md, '<null>') || '|' || transcript_status::text
  from public.lessons where id = '00000000-0000-4000-b000-000000000041'), 'approved one|<null>|approved',
  'the approved text stays, the draft is gone and the status says approved');
select is((select to_char(transcript_approved_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS') || '|' || transcript_approved_by::text
  from public.lessons where id = '00000000-0000-4000-b000-000000000041'),
  '2026-01-01 10:00:00|00000000-0000-4000-a000-000000000001',
  'the approval stamp is unchanged');
select ok((select updated_at > '2026-01-01 10:00:00+00' from public.lessons where id = '00000000-0000-4000-b000-000000000041'),
  'the item version moves on');

-- ---------- No approved text: back to "No transcript yet" -----------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($sql$ select public.discard_transcript('lessons', '00000000-0000-4000-b000-000000000042',
  (select updated_at from public.lessons where id = '00000000-0000-4000-b000-000000000042')) $sql$,
  'the owner discards a draft on a lesson with no approved text');
reset role;
select is((select coalesce(transcript_draft_md, '<null>') || '|' || transcript_status::text
  from public.lessons where id = '00000000-0000-4000-b000-000000000042'), '<null>|none',
  'with no approved text the item goes back to none');

-- ---------- D47: replaced audio, then a discard: the old text stays public but is not approved -----------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($sql$ select public.discard_transcript('lessons', '00000000-0000-4000-b000-000000000044',
  (select updated_at from public.lessons where id = '00000000-0000-4000-b000-000000000044')) $sql$,
  'the owner discards a draft on a lesson whose file was replaced after approval');
reset role;
select is((select transcript_md || '|' || coalesce(transcript_draft_md, '<null>') || '|' || transcript_status::text
  from public.lessons where id = '00000000-0000-4000-b000-000000000044'), 'approved for the old file|<null>|none',
  'old text stays public (D24) but is never re-approved for new audio (PLAN.md 5.9a): the status is none');

-- ---------- Audio follows the same rule -----------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($sql$ select public.discard_transcript('audio', '00000000-0000-4000-b000-000000000051',
  (select updated_at from public.audio_tracks where id = '00000000-0000-4000-b000-000000000051')) $sql$,
  'the owner discards a draft on an audio item');
select lives_ok($sql$ select public.discard_transcript('audio', '00000000-0000-4000-b000-000000000052',
  (select updated_at from public.audio_tracks where id = '00000000-0000-4000-b000-000000000052')) $sql$,
  'the owner discards a draft on an audio item with no approved text');
reset role;
select is((select transcript_md || '|' || coalesce(transcript_draft_md, '<null>') || '|' || transcript_status::text
  from public.audio_tracks where id = '00000000-0000-4000-b000-000000000051'), 'audio approved|<null>|approved',
  'audio keeps its approved text and returns to approved');
select is((select coalesce(transcript_md, '<null>') || '|' || coalesce(transcript_draft_md, '<null>') || '|' || transcript_status::text
  from public.audio_tracks where id = '00000000-0000-4000-b000-000000000052'), '<null>|<null>|none',
  'audio with no approved text returns to none');
select ok(exists (select 1 from private.schema_migrations where version = '0011'),
  'the migration is recorded');

select * from finish(true);
rollback;
