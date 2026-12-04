-- ============================================================================================================
-- supabase/tests/0005_followups.test.sql
-- Migration 0005: user_role rename, audio category visibility, shared rate limits.
-- Proves:
--   private."current_role"() is gone and nothing calls it; user_role() answers from profiles; a published track in a
--   draft category is hidden from anon and members; rate_limit_hit is service_role only, counts per key in one row,
--   refuses past max, rejects bad arguments, deletes expired rows and keeps running longer windows.
-- Run   : in the SQL Editor of the DEV project, after migrations 0000–0005 (the seed is optional). Self-contained;
--         everything it creates is rolled back. "All pass" = the run ends with no error. A failure raises
--         "N test(s) failed" (finish(true)); see supabase/tests/README.md.
-- ============================================================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- ---------- Fixture (as the database owner; everything is rolled back) -----------------------------------------
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-a000-000000000001',  'rts-test-owner@example.test',     'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000002',   'rts-test-assistant@example.test', 'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000003', 'rts-test-member@example.test',    'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000004',  'rts-test-other@example.test',     'authenticated', 'authenticated', '{}');
update public.profiles set role = 'owner'     where id = '00000000-0000-4000-a000-000000000001';
update public.profiles set role = 'assistant' where id = '00000000-0000-4000-a000-000000000002';

insert into public.audio_categories (id, slug, title, status) values
  ('00000000-0000-4000-b000-000000000001', 'rts-test-cat-pub', 'Published category', 'published'),
  ('00000000-0000-4000-b000-000000000002', 'rts-test-cat-draft', 'Draft category', 'draft');
insert into public.audio_tracks (id, category_id, slug, title, status, transcript_md, transcript_draft_md, transcript_status, r2_key, mime) values
  ('00000000-0000-4000-b000-000000000011', '00000000-0000-4000-b000-000000000001', 'rts-test-trk-pub', 'Published track', 'published', 'track approved', 'track draft', 'draft', 'test/trk-pub.mp3', 'audio/mpeg'),
  ('00000000-0000-4000-b000-000000000012', '00000000-0000-4000-b000-000000000001', 'rts-test-trk-draft', 'Draft track', 'draft', null, 'draft only', 'draft', null, null);
insert into public.tiers (id, slug, name, theme_key, status) values
  ('00000000-0000-4000-b000-000000000021', 'rts-test-tier-pub', 'Published tier', 'brown', 'published'),
  ('00000000-0000-4000-b000-000000000022', 'rts-test-tier-draft', 'Draft tier', 'white', 'draft'),
  ('00000000-0000-4000-b000-000000000023', 'rts-test-tier-arch', 'Archived tier', 'blue', 'archived');
insert into public.course_modules (id, tier_id, title, status) values
  ('00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021', 'Published module', 'published'),
  ('00000000-0000-4000-b000-000000000034', '00000000-0000-4000-b000-000000000021', 'Second published module', 'published'),
  ('00000000-0000-4000-b000-000000000032', '00000000-0000-4000-b000-000000000021', 'Draft module', 'draft'),
  ('00000000-0000-4000-b000-000000000033', '00000000-0000-4000-b000-000000000023', 'Module of archived tier', 'published');
insert into public.lessons (id, module_id, tier_id, slug, title, status, is_preview, transcript_md, transcript_draft_md, transcript_status, r2_key, mime) values
  ('00000000-0000-4000-b000-000000000041', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021', 'preview', 'Preview lesson', 'published', true, 'preview transcript', null, 'approved', 'test/preview.mp3', 'audio/mpeg'),
  ('00000000-0000-4000-b000-000000000042', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021', 'paid', 'Paid lesson', 'published', false, 'paid transcript', 'paid draft', 'draft', 'test/paid.mp3', 'audio/mpeg'),
  ('00000000-0000-4000-b000-000000000043', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021', 'draft', 'Draft lesson', 'draft', false, null, 'draft text', 'draft', null, null),
  ('00000000-0000-4000-b000-000000000044', '00000000-0000-4000-b000-000000000032', '00000000-0000-4000-b000-000000000021', 'in-draft-module', 'Lesson in a draft module', 'published', false, null, null, 'none', null, null),
  ('00000000-0000-4000-b000-000000000045', '00000000-0000-4000-b000-000000000033', '00000000-0000-4000-b000-000000000023', 'archived', 'Lesson of an archived tier', 'published', false, 'archived transcript', null, 'approved', null, null);
insert into public.purchases (id, user_id, tier_id, stripe_checkout_session_id, amount_subtotal, amount_total, status) values
  ('00000000-0000-4000-b000-000000000051', '00000000-0000-4000-a000-000000000003', '00000000-0000-4000-b000-000000000021', 'cs_test_rts_member', 4900, 4900, 'paid'),
  ('00000000-0000-4000-b000-000000000052', '00000000-0000-4000-a000-000000000004', '00000000-0000-4000-b000-000000000022', 'cs_test_rts_other', 4900, 4900, 'paid');
insert into public.entitlements (user_id, tier_id, source, purchase_id, granted_by) values
  ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-b000-000000000021', 'purchase', '00000000-0000-4000-b000-000000000051', null),
  ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-b000-000000000023', 'manual_grant', null, '00000000-0000-4000-a000-000000000001');
insert into public.contact_messages (id, name, email, topic, message) values
  ('00000000-0000-4000-b000-000000000061', 'Test Visitor', 'visitor@example.test', 'General question', 'A test message, long enough.');
insert into public.pages (slug, title, status) values ('home', 'Home', 'published'), ('about', 'About', 'draft')
  on conflict (slug) do update set status = excluded.status;
insert into public.site_settings (key, value) values ('contact', '{"email":"test@example.test"}'), ('coaching', '{"intro":"x"}')
  on conflict (key) do nothing;

-- A published track inside a draft category.
insert into public.audio_tracks (id, category_id, slug, title, status) values
  ('00000000-0000-4000-b000-000000000013', '00000000-0000-4000-b000-000000000002', 'rts-test-trk-dcat', 'Published track, draft category', 'published');
-- Rate-limit rows: one long expired, one of a longer window still running.
insert into private.rate_limits (key, window_start, count, expires_at) values
  ('rts-test-expired', '2000-01-01T00:00:00Z', 5, '2000-01-01T00:01:00Z'),
  ('rts-test-running', now() - interval '10 minutes', 1, now() + interval '50 minutes');

-- 1. user_role replaces "current_role"
select ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'current_role'), 'private."current_role"() is gone');
select ok(exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname = 'user_role' and p.prosecdef and p.proconfig @> array['search_path=""']), 'private.user_role() is security definer with an empty search_path');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.prosrc ilike '%current_role%') + (select count(*)::int from pg_policies where schemaname = 'public' and (qual ilike '%current_role%' or with_check ilike '%current_role%')), 0, 'no private function or policy still calls current_role');
select ok(exists (select 1 from private.schema_migrations where version = '0005'), 'migration 0005 is recorded');
-- 2. Audio: track and category both published
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select results_eq($sql$ select id from public.audio_tracks where id in ('00000000-0000-4000-b000-000000000011', '00000000-0000-4000-b000-000000000013') $sql$, array['00000000-0000-4000-b000-000000000011'::uuid], 'anon: a published track in a draft category is hidden');
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000004', 'role', 'authenticated')::text, true);
set local role authenticated;
select results_eq($sql$ select id from public.audio_tracks where id in ('00000000-0000-4000-b000-000000000011', '00000000-0000-4000-b000-000000000013') $sql$, array['00000000-0000-4000-b000-000000000011'::uuid], 'member: a published track in a draft category is hidden');
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
select is((select count(*)::int from public.audio_tracks where id in ('00000000-0000-4000-b000-000000000011', '00000000-0000-4000-b000-000000000013')), 2, 'staff see both tracks');
select is(private.user_role()::text, 'assistant', 'user_role() reads the role from profiles');
select ok(private.is_staff() and not private.is_owner() and private.can('write_content') and not private.can('edit_live_transcript'), 'is_staff / is_owner / can still answer for an assistant');
-- 3. Rate limits: service_role only
select throws_ok($sql$ select public.rate_limit_hit('rts-test-k1', 2, 60) $sql$, '42501', null, 'a signed-in user cannot call rate_limit_hit');
select throws_ok($sql$ select private.rate_limit_hit('rts-test-k1', 2, 60) $sql$, '42501', null, 'nor the private function');
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok($sql$ select public.rate_limit_hit('rts-test-k1', 2, 60) $sql$, '42501', null, 'anon cannot call rate_limit_hit');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select is(public.rate_limit_hit('rts-test-k1', 2, 60), true, 'service_role: first attempt allowed');
select is(public.rate_limit_hit('rts-test-k1', 2, 60), true, 'second attempt allowed');
select is(public.rate_limit_hit('rts-test-k1', 2, 60), false, 'third attempt refused (max 2)');
select is(public.rate_limit_hit('rts-test-k2', 2, 60), true, 'another key has its own count');
select throws_ok($sql$ select public.rate_limit_hit('rts-test-k1', 2, 0) $sql$, '22023', null, 'invalid arguments are refused');
reset role;
select is((select count from private.rate_limits where key = 'rts-test-k1'), 3, 'every attempt was counted in one row');
select ok(not exists (select 1 from private.rate_limits where key = 'rts-test-expired'), 'expired rows are deleted');
select ok(exists (select 1 from private.rate_limits where key = 'rts-test-running'), 'a longer window that is still running is kept');

select * from finish(true);
rollback;
