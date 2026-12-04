-- ============================================================================================================
-- supabase/tests/0003_members.test.sql
-- What a member can and cant do (SRS §17 lines 5-6, and "a member cant write content").
-- Proves:
--   a member reads only their own purchases, progress and profile; can't change their role or call set_role;
--   can't write content, grant access or insert purchases; progress only for lessons they may play (F-14).
-- Run   : in the SQL Editor of the DEV project, after migrations 0000–0004 (the seed is optional). Self-contained;
--         everything it creates is rolled back. "All pass" = the run ends with no error. A failure raises
--         "N test(s) failed" (finish(true)); see supabase/tests/README.md.
-- ============================================================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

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

insert into public.lesson_progress (user_id, lesson_id, position_seconds) values
  ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-b000-000000000042', 30), ('00000000-0000-4000-a000-000000000004', '00000000-0000-4000-b000-000000000041', 10);

reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000003', 'role', 'authenticated')::text, true);
set local role authenticated;
select results_eq($sql$ select id from public.purchases where id in ('00000000-0000-4000-b000-000000000051', '00000000-0000-4000-b000-000000000052') $sql$, array['00000000-0000-4000-b000-000000000051'::uuid], 'a member reads only their own purchases');
select results_eq($sql$ select user_id from public.lesson_progress where user_id in ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000004') $sql$, array['00000000-0000-4000-a000-000000000003'::uuid], 'a member reads only their own progress');
select results_eq($sql$ with u as (update public.profiles set preferred_name = 'Sam' where id = '00000000-0000-4000-a000-000000000003' returning preferred_name) select preferred_name from u $sql$, array['Sam'], 'a member updates their own profile');
select throws_ok($sql$ update public.profiles set role = 'owner' where id = '00000000-0000-4000-a000-000000000003' $sql$, '42501', null, 'a member cannot change their own role');
select is((select count(*)::int from public.profiles where id = '00000000-0000-4000-a000-000000000004'), 0, 'a member cannot read another member''s profile');
select throws_ok($sql$ select public.set_role('00000000-0000-4000-a000-000000000003', 'owner') $sql$, '42501', null, 'a member cannot call set_role');
select throws_ok($sql$ insert into public.audio_categories (slug, title) values ('rts-test-member-cat', 'x') $sql$, '42501', null, 'a member cannot write content');
select results_eq($sql$ with u as (update public.lessons set title = 'Hacked' where id = '00000000-0000-4000-b000-000000000041' returning 1) select count(*)::int from u $sql$, array[0], 'a member cannot update a lesson');
select is((select count(*)::int from public.contact_messages), 0, 'a member cannot read contact messages');
select throws_ok($sql$ insert into public.entitlements (user_id, tier_id, source, granted_by) values ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-b000-000000000022', 'manual_grant', '00000000-0000-4000-a000-000000000003') $sql$, '42501', null, 'a member cannot grant themselves access');
select throws_ok($sql$ insert into public.purchases (user_id, tier_id, stripe_checkout_session_id, amount_subtotal, amount_total) values ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-b000-000000000022', 'cs_fake', 0, 0) $sql$, '42501', null, 'a member cannot insert purchases');
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000004', 'role', 'authenticated')::text, true);
set local role authenticated;
select is((select count(*)::int from public.entitlements where user_id = '00000000-0000-4000-a000-000000000003'), 0, 'a member cannot read others'' entitlements');
select throws_ok($sql$ insert into public.lesson_progress (user_id, lesson_id, position_seconds) values ('00000000-0000-4000-a000-000000000004', '00000000-0000-4000-b000-000000000044', 5) $sql$, '42501', null, 'progress for a lesson that is not visible is refused (F-14)');
select lives_ok($sql$ update public.lesson_progress set position_seconds = 20 where user_id = '00000000-0000-4000-a000-000000000004' and lesson_id = '00000000-0000-4000-b000-000000000041' $sql$, 'a member saves progress on a preview lesson');
select throws_ok($sql$ insert into public.lesson_progress (user_id, lesson_id, position_seconds) values ('00000000-0000-4000-a000-000000000004', '00000000-0000-4000-b000-000000000042', 5) $sql$, '42501', null, 'progress for a paid lesson the member does not own is refused (F-14)');
select throws_ok($sql$ insert into public.lesson_progress (user_id, lesson_id, position_seconds) values ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-b000-000000000041', 5) $sql$, '42501', null, 'a member cannot write another member''s progress');

select * from finish(true);
rollback;
