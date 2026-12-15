-- ============================================================================================================
-- supabase/tests/0016_audio_files.test.sql
-- Migration 0016: uploaded audio as a library of files (D54).
-- Proves:
--   the audio_files table, its grants and policy: staff read it, members see no rows, anon can't select, and no API
--   role inserts, updates or deletes; audio_file_id is on lessons and audio_tracks, nullable and not unique, and
--   r2_key is no longer unique; the backfill gives every lesson and track with a key a file, takes the name and the
--   uploader from the upload ticket, leaves updated_at and the activity log alone, and every lesson's and track's
--   playback key is the same object after it as before it; attaching follows D54: staff with write_content attach
--   any file to a draft, one file serves two lessons and a track, changing the file of a live item is the owner's
--   (guard_content), members and anon can't attach, a made-up file is refused, r2_key/mime/size follow the file and
--   go when it is removed; a key written directly keeps 0010's rule and is linked to its file; the other owner-only
--   fields still hold; record_audio_file works only for the caller's own claimed ticket and returns the same row
--   twice; admin_audio_files is staff only, pages by keyset, searches names and titles as plain text and lists the
--   items using each file; admin_lessons carries audio_file_id; the migration is recorded.
-- Run   : in the SQL Editor of the DEV project, after migrations 0000-0016 (the seed is optional).
--         Self-contained; everything it creates is rolled back (the backfill check switches two triggers off and on
--         again inside the transaction). "All pass" = the run ends with no error. A failure raises
--         "N test(s) failed" (finish(true)); see supabase/tests/README.md.
-- ============================================================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(67);

-- ---------- Fixture (as the database owner; everything is rolled back) -----------------------------------------
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-a000-000000000001', 'rts-test-owner-0016@example.test',     'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000002', 'rts-test-assistant-0016@example.test', 'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000003', 'rts-test-member-0016@example.test',    'authenticated', 'authenticated', '{}');
update public.profiles set role = 'owner'     where id = '00000000-0000-4000-a000-000000000001';
update public.profiles set role = 'assistant', full_name = 'Assistant 0016' where id = '00000000-0000-4000-a000-000000000002';

insert into public.audio_categories (id, slug, title, status) values
  ('00000000-0000-4000-b000-000000000001', 'rts-test-cat-0016', 'Category', 'published');
insert into public.tiers (id, slug, name, theme_key, status) values
  ('00000000-0000-4000-b000-000000000021', 'rts-test-tier-0016', 'Tier', 'brown', 'published');
insert into public.course_modules (id, tier_id, title, status) values
  ('00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021', 'Module', 'published');

-- Rows written the way the app wrote them before 0016: a key and no file. trg_20_audio_file is switched off for
-- these inserts, so they reach the backfill exactly as existing rows did.
insert into public.upload_tickets (id, created_by, upload_key, r2_key, original_name, declared_mime, declared_size, used_at) values
  ('00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-a000-000000000002',
   'uploads/00000000-0000-4000-d000-0000000000a1.mp3', 'audio/00000000-0000-4000-d000-0000000000a1.mp3',
   'Breathing intro.mp3', 'audio/mpeg', 2048, now());
alter table public.lessons disable trigger trg_20_audio_file;
alter table public.audio_tracks disable trigger trg_20_audio_file;
insert into public.lessons (id, module_id, tier_id, slug, title, status, is_preview, r2_key, mime, size_bytes, duration_seconds, updated_at) values
  ('00000000-0000-4000-b000-000000000041', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021',
   'live-0016', 'Live lesson', 'published', true, 'test/live-0016.mp3', 'audio/mpeg', 1000, 60, '2026-01-01T00:00:00Z'),
  ('00000000-0000-4000-b000-000000000042', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021',
   'draft-a-0016', 'Draft lesson A', 'draft', false, 'audio/00000000-0000-4000-d000-0000000000a1.mp3', 'audio/mpeg', 2048, 61, '2026-01-01T00:00:00Z'),
  ('00000000-0000-4000-b000-000000000043', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021',
   'draft-b-0016', 'Draft lesson B', 'draft', false, null, null, null, 0, '2026-01-01T00:00:00Z');
insert into public.audio_tracks (id, category_id, slug, title, status, r2_key, mime, updated_at) values
  ('00000000-0000-4000-b000-000000000011', '00000000-0000-4000-b000-000000000001', 'rts-test-free-0016',  'Free audio',  'published', 'test/free-0016.mp3', 'audio/mpeg', '2026-01-01T00:00:00Z'),
  ('00000000-0000-4000-b000-000000000012', '00000000-0000-4000-b000-000000000001', 'rts-test-draft-0016', 'Draft audio', 'draft',     null, null, '2026-01-01T00:00:00Z');
alter table public.lessons enable trigger trg_20_audio_file;
alter table public.audio_tracks enable trigger trg_20_audio_file;

-- What every item played before the backfill (all rows, the project's own included).
create temp table rts_keys_0016 on commit drop as
  select 'lesson'::text as kind, id, r2_key from public.lessons where r2_key is not null
  union all
  select 'audio'::text, id, r2_key from public.audio_tracks where r2_key is not null;
create temp table rts_audit_0016 on commit drop as
  select count(*)::int as n from private.audit_log where row_id in
    ('00000000-0000-4000-b000-000000000041', '00000000-0000-4000-b000-000000000042', '00000000-0000-4000-b000-000000000011');

-- ---------- Structure -------------------------------------------------------------------------------------------
select ok(to_regclass('public.audio_files') is not null, 'the audio_files table exists');
select is((select array_agg(column_name::text order by ordinal_position) from information_schema.columns
  where table_schema = 'public' and table_name = 'audio_files'),
  array['id','r2_key','mime','bytes','duration_seconds','original_name','uploaded_by','created_at'],
  'audio_files has the columns of D54');
select ok((select is_nullable = 'YES' from information_schema.columns
  where table_schema = 'public' and table_name = 'lessons' and column_name = 'audio_file_id'), 'lessons.audio_file_id exists and is nullable');
select ok((select is_nullable = 'YES' from information_schema.columns
  where table_schema = 'public' and table_name = 'audio_tracks' and column_name = 'audio_file_id'), 'audio_tracks.audio_file_id exists and is nullable');
select ok(to_regclass('public.lessons_audio_file_idx') is not null and to_regclass('public.audio_tracks_audio_file_idx') is not null,
  'both audio_file_id columns are indexed');
select is((select count(*)::int from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
  where i.indisunique and i.indrelid in ('public.lessons'::regclass, 'public.audio_tracks'::regclass)
    and a.attname in ('audio_file_id', 'r2_key')), 0,
  'neither audio_file_id nor r2_key is unique any more: one file can serve many items');
select ok(exists (select 1 from pg_trigger where tgname = 'trg_20_audio_file' and tgrelid = 'public.lessons'::regclass)
  and exists (select 1 from pg_trigger where tgname = 'trg_20_audio_file' and tgrelid = 'public.audio_tracks'::regclass)
  and not exists (select 1 from pg_trigger where tgname = 'trg_20_r2_key'),
  'trg_20_audio_file replaces 0010''s trg_20_r2_key on both tables');
select ok((select bool_and(prosecdef and proconfig @> array['search_path=""']) from pg_proc
  where oid in ('public.admin_audio_files(text, timestamptz, uuid, int)'::regprocedure,
                'public.record_audio_file(uuid, text, bigint, int)'::regprocedure,
                'public.playback_key(text, uuid)'::regprocedure)),
  'the picker, the recorder and playback_key run as their owner with an empty search_path');

-- ---------- Grants ----------------------------------------------------------------------------------------------
select ok(not has_table_privilege('anon', 'public.audio_files', 'select'), 'anon cannot read audio_files');
select ok(not has_table_privilege('authenticated', 'public.audio_files', 'insert')
  and not has_table_privilege('authenticated', 'public.audio_files', 'update')
  and not has_table_privilege('authenticated', 'public.audio_files', 'delete'),
  'no API role inserts, updates or deletes audio_files: rows come from the server only');
select ok(not has_function_privilege('anon', 'public.admin_audio_files(text, timestamptz, uuid, int)', 'execute')
  and not has_function_privilege('anon', 'public.record_audio_file(uuid, text, bigint, int)', 'execute'),
  'anon can call neither the picker nor the recorder');

-- ---------- The backfill ----------------------------------------------------------------------------------------
select cmp_ok(private.backfill_audio_files(), '>=', 3, 'the backfill links the rows that had a key and no file');
select is((select count(*)::int from rts_keys_0016 k
  where (k.kind = 'lesson' and (select l.audio_file_id from public.lessons l where l.id = k.id) is null)
     or (k.kind = 'audio' and (select a.audio_file_id from public.audio_tracks a where a.id = k.id) is null)), 0,
  'every lesson and track with a key now has a file');
select is((select array[original_name, uploaded_by::text] from public.audio_files
  where r2_key = 'audio/00000000-0000-4000-d000-0000000000a1.mp3'),
  array['Breathing intro.mp3', '00000000-0000-4000-a000-000000000002'],
  'a file uploaded with a ticket keeps the ticket''s name and uploader');
select is((select array[original_name, coalesce(uploaded_by::text, 'none')] from public.audio_files where r2_key = 'test/live-0016.mp3'),
  array['live-0016.mp3', 'none'], 'a key without a ticket is named after its last part, uploader unknown');
select is((select count(*)::int from public.lessons where id in ('00000000-0000-4000-b000-000000000041', '00000000-0000-4000-b000-000000000042')
  and updated_at = '2026-01-01T00:00:00Z'), 2, 'the backfill leaves updated_at (the transcript version) alone');
select is((select count(*)::int from private.audit_log where row_id in
    ('00000000-0000-4000-b000-000000000041', '00000000-0000-4000-b000-000000000042', '00000000-0000-4000-b000-000000000011')),
  (select n from rts_audit_0016), 'the backfill writes nothing to the activity log');
select is(private.backfill_audio_files(), 0, 'running the backfill again changes nothing');
-- Playback as staff (the owner fixture's claims; playback_key is security definer, so this runs as written).
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated')::text, true);
select is((select count(*)::int from rts_keys_0016 k
  where (select p.object_key from public.playback_key(k.kind, k.id) p) is distinct from k.r2_key), 0,
  'every lesson''s and track''s playback key is the same object after the backfill as before it');
select is((select count(*)::int from public.lessons l where l.r2_key is distinct from
  (select f.r2_key from public.audio_files f where f.id = l.audio_file_id)), 0, 'every lesson''s r2_key is its file''s key');

-- ---------- Library files for the attach cases (newest of all, so the picker shows them first) -------------------
insert into public.audio_files (id, r2_key, mime, bytes, duration_seconds, original_name, uploaded_by, created_at) values
  ('00000000-0000-4000-c000-000000000001', 'test/f1-0016.mp3', 'audio/mpeg', 1111, 90,  'Morning needle.mp3', '00000000-0000-4000-a000-000000000001', now() + interval '3 days'),
  ('00000000-0000-4000-c000-000000000002', 'test/f2-0016.m4a', 'audio/mp4',  2222, 120, 'Evening 100%.m4a',   '00000000-0000-4000-a000-000000000002', now() + interval '2 days'),
  ('00000000-0000-4000-c000-000000000003', 'test/f3-0016.mp3', 'audio/mpeg', 3333, 30,  'Quiet.mp3',          null,                                   now() + interval '1 day');

-- ---------- Members and anon ------------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000003', 'role', 'authenticated')::text, true);
set local role authenticated;
select is((select count(*)::int from public.audio_files), 0, 'a member sees no audio files');
select throws_ok($sql$ select * from public.admin_audio_files() $sql$, '42501', null, 'a member cannot use the picker');
select throws_ok($sql$ select public.record_audio_file('00000000-0000-4000-d000-0000000000a1', 'audio/mpeg', 10, 1) $sql$,
  '42501', null, 'a member cannot record a file');
update public.lessons set audio_file_id = '00000000-0000-4000-c000-000000000001' where id = '00000000-0000-4000-b000-000000000043';
reset role;
select is((select audio_file_id from public.lessons where id = '00000000-0000-4000-b000-000000000043'), null,
  'a member''s attach touches no row');
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok($sql$ select count(*) from public.audio_files $sql$, '42501', null, 'anon cannot select audio_files');
select throws_ok($sql$ update public.lessons set audio_file_id = '00000000-0000-4000-c000-000000000001'
  where id = '00000000-0000-4000-b000-000000000043' $sql$, '42501', null, 'anon cannot attach a file');

-- ---------- An assistant: any file on a draft; never on a live item ---------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
select cmp_ok((select count(*)::int from public.audio_files), '>=', 3, 'staff read the library');
select lives_ok($sql$ update public.lessons set audio_file_id = '00000000-0000-4000-c000-000000000001'
  where id = '00000000-0000-4000-b000-000000000043' $sql$,
  'an assistant attaches a file uploaded by someone else to a draft lesson');
select lives_ok($sql$ update public.lessons set audio_file_id = '00000000-0000-4000-c000-000000000001'
  where id = '00000000-0000-4000-b000-000000000042' $sql$,
  'the same file goes on a second draft lesson');
select lives_ok($sql$ update public.audio_tracks set audio_file_id = '00000000-0000-4000-c000-000000000001'
  where id = '00000000-0000-4000-b000-000000000012' $sql$,
  'and on a draft track');
select lives_ok($sql$ insert into public.lessons (id, module_id, tier_id, slug, title, audio_file_id) values
  ('00000000-0000-4000-b000-000000000044', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021',
   'new-0016', 'New lesson', '00000000-0000-4000-c000-000000000003') $sql$,
  'a new draft lesson can start with a library file');
select throws_ok($sql$ update public.lessons set audio_file_id = '00000000-0000-4000-c000-000000000002'
  where id = '00000000-0000-4000-b000-000000000041' $sql$, '42501', 'Only the owner can change audio_file_id here.',
  'changing the file of a live lesson is the owner''s');
select throws_ok($sql$ update public.audio_tracks set audio_file_id = '00000000-0000-4000-c000-000000000002'
  where id = '00000000-0000-4000-b000-000000000011' $sql$, '42501', 'Only the owner can change audio_file_id here.',
  'changing the file of a live track is the owner''s');
select throws_ok($sql$ update public.lessons set audio_file_id = '00000000-0000-4000-c000-0000000000ff'
  where id = '00000000-0000-4000-b000-000000000043' $sql$, '23503', null, 'a file that doesn''t exist is refused');
select is((select count(*)::int from public.admin_lessons() where audio_file_id = '00000000-0000-4000-c000-000000000001'), 2,
  'one file is used by two lessons');
select is((select audio_file_id from public.admin_lessons() where id = '00000000-0000-4000-b000-000000000042'),
  '00000000-0000-4000-c000-000000000001'::uuid, 'admin_lessons carries audio_file_id');
-- 0010's rule for a key written directly: the caller's own claimed ticket, used by no other row.
select throws_ok($sql$ update public.lessons set r2_key = 'test/f2-0016.m4a'
  where id = '00000000-0000-4000-b000-000000000044' $sql$, '42501',
  'This upload link has expired or was already used. Please upload the file again.',
  'a key written directly still needs the caller''s own claimed ticket');
insert into public.upload_tickets (id, upload_key, r2_key, original_name, declared_mime, declared_size) values
  ('00000000-0000-4000-d000-0000000000a2', 'uploads/00000000-0000-4000-d000-0000000000a2.mp3',
   'audio/00000000-0000-4000-d000-0000000000a2.mp3', 'Legacy.mp3', 'audio/mpeg', 4096),
  ('00000000-0000-4000-d000-0000000000a3', 'uploads/00000000-0000-4000-d000-0000000000a3.m4a',
   'audio/00000000-0000-4000-d000-0000000000a3.m4a', 'Recorded.m4a', 'audio/mp4', 5000),
  ('00000000-0000-4000-d000-0000000000a4', 'uploads/00000000-0000-4000-d000-0000000000a4.mp3',
   'audio/00000000-0000-4000-d000-0000000000a4.mp3', 'Unclaimed.mp3', 'audio/mpeg', 10);
select lives_ok($sql$ select public.claim_upload_ticket('00000000-0000-4000-d000-0000000000a2') $sql$, 'claim a ticket the old way');
select lives_ok($sql$ update public.lessons set r2_key = 'audio/00000000-0000-4000-d000-0000000000a2.mp3', mime = 'audio/mpeg'
  where id = '00000000-0000-4000-b000-000000000044' $sql$,
  'the app before 0016 (r2_key from a claimed ticket) still saves');

-- ---------- record_audio_file -----------------------------------------------------------------------------------
select throws_ok($sql$ select public.record_audio_file('00000000-0000-4000-d000-0000000000a4', 'audio/mpeg', 10, 1) $sql$,
  'RT410', null, 'a ticket that was never claimed cannot become a file');
select lives_ok($sql$ select public.claim_upload_ticket('00000000-0000-4000-d000-0000000000a3') $sql$, 'claim a second ticket');
select throws_ok($sql$ select public.record_audio_file('00000000-0000-4000-d000-0000000000a3', 'text/html', 5000, 1) $sql$,
  '22023', null, 'only audio/mpeg and audio/mp4 are recorded');
select ok((select public.record_audio_file('00000000-0000-4000-d000-0000000000a3', 'audio/mp4', 5000, 75)) is not null,
  'the caller''s own claimed ticket becomes a file');
select is((select public.record_audio_file('00000000-0000-4000-d000-0000000000a3', 'audio/mp4', 5000, 75)),
  (select id from public.audio_files where r2_key = 'audio/00000000-0000-4000-d000-0000000000a3.m4a'),
  'recording the same ticket again returns the same file');

-- ---------- The other owner-only fields still hold ---------------------------------------------------------------
select throws_ok($sql$ update public.lessons set is_preview = true where id = '00000000-0000-4000-b000-000000000043' $sql$,
  '42501', null, 'an assistant cannot make a lesson a free preview');
select throws_ok($sql$ update public.lessons set status = 'published' where id = '00000000-0000-4000-b000-000000000043' $sql$,
  '42501', null, 'an assistant cannot publish a lesson');
select throws_ok($sql$ update public.lessons set duration_seconds = 5 where id = '00000000-0000-4000-b000-000000000041' $sql$,
  '42501', null, 'an assistant cannot change the duration of a live lesson');
select throws_ok($sql$ update public.lessons set r2_key = 'audio/00000000-0000-4000-d000-0000000000a2.mp3'
  where id = '00000000-0000-4000-b000-000000000041' $sql$, '42501', 'Only the owner can change r2_key here.',
  'an assistant cannot change a live lesson''s key directly either');

-- ---------- The picker --------------------------------------------------------------------------------------------
select is((select array_agg(original_name order by created_at desc) from public.admin_audio_files(null, null, null, 2)),
  array['Morning needle.mp3', 'Evening 100%.m4a'], 'the first page is the newest files, as many as asked for');
select is((select array_agg(original_name order by created_at desc) from public.admin_audio_files(null,
    (select created_at from public.audio_files where id = '00000000-0000-4000-c000-000000000002'),
    '00000000-0000-4000-c000-000000000002', 1)),
  array['Quiet.mp3'], 'the next page starts after the cursor, with no overlap');
select is((select array_agg(original_name) from public.admin_audio_files('NEEDLE')), array['Morning needle.mp3'],
  'search matches file names, case insensitive');
select is((select array_agg(original_name) from public.admin_audio_files('100%')), array['Evening 100%.m4a'],
  '% in a search is a plain character');
select is((select count(*)::int from public.admin_audio_files('%')), 1, 'a search of % alone is not a wildcard');
select is((select array_agg(original_name) from public.admin_audio_files('New lesson')), array['Legacy.mp3'],
  'search also matches the title of an item using the file');
select is((select jsonb_array_length(used_in) from public.admin_audio_files('needle')), 3,
  'each file lists every lesson and track using it');
select is((select used_in->0->>'title' from public.admin_audio_files('needle')), 'Draft audio',
  'used_in gives each item''s title');
select is((select uploader_name from public.admin_audio_files('Evening')), 'Assistant 0016', 'the uploader is named');
select is((select count(*)::int from public.admin_audio_files(null, null, null, 1000)),
  least((select count(*)::int from public.audio_files), 100), 'a page is never longer than 100 rows');

-- ---------- The owner -------------------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($sql$ update public.lessons set audio_file_id = '00000000-0000-4000-c000-000000000002'
  where id = '00000000-0000-4000-b000-000000000041' $sql$, 'the owner changes the file of a live lesson');
select lives_ok($sql$ update public.lessons set audio_file_id = null where id = '00000000-0000-4000-b000-000000000043' $sql$,
  'a file can be taken off a draft');

-- ---------- What the rows hold now (as the database owner) -------------------------------------------------------
reset role;
select is((select array[r2_key, mime, size_bytes::text] from public.lessons where id = '00000000-0000-4000-b000-000000000041'),
  array['test/f2-0016.m4a', 'audio/mp4', '2222'], 'r2_key, mime and size follow the file');
select is((select array[coalesce(r2_key, 'none'), coalesce(mime, 'none')] from public.lessons where id = '00000000-0000-4000-b000-000000000043'),
  array['none', 'none'], 'taking the file off clears the key');
select is((select count(*)::int from public.audio_tracks where audio_file_id = '00000000-0000-4000-c000-000000000001'), 1,
  'the same file is also used by a track');
select is((select f.original_name from public.lessons l join public.audio_files f on f.id = l.audio_file_id
  where l.id = '00000000-0000-4000-b000-000000000044'), 'Legacy.mp3', 'a key written directly is linked to a file named from its ticket');
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select object_key from public.playback_key('lesson', '00000000-0000-4000-b000-000000000041')), 'test/f2-0016.m4a',
  'a visitor''s preview plays the lesson''s new file');
select is((select allowed from public.playback_key('audio', '00000000-0000-4000-b000-000000000011')), true,
  'a published track with a file is playable');

select ok(exists (select 1 from private.schema_migrations where version = '0016'), 'migration 0016 is recorded');

select * from finish(true);
rollback;
