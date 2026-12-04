-- ============================================================================================================
-- supabase/tests/0002_visibility.test.sql
-- What visitors, members and staff can read (SRS §17 lines 1-3).
-- Proves:
--   anon sees published content only (F-18); anon and members without entitlement can't read r2_key or paid
--   transcripts; entitled members can; archived tiers stay with their owners (D26); only staff read draft
--   transcripts.
-- Run   : in the SQL Editor of the DEV project, after migrations 0000–0004 (the seed is optional). Self-contained;
--         everything it creates is rolled back. "All pass" = the run ends with no error. A failure raises
--         "N test(s) failed" (finish(true)); see supabase/tests/README.md.
-- ============================================================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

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

-- As a visitor (anon)
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select results_eq($sql$ select id from public.audio_categories where id in ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-b000-000000000002') $sql$, array['00000000-0000-4000-b000-000000000001'::uuid], 'anon sees published categories only');
select results_eq($sql$ select id from public.audio_tracks where id in ('00000000-0000-4000-b000-000000000011', '00000000-0000-4000-b000-000000000012') $sql$, array['00000000-0000-4000-b000-000000000011'::uuid], 'anon sees published tracks only');
select results_eq($sql$ select id from public.tiers where id in ('00000000-0000-4000-b000-000000000021', '00000000-0000-4000-b000-000000000022', '00000000-0000-4000-b000-000000000023') $sql$, array['00000000-0000-4000-b000-000000000021'::uuid], 'anon sees published tiers only (no draft, no archived)');
select results_eq($sql$ select id from public.course_modules where id in ('00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000032', '00000000-0000-4000-b000-000000000033') $sql$, array['00000000-0000-4000-b000-000000000031'::uuid], 'anon sees published modules of visible tiers only');
select results_eq($sql$ select id from public.lessons_public where id in ('00000000-0000-4000-b000-000000000041', '00000000-0000-4000-b000-000000000042', '00000000-0000-4000-b000-000000000043', '00000000-0000-4000-b000-000000000044', '00000000-0000-4000-b000-000000000045') order by slug $sql$, array['00000000-0000-4000-b000-000000000042'::uuid, '00000000-0000-4000-b000-000000000041'::uuid], 'anon sees the outline of visible lessons only (F-18)');
select results_eq($sql$ select slug from public.pages where slug in ('home', 'about') $sql$, array['home'], 'anon sees published pages only');
select throws_ok($sql$ select r2_key from public.lessons $sql$, '42501', null, 'anon cannot read lessons.r2_key');
select throws_ok($sql$ select transcript_md from public.lessons $sql$, '42501', null, 'anon cannot read lesson transcripts from the table');
select throws_ok($sql$ select transcript_draft_md from public.audio_tracks $sql$, '42501', null, 'anon cannot read draft audio transcripts');
select is(public.lesson_transcript('00000000-0000-4000-b000-000000000041'), 'preview transcript', 'anon reads the transcript of a preview lesson');
select is(public.lesson_transcript('00000000-0000-4000-b000-000000000042'), null, 'anon cannot read the transcript of a paid lesson');
select throws_ok($sql$ select * from public.admin_lessons() $sql$, '42501', null, 'anon cannot read admin rows');
select throws_ok($sql$ select * from public.profiles $sql$, '42501', null, 'anon cannot read profiles');
select throws_ok($sql$ select * from public.contact_messages $sql$, '42501', null, 'anon cannot read contact messages');
select throws_ok($sql$ insert into public.contact_messages (name, email, topic, message) values ('A', 'a@example.test', 'Coaching', 'long enough message') $sql$, '42501', null, 'anon cannot insert contact messages through the Data API');
-- As a member with no entitlement
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000004', 'role', 'authenticated')::text, true);
set local role authenticated;
select is(public.lesson_transcript('00000000-0000-4000-b000-000000000042'), null, 'a member without entitlement cannot read a paid transcript');
select throws_ok($sql$ select r2_key from public.lessons $sql$, '42501', null, 'members cannot read lessons.r2_key');
select is((select count(*)::int from public.tiers where id = '00000000-0000-4000-b000-000000000023'), 0, 'an archived tier is hidden from members who do not own it');
-- As a member who owns the published and the archived tier
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000003', 'role', 'authenticated')::text, true);
set local role authenticated;
select is(public.lesson_transcript('00000000-0000-4000-b000-000000000042'), 'paid transcript', 'an entitled member reads the paid transcript');
select is((select count(*)::int from public.tiers where id = '00000000-0000-4000-b000-000000000023'), 1, 'an owner of an archived tier still sees it (D26)');
select is((select count(*)::int from public.lessons_public where id = '00000000-0000-4000-b000-000000000045'), 1, 'and its published lessons (D26)');
select is((select count(*)::int from public.tiers where id = '00000000-0000-4000-b000-000000000022'), 0, 'draft tiers are hidden from members');
select is((select count(*)::int from public.lessons_public where id in ('00000000-0000-4000-b000-000000000043', '00000000-0000-4000-b000-000000000044')), 0, 'draft lessons and lessons in draft modules are hidden from members');
select throws_ok($sql$ select * from public.admin_lessons() $sql$, '42501', null, 'members cannot read admin rows (draft transcripts)');
-- As an assistant
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
select is((select transcript_draft_md from public.admin_lessons() where id = '00000000-0000-4000-b000-000000000042'), 'paid draft', 'staff read draft transcripts');
select is((select count(*)::int from public.lessons_public where id in ('00000000-0000-4000-b000-000000000043', '00000000-0000-4000-b000-000000000044')), 2, 'staff see draft lessons in the admin');

select * from finish(true);
rollback;
