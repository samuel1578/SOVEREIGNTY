-- ============================================================================================================
-- supabase/tests/0010_audio_uploads.test.sql
-- Migration 0010: single-use audio upload tickets (PLAN.md Sprint 5.8, F-10).
-- Proves:
--   the ticket table is staff-only and cannot be edited or deleted through the Data API; a staff member may
--   create a ticket only for themselves and can see only their own; the 300 MB cap and the uploads//audio/
--   key shapes are in the table; a fresh ticket lives six hours (the URL lives 15 minutes), so a claim after the
--   URL's expiry but inside the ticket's window succeeds; claiming is one atomic, security-definer function that
--   works once, and a key that was never issued, was issued to someone else, has expired or was already used is
--   refused with the same plain message; anon and members can neither create nor claim; a content row's r2_key is
--   unique and can be set through the Data API only to a key the caller claimed and no other row uses
--   (SECURITY-REVIEW.md §8 S-01); the migration is recorded.
-- Run   : in the SQL Editor of the DEV project, after migrations 0000-0005 and 0010 (the seed is optional).
--         Self-contained; everything it creates is rolled back. "All pass" = the run ends with no error. A
--         failure raises "N test(s) failed" (finish(true)); see supabase/tests/README.md.
-- ============================================================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

-- ---------- Fixture (as the database owner; everything is rolled back) -----------------------------------------
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-a000-000000000001', 'rts-test-owner-0010@example.test',     'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000002', 'rts-test-assistant-0010@example.test', 'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000003', 'rts-test-member-0010@example.test',    'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000004', 'rts-test-assistant2-0010@example.test','authenticated', 'authenticated', '{}');
update public.profiles set role = 'owner'     where id = '00000000-0000-4000-a000-000000000001';
update public.profiles set role = 'assistant' where id in ('00000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000004');
-- A live paid lesson with its file, and a draft audio item with none (S-01).
insert into public.audio_categories (id, slug, title, status) values
  ('00000000-0000-4000-b000-000000000001', 'rts-test-cat-0010', 'Category', 'draft');
insert into public.audio_tracks (id, category_id, slug, title, status) values
  ('00000000-0000-4000-b000-000000000011', '00000000-0000-4000-b000-000000000001', 'rts-test-track-0010', 'Draft audio', 'draft');
insert into public.tiers (id, slug, name, theme_key, status) values
  ('00000000-0000-4000-b000-000000000021', 'rts-test-tier-0010', 'Tier', 'brown', 'published');
insert into public.course_modules (id, tier_id, title, status) values
  ('00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021', 'Module', 'published');
insert into public.lessons (id, module_id, tier_id, slug, title, status, r2_key, mime) values
  ('00000000-0000-4000-b000-000000000041', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021',
   'live-0010', 'Live lesson', 'published', 'audio/00000000-0000-4000-d000-0000000000b1.mp3', 'audio/mpeg'),
  ('00000000-0000-4000-b000-000000000042', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021',
   'draft-0010', 'Draft lesson', 'draft', null, null);

-- ---------- Structure -------------------------------------------------------------------------------------------
select ok(to_regclass('public.upload_tickets') is not null, 'the upload_tickets table exists');
select is((select array_agg(column_name::text order by ordinal_position) from information_schema.columns
  where table_schema = 'public' and table_name = 'upload_tickets'),
  array['id','created_by','upload_key','r2_key','original_name','declared_mime','declared_size','expires_at','used_at','created_at'],
  'the ticket columns are the ones the upload flow uses');
select throws_ok($sql$
  insert into public.upload_tickets (id, created_by, upload_key, r2_key, original_name, declared_mime, declared_size)
  values ('00000000-0000-4000-d000-0000000000f1', '00000000-0000-4000-a000-000000000001',
          'audio/00000000-0000-4000-d000-0000000000f1.mp3',
          'audio/00000000-0000-4000-d000-0000000000f1.mp3', 'x.mp3', 'audio/mpeg', 1024)
  $sql$, '23514', null, 'a ticket cannot be created with an upload key outside uploads/');
select throws_ok($sql$
  insert into public.upload_tickets (id, created_by, upload_key, r2_key, original_name, declared_mime, declared_size)
  values ('00000000-0000-4000-d000-0000000000f2', '00000000-0000-4000-a000-000000000001',
          'uploads/00000000-0000-4000-d000-0000000000f2.mp3',
          'audio/00000000-0000-4000-d000-0000000000f2.mp3', 'x.mp3', 'audio/mpeg', 314572801)
  $sql$, '23514', null, 'the 300 MB cap is in the table');
select throws_ok($sql$
  insert into public.upload_tickets (id, created_by, upload_key, r2_key, original_name, declared_mime, declared_size, expires_at)
  values ('00000000-0000-4000-d000-0000000000f3', '00000000-0000-4000-a000-000000000001',
          'uploads/00000000-0000-4000-d000-0000000000f3.mp3',
          'audio/00000000-0000-4000-d000-0000000000f3.mp3', 'x.mp3', 'audio/mpeg', 1024, now() + interval '7 hours')
  $sql$, '23514', null, 'a ticket can never live longer than six hours');
insert into public.upload_tickets (id, created_by, upload_key, r2_key, original_name, declared_mime, declared_size)
values ('00000000-0000-4000-d000-0000000000f4', '00000000-0000-4000-a000-000000000001',
        'uploads/00000000-0000-4000-d000-0000000000f4.mp3',
        'audio/00000000-0000-4000-d000-0000000000f4.mp3', 'x.mp3', 'audio/mpeg', 1024);
select is((select extract(epoch from (expires_at - created_at))::int from public.upload_tickets
  where id = '00000000-0000-4000-d000-0000000000f4'), 21600,
  'a fresh ticket lives six hours (21600 s), so a slow upload can still be confirmed');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc
  where oid = 'public.claim_upload_ticket(uuid)'::regprocedure),
  'claim_upload_ticket runs as its owner, with an empty search_path');

-- ---------- Grants ----------------------------------------------------------------------------------------------
select ok(not has_table_privilege('anon', 'public.upload_tickets', 'select')
  and not has_table_privilege('anon', 'public.upload_tickets', 'insert'), 'anon has no access to tickets');
select ok(not has_function_privilege('anon', 'public.claim_upload_ticket(uuid)', 'execute'),
  'anon cannot claim a ticket');
select ok(not has_table_privilege('authenticated', 'public.upload_tickets', 'update')
  and not has_table_privilege('authenticated', 'public.upload_tickets', 'delete'),
  'tickets are claim-only: no update or delete grant');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'upload_tickets'), 2,
  'the table has exactly its select and insert policies');

-- ---------- A member --------------------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000003', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($sql$
  insert into public.upload_tickets (id, upload_key, r2_key, original_name, declared_mime, declared_size)
  values ('00000000-0000-4000-d000-0000000000a4', 'uploads/00000000-0000-4000-d000-0000000000a4.mp3',
          'audio/00000000-0000-4000-d000-0000000000a4.mp3', 'member.mp3', 'audio/mpeg', 1024)
  $sql$, '42501', null, 'a member cannot create a ticket');
select throws_ok($sql$ select public.claim_upload_ticket('00000000-0000-4000-d000-0000000000a1') $sql$,
  '42501', null, 'a member cannot claim a ticket');

-- ---------- An assistant: only their own tickets ----------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into public.upload_tickets (id, upload_key, r2_key, original_name, declared_mime, declared_size)
values ('00000000-0000-4000-d000-0000000000a1',
        'uploads/00000000-0000-4000-d000-0000000000a1.mp3',
        'audio/00000000-0000-4000-d000-0000000000a1.mp3', 'one.mp3', 'audio/mpeg', 1024);
insert into public.upload_tickets (id, upload_key, r2_key, original_name, declared_mime, declared_size, expires_at)
values ('00000000-0000-4000-d000-0000000000a2',
        'uploads/00000000-0000-4000-d000-0000000000a2.mp3',
        'audio/00000000-0000-4000-d000-0000000000a2.mp3', 'two.mp3', 'audio/mpeg', 1024, now() - interval '1 minute');
insert into public.upload_tickets (id, upload_key, r2_key, original_name, declared_mime, declared_size)
values ('00000000-0000-4000-d000-0000000000a3',
        'uploads/00000000-0000-4000-d000-0000000000a3.mp3',
        'audio/00000000-0000-4000-d000-0000000000a3.mp3', 'three.mp3', 'audio/mpeg', 1024);
-- Issued 20 minutes ago with five hours still to run: the presigned URL (15 minutes) is long expired, the
-- ticket is not. Claiming now proves the ticket window is what governs confirmation.
insert into public.upload_tickets (id, upload_key, r2_key, original_name, declared_mime, declared_size, created_at, expires_at)
values ('00000000-0000-4000-d000-0000000000a6',
        'uploads/00000000-0000-4000-d000-0000000000a6.mp3',
        'audio/00000000-0000-4000-d000-0000000000a6.mp3', 'six.mp3', 'audio/mpeg', 1024,
        now() - interval '20 minutes', now() + interval '5 hours');
select is((select count(*)::int from public.upload_tickets), 4, 'an assistant can create tickets for themselves');
select throws_ok($sql$
  insert into public.upload_tickets (id, created_by, upload_key, r2_key, original_name, declared_mime, declared_size)
  values ('00000000-0000-4000-d000-0000000000a5',
          '00000000-0000-4000-a000-000000000004',
          'uploads/00000000-0000-4000-d000-0000000000a5.mp3',
          'audio/00000000-0000-4000-d000-0000000000a5.mp3', 'five.mp3', 'audio/mpeg', 1024)
  $sql$, '42501', null, 'an assistant cannot create a ticket in someone else''s name');
select results_eq($sql$ select * from public.claim_upload_ticket('00000000-0000-4000-d000-0000000000a1') $sql$,
  $$ values ('audio/00000000-0000-4000-d000-0000000000a1.mp3'::text, 'one.mp3'::text, 'audio/mpeg'::text, 1024::bigint) $$,
  'claiming an unused, in-date ticket returns the stored object details');
select results_eq($sql$ select * from public.claim_upload_ticket('00000000-0000-4000-d000-0000000000a6') $sql$,
  $$ values ('audio/00000000-0000-4000-d000-0000000000a6.mp3'::text, 'six.mp3'::text, 'audio/mpeg'::text, 1024::bigint) $$,
  'a ticket still claims after its 15-minute URL expired, because the ticket window is six hours');
select throws_ok($sql$ select public.claim_upload_ticket('00000000-0000-4000-d000-0000000000a1') $sql$,
  'RT410', null, 'a key that was already used is refused');
select throws_ok($sql$ select public.claim_upload_ticket('00000000-0000-4000-d000-0000000000a2') $sql$,
  'RT410', null, 'an expired key is refused');
select throws_ok($sql$ select public.claim_upload_ticket('00000000-0000-4000-d000-0000000000ff') $sql$,
  'RT410', null, 'a key that was never issued is refused');

-- ---------- S-01: an object key on a content row ----------------------------------------------------------------
select throws_ok($sql$
  update public.lessons set r2_key = 'audio/00000000-0000-4000-d000-0000000000b1.mp3'
   where id = '00000000-0000-4000-b000-000000000042'
  $sql$, '42501', 'This upload link has expired or was already used. Please upload the file again.',
  'an assistant cannot point a draft lesson at a live lesson''s file (its clean-up would delete that file)');
select throws_ok($sql$
  insert into public.audio_tracks (id, category_id, slug, title, r2_key)
  values ('00000000-0000-4000-b000-000000000012', '00000000-0000-4000-b000-000000000001', 'rts-test-made-up-0010',
          'Made up', 'audio/00000000-0000-4000-d000-0000000000c9.mp3')
  $sql$, '42501', 'This upload link has expired or was already used. Please upload the file again.',
  'a new audio row cannot name a key that no ticket issued');
select throws_ok($sql$
  update public.audio_tracks set r2_key = 'audio/00000000-0000-4000-d000-0000000000a3.mp3'
   where id = '00000000-0000-4000-b000-000000000011'
  $sql$, '42501', 'This upload link has expired or was already used. Please upload the file again.',
  'a ticket that was never claimed (never verified) cannot be attached');
select lives_ok($sql$
  update public.audio_tracks set r2_key = 'audio/00000000-0000-4000-d000-0000000000a1.mp3'
   where id = '00000000-0000-4000-b000-000000000011'
  $sql$, 'the person who claimed a ticket may attach its key to a row');
select throws_ok($sql$
  update public.lessons set r2_key = 'audio/00000000-0000-4000-d000-0000000000a1.mp3'
   where id = '00000000-0000-4000-b000-000000000042'
  $sql$, '42501', 'This upload link has expired or was already used. Please upload the file again.',
  'one object belongs to one row: a key in use elsewhere cannot be attached again');

-- ---------- Somebody else's ticket ------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000004', 'role', 'authenticated')::text, true);
set local role authenticated;
select is((select count(*)::int from public.upload_tickets), 0, 'another staff member cannot even read the ticket');
select throws_ok($sql$ select public.claim_upload_ticket('00000000-0000-4000-d000-0000000000a3') $sql$,
  'RT410', null, 'a key issued to someone else is refused');
select throws_ok($sql$
  update public.lessons set r2_key = 'audio/00000000-0000-4000-d000-0000000000a6.mp3'
   where id = '00000000-0000-4000-b000-000000000042'
  $sql$, '42501', 'This upload link has expired or was already used. Please upload the file again.',
  'a key claimed by someone else cannot be attached');

-- ---------- Recorded --------------------------------------------------------------------------------------------
reset role;
-- D54: 0016 drops these constraints (one library file serves several items), so the check applies only before 0016,
-- the same pattern as the 0013 trigger count. Passes before and after 0016.
select ok(to_regclass('public.audio_files') is not null
  or (to_regclass('public.lessons_r2_key_unique') is not null and to_regclass('public.audio_tracks_r2_key_unique') is not null),
  'r2_key is unique on lessons and on audio_tracks (until 0016 makes audio a shared library)');
select ok(exists (select 1 from private.schema_migrations where version = '0010'), 'migration 0010 is recorded');

select * from finish(true);
rollback;
