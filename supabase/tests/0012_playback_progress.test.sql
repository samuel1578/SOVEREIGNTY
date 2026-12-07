-- ============================================================================================================
-- supabase/tests/0012_playback_progress.test.sql
-- Migration 0012: signed playback and free-audio progress (PLAN.md Sprint 5.10, B3c; D35/D36).
-- Proves:
--   playback_key() is security definer with an empty search_path; anon and authenticated may call it; it returns
--   the object key only to a caller who may play the item (SECURITY-REVIEW.md §8 S-05);
--   a preview lesson is playable by anyone, a paid lesson only by an owner of its tier or staff;
--   free audio is playable only when the track and its category are published and a file exists;
--   an unknown kind or id is false;
--   audio_progress has RLS and member-only grants; a member writes and reads only their own row, only for
--   playable audio; another member sees nothing; the owner reads all; anon cannot read it;
--   the migration is recorded.
-- Run   : in the SQL Editor of the DEV project, after migrations 0000-0005 and 0012 (the seed is optional).
--         Self-contained; everything it creates is rolled back. "All pass" = the run ends with no error. A failure
--         raises "N test(s) failed" (finish(true)); see supabase/tests/README.md.
-- ============================================================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

-- ---------- Fixture (as the database owner; everything is rolled back) -----------------------------------------
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-a000-000000000001', 'rts-test-owner-0012@example.test',     'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000002', 'rts-test-assistant-0012@example.test', 'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000003', 'rts-test-member-0012@example.test',    'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000004', 'rts-test-other-0012@example.test',     'authenticated', 'authenticated', '{}');
update public.profiles set role = 'owner'     where id = '00000000-0000-4000-a000-000000000001';
update public.profiles set role = 'assistant' where id = '00000000-0000-4000-a000-000000000002';

insert into public.audio_categories (id, slug, title, status) values
  ('00000000-0000-4000-b000-000000000001', 'rts-test-cat-pub-0012',   'Published category', 'published'),
  ('00000000-0000-4000-b000-000000000002', 'rts-test-cat-draft-0012', 'Draft category',     'draft');
insert into public.audio_tracks (id, category_id, slug, title, status, r2_key, mime) values
  ('00000000-0000-4000-b000-000000000011', '00000000-0000-4000-b000-000000000001', 'rts-test-free-0012',      'Free audio',              'published', 'test/free-0012.mp3',      'audio/mpeg'),
  ('00000000-0000-4000-b000-000000000012', '00000000-0000-4000-b000-000000000002', 'rts-test-indraft-0012',   'Track in draft category', 'published', 'test/indraft-0012.mp3',   'audio/mpeg'),
  ('00000000-0000-4000-b000-000000000013', '00000000-0000-4000-b000-000000000001', 'rts-test-draftaudio-0012', 'Draft audio',             'draft',     'test/draftaudio-0012.mp3', 'audio/mpeg'),
  ('00000000-0000-4000-b000-000000000014', '00000000-0000-4000-b000-000000000001', 'rts-test-nofile-0012',    'Published, no file',      'published', null,                      null);
insert into public.tiers (id, slug, name, theme_key, status) values
  ('00000000-0000-4000-b000-000000000021', 'rts-test-tier-0012', 'Tier', 'brown', 'published');
insert into public.course_modules (id, tier_id, title, status) values
  ('00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021', 'Module', 'published');
insert into public.lessons (id, module_id, tier_id, slug, title, status, is_preview, r2_key, mime) values
  ('00000000-0000-4000-b000-000000000041', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021', 'preview-0012', 'Preview lesson', 'published', true,  'test/preview-0012.mp3', 'audio/mpeg'),
  ('00000000-0000-4000-b000-000000000042', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021', 'paid-0012',    'Paid lesson',    'published', false, 'test/paid-0012.mp3',    'audio/mpeg'),
  ('00000000-0000-4000-b000-000000000043', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021', 'draft-0012',   'Draft lesson',   'draft',     false, 'test/draftlesson-0012.mp3', 'audio/mpeg');
insert into public.entitlements (user_id, tier_id, source, granted_by) values
  ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-b000-000000000021', 'manual_grant', '00000000-0000-4000-a000-000000000001');

-- ---------- Structure and grants -------------------------------------------------------------------------------
select ok(to_regprocedure('private.can_play_audio(uuid)') is not null, 'can_play_audio exists');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc
  where oid = 'private.can_play_audio(uuid)'::regprocedure), 'can_play_audio runs as its owner with an empty search_path');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc
  where oid = 'public.playback_key(text, uuid)'::regprocedure), 'playback_key runs as its owner with an empty search_path');
select ok(to_regprocedure('public.playback_allowed(text, uuid)') is null,
  'there is one playback function: the permission and the key come from the same call');
select ok(has_function_privilege('anon', 'public.playback_key(text, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.playback_key(text, uuid)', 'execute'),
  'anon and authenticated may ask the playback question');
select ok(has_function_privilege('authenticated', 'private.can_play_audio(uuid)', 'execute'),
  'authenticated may execute the RLS helper (the policy calls it)');
select ok((select relrowsecurity from pg_class where oid = 'public.audio_progress'::regclass),
  'audio_progress has row level security');
select ok(has_table_privilege('authenticated', 'public.audio_progress', 'select,insert,update')
  and not has_table_privilege('anon', 'public.audio_progress', 'select'),
  'members read and write their progress; anon has no grant');

-- ---------- Anon: preview and published free audio only ------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select is((select allowed from public.playback_key('lesson', '00000000-0000-4000-b000-000000000041')), true,
  'a preview lesson is playable by anyone');
select is((select allowed from public.playback_key('lesson', '00000000-0000-4000-b000-000000000042')), false,
  'a paid lesson is not playable by anon');
select is((select allowed from public.playback_key('audio', '00000000-0000-4000-b000-000000000011')), true,
  'a published track in a published category is playable');
select is((select allowed from public.playback_key('audio', '00000000-0000-4000-b000-000000000013')), false,
  'a draft track is not playable');
select is((select allowed from public.playback_key('audio', '00000000-0000-4000-b000-000000000012')), false,
  'a published track in a draft category is not playable');
select is((select allowed from public.playback_key('audio', '00000000-0000-4000-b000-000000000014')), false,
  'a published track with no file is not playable');
select is((select object_key from public.playback_key('lesson', '00000000-0000-4000-b000-000000000041')), 'test/preview-0012.mp3',
  'an allowed caller receives the key to sign');
select is((select object_key from public.playback_key('lesson', '00000000-0000-4000-b000-000000000042')), null::text,
  'a refused caller receives no key');
select is((select allowed from public.playback_key('video', '00000000-0000-4000-b000-000000000011')), false,
  'an unknown kind is false');
select is((select allowed from public.playback_key('audio', '00000000-0000-4000-b000-000000000099')), false,
  'an unknown id is false');

-- ---------- A member: paid lessons follow the entitlement -----------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000003', 'role', 'authenticated')::text, true);
set local role authenticated;
select is((select allowed from public.playback_key('lesson', '00000000-0000-4000-b000-000000000042')), true,
  'the owner of the tier may play its paid lesson');
select is((select allowed from public.playback_key('lesson', '00000000-0000-4000-b000-000000000043')), false,
  'a member cannot play a draft lesson');

reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000004', 'role', 'authenticated')::text, true);
set local role authenticated;
select is((select allowed from public.playback_key('lesson', '00000000-0000-4000-b000-000000000042')), false,
  'another member cannot play the paid lesson');

-- ---------- Staff preview drafts ------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
select is((select allowed from public.playback_key('lesson', '00000000-0000-4000-b000-000000000043')), true,
  'staff may preview a draft lesson');
select is((select allowed from public.playback_key('audio', '00000000-0000-4000-b000-000000000013')), true,
  'staff may preview a draft audio track');

-- ---------- Progress: own rows, playable audio only -----------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000003', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($sql$ insert into public.audio_progress (user_id, track_id, position_seconds)
  values ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-b000-000000000011', 12) $sql$,
  'a member saves progress on playable free audio');
select throws_ok($sql$ insert into public.audio_progress (user_id, track_id, position_seconds)
  values ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-b000-000000000013', 12) $sql$,
  '42501', null, 'progress on a draft track is refused');
select throws_ok($sql$ insert into public.audio_progress (user_id, track_id, position_seconds)
  values ('00000000-0000-4000-a000-000000000004', '00000000-0000-4000-b000-000000000011', 12) $sql$,
  '42501', null, 'a member cannot write another member''s progress');
select is((select count(*)::int from public.audio_progress), 1, 'a member reads their own progress');
select results_eq($sql$ with u as (update public.audio_progress set position_seconds = 42 returning position_seconds)
  select position_seconds from u $sql$, array[42], 'a member updates their own position');

reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000004', 'role', 'authenticated')::text, true);
set local role authenticated;
select is((select count(*)::int from public.audio_progress), 0, 'another member reads no progress');
select results_eq($sql$ with u as (update public.audio_progress set position_seconds = 99
  where user_id = '00000000-0000-4000-a000-000000000003' returning 1) select count(*)::int from u $sql$,
  array[0], 'another member updates no row');

reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select is((select count(*)::int from public.audio_progress), 1, 'the owner reads every member''s progress');

reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok($sql$ select count(*) from public.audio_progress $sql$, '42501', null,
  'anon cannot read progress');

reset role;
select is((select count(*)::int from private.schema_migrations where version = '0012'), 1,
  'the migration is recorded');

select * from finish(true);
rollback;
