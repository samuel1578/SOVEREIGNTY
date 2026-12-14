-- ============================================================================================================
-- supabase/tests/0015_activity_keyset.test.sql
-- Migration 0015: keyset pages of the activity log (Admin → Activity).
-- Proves:
--   private.audit_log has an index on (created_at desc, id desc), the order the page reads, and 0003's
--   created_at-only index is gone; admin_activity_page is the owner's alone (42501 for an assistant and a member;
--   anon can't call it); pages come newest first by (created_at, id) with no row repeated or skipped, including
--   rows that share a created_at; a cursor of a time alone means "older than this time"; max_rows is clamped to
--   1–200; 0008's admin_activity is still there.
-- Run   : in the SQL Editor of the DEV project, after migrations 0000-0015 (the seed is optional).
--         Self-contained; everything it creates is rolled back. "All pass" = the run ends with no error. A
--         failure raises "N test(s) failed" (finish(true)); see supabase/tests/README.md.
-- ============================================================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- ---------- Fixture (as the database owner; everything is rolled back) -----------------------------------------
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-a015-000000000001', 'rts-test-owner-0015@example.test',     'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a015-000000000002', 'rts-test-assistant-0015@example.test', 'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a015-000000000003', 'rts-test-member-0015@example.test',    'authenticated', 'authenticated', '{}');
update public.profiles set role = 'owner'     where id = '00000000-0000-4000-a015-000000000001';
update public.profiles set role = 'assistant' where id = '00000000-0000-4000-a015-000000000002';
-- Five rows newer than anything real: three share 10:00 (ids rise in insert order), then 09:00 and 08:00.
insert into private.audit_log (actor, action, table_name, row_id, diff, created_at) values
  (null, 'update', 'rts_test_0015', 'tie-a', '{}', '2099-01-01 10:00:00+00'),
  (null, 'update', 'rts_test_0015', 'tie-b', '{}', '2099-01-01 10:00:00+00'),
  (null, 'update', 'rts_test_0015', 'tie-c', '{}', '2099-01-01 10:00:00+00'),
  (null, 'update', 'rts_test_0015', 'nine',  '{}', '2099-01-01 09:00:00+00'),
  (null, 'update', 'rts_test_0015', 'eight', '{}', '2099-01-01 08:00:00+00');
create temporary table t15 on commit drop as
  select a.id, a.row_id, a.created_at from private.audit_log a where a.table_name = 'rts_test_0015';
grant select on t15 to authenticated;

-- ---------- Schema (as the database owner) ----------------------------------------------------------------------
select ok(exists (select 1 from pg_indexes where schemaname = 'private' and tablename = 'audit_log'
  and indexname = 'audit_log_created_id_idx' and indexdef ~ '\(created_at DESC, id DESC\)'),
  'audit_log has an index on (created_at desc, id desc), the page''s sort');
select ok(not exists (select 1 from pg_indexes where schemaname = 'private' and indexname = 'audit_log_created_idx'),
  '0003''s created_at-only index is gone (the new one covers it)');
select ok(to_regprocedure('public.admin_activity_page(int, timestamptz, bigint)') is not null
  and to_regprocedure('public.admin_activity(int, bigint)') is not null,
  'admin_activity_page exists, and 0008''s admin_activity is still there');
select ok(not has_function_privilege('anon', 'public.admin_activity_page(int, timestamptz, bigint)', 'execute')
  and has_function_privilege('authenticated', 'public.admin_activity_page(int, timestamptz, bigint)', 'execute'),
  'anon cannot call admin_activity_page; signed-in users can (the function checks the owner)');
select ok(exists (select 1 from private.schema_migrations where version = '0015'), 'migration 0015 is recorded');

-- ---------- Member and assistant: refused -----------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a015-000000000003', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($sql$ select * from public.admin_activity_page() $sql$, '42501', 'Only the owner can see the activity log.',
  'a member cannot read the activity log');
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a015-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($sql$ select * from public.admin_activity_page() $sql$, '42501', 'Only the owner can see the activity log.',
  'an assistant cannot read the activity log');

-- ---------- Owner: keyset pages ---------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a015-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select is((select array_agg(row_id order by n) from public.admin_activity_page(2) with ordinality p(id, actor, action, table_name, row_id, fields, created_at, n)),
  array['tie-c', 'tie-b'], 'page 1: newest first; rows sharing a time come by id, highest first');
select is((select array_agg(row_id order by n) from public.admin_activity_page(2,
    '2099-01-01 10:00:00+00', (select id from t15 where row_id = 'tie-b')) with ordinality p(id, actor, action, table_name, row_id, fields, created_at, n)),
  array['tie-a', 'nine'], 'page 2 starts right after the cursor, inside a tie, then moves to older times');
select is((select row_id from public.admin_activity_page(2, '2099-01-01 09:00:00+00', (select id from t15 where row_id = 'nine')) with ordinality p(id, actor, action, table_name, row_id, fields, created_at, n) where n = 1),
  'eight', 'page 3 continues from the cursor');
select is((select array_agg(row_id order by n) from public.admin_activity_page(5) with ordinality p(id, actor, action, table_name, row_id, fields, created_at, n)
    where row_id in (select row_id from t15)),
  array['tie-c', 'tie-b', 'tie-a', 'nine', 'eight'], 'one page of five: the same order, nothing repeated or skipped');
select is((select row_id from public.admin_activity_page(1, '2099-01-01 10:00:00+00', null)),
  'nine', 'a time alone (no id) means older than that time: the whole 10:00 tie is skipped');
select is((select count(*)::int from public.admin_activity_page(5, '2099-01-01 10:00:00+00', (select id from t15 where row_id = 'tie-a'))
    where row_id in ('tie-a', 'tie-b', 'tie-c')), 0, 'the cursor row and the rows before it are not repeated');
select is((select count(*)::int from public.admin_activity_page(0)), 1, 'max_rows below 1 returns one row');
select ok((select count(*) from public.admin_activity_page(100000)) <= 200, 'max_rows is capped at 200');
select is((select count(*)::int from public.admin_activity_page()), least(25, (select count(*)::int from public.admin_activity_page(200))),
  'the default page is 25 rows (or all there are)');

reset role;
select * from finish(true);
rollback;
