-- ============================================================================================================
-- supabase/tests/0004_staff.test.sql
-- Assistant and owner permissions, and the audit log (SRS §17 lines 4, 7-8, D33).
-- Proves:
--   staff write content; an assistant can't change status, prices, tiers, entitlements, settings (except
--   coaching) or team, can't touch live transcripts, and can't delete; the owner can do all of it; the last
--   owner can't be removed; audit rows are written with the actor and never copy transcript text.
-- Run   : in the SQL Editor of the DEV project, after migrations 0000–0004 (the seed is optional). Self-contained;
--         everything it creates is rolled back. "All pass" = the run ends with no error. A failure raises
--         "N test(s) failed" (finish(true)); see supabase/tests/README.md.
-- ============================================================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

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

-- The test owner is the only owner for this run (rolled back), so the last-owner rule can be tested.
update public.profiles set role = 'member' where role = 'owner' and id <> '00000000-0000-4000-a000-000000000001';

-- As an assistant
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($sql$ insert into public.audio_categories (slug, title) values ('rts-test-asst-cat', 'Assistant draft') $sql$, 'an assistant creates a draft category');
select throws_ok($sql$ insert into public.audio_categories (slug, title, status) values ('rts-test-asst-pub', 'x', 'published') $sql$, '42501', null, 'an assistant cannot create published content');
select results_eq($sql$ with u as (update public.lessons set title = 'Edited draft' where id = '00000000-0000-4000-b000-000000000043' returning 1) select count(*)::int from u $sql$, array[1], 'an assistant edits a draft lesson');
select results_eq($sql$ with u as (update public.lessons set title = 'Edited live' where id = '00000000-0000-4000-b000-000000000042' returning 1) select count(*)::int from u $sql$, array[1], 'an assistant edits the copy of a live lesson');
select throws_ok($sql$ update public.lessons set status = 'published' where id = '00000000-0000-4000-b000-000000000043' $sql$, '42501', null, 'an assistant cannot publish');
select throws_ok($sql$ update public.lessons set status = 'draft' where id = '00000000-0000-4000-b000-000000000042' $sql$, '42501', null, 'an assistant cannot unpublish');
select throws_ok($sql$ update public.lessons set is_preview = true where id = '00000000-0000-4000-b000-000000000043' $sql$, '42501', null, 'an assistant cannot make a lesson free');
select throws_ok($sql$ update public.lessons set module_id = '00000000-0000-4000-b000-000000000034' where id = '00000000-0000-4000-b000-000000000042' $sql$, '42501', null, 'an assistant cannot move a live lesson');
select throws_ok($sql$ update public.lessons set transcript_draft_md = 'x' where id = '00000000-0000-4000-b000-000000000042' $sql$, '42501', null, 'an assistant cannot change a live transcript (D27)');
select lives_ok($sql$ update public.lessons set transcript_md = 'approved by assistant', transcript_draft_md = null, transcript_status = 'approved' where id = '00000000-0000-4000-b000-000000000043' $sql$, 'an assistant approves the transcript of an unpublished lesson (D27)');
select throws_ok($sql$ insert into public.tier_prices (tier_id, unit_amount) values ('00000000-0000-4000-b000-000000000021', 9900) $sql$, '42501', null, 'an assistant cannot set prices');
select results_eq($sql$ with u as (update public.tiers set name = 'Renamed' where id = '00000000-0000-4000-b000-000000000021' returning 1) select count(*)::int from u $sql$, array[0], 'an assistant cannot change tiers (D33)');
select throws_ok($sql$ insert into public.entitlements (user_id, tier_id, source, granted_by) values ('00000000-0000-4000-a000-000000000004', '00000000-0000-4000-b000-000000000021', 'manual_grant', '00000000-0000-4000-a000-000000000002') $sql$, '42501', null, 'an assistant cannot grant entitlements');
select results_eq($sql$ with u as (update public.entitlements set revoked_at = now() where user_id = '00000000-0000-4000-a000-000000000003' returning 1) select count(*)::int from u $sql$, array[0], 'an assistant cannot revoke entitlements');
select results_eq($sql$ with u as (update public.site_settings set value = '{}' where key = 'contact' returning 1) select count(*)::int from u $sql$, array[0], 'an assistant cannot change site settings');
select results_eq($sql$ with u as (update public.site_settings set value = '{"intro":"y"}' where key = 'coaching' returning 1) select count(*)::int from u $sql$, array[1], 'an assistant may change the coaching settings');
select throws_ok($sql$ select public.set_role('00000000-0000-4000-a000-000000000004', 'assistant') $sql$, '42501', null, 'an assistant cannot change the team');
select results_eq($sql$ with u as (update public.contact_messages set status = 'read' where id = '00000000-0000-4000-b000-000000000061' returning 1) select count(*)::int from u $sql$, array[1], 'an assistant reads and marks contact messages');
select results_eq($sql$ with u as (delete from public.audio_categories where id = '00000000-0000-4000-b000-000000000002' returning 1) select count(*)::int from u $sql$, array[0], 'an assistant cannot delete content');
-- As the owner
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($sql$ update public.lessons set status = 'published' where id = '00000000-0000-4000-b000-000000000043' $sql$, 'the owner publishes');
select lives_ok($sql$ update public.lessons set is_preview = true where id = '00000000-0000-4000-b000-000000000042' $sql$, 'the owner makes a lesson free');
select lives_ok($sql$ update public.lessons set transcript_md = 'owner edit' where id = '00000000-0000-4000-b000-000000000042' $sql$, 'the owner changes a live transcript');
select lives_ok($sql$ insert into public.tier_prices (tier_id, unit_amount, is_active, created_by) values ('00000000-0000-4000-b000-000000000021', 9900, true, '00000000-0000-4000-a000-000000000001') $sql$, 'the owner sets a price');
select lives_ok($sql$ insert into public.entitlements (user_id, tier_id, source, granted_by) values ('00000000-0000-4000-a000-000000000004', '00000000-0000-4000-b000-000000000021', 'manual_grant', '00000000-0000-4000-a000-000000000001') $sql$, 'the owner grants access');
select results_eq($sql$ with u as (update public.site_settings set value = '{"email":"new@example.test"}' where key = 'contact' returning 1) select count(*)::int from u $sql$, array[1], 'the owner changes site settings');
select lives_ok($sql$ select public.set_role('00000000-0000-4000-a000-000000000004', 'assistant') $sql$, 'the owner changes a role');
select throws_ok($sql$ select public.set_role('00000000-0000-4000-a000-000000000001', 'member') $sql$, '42501', null, 'the last owner cannot be removed');
-- Audit rows (as the database owner)
reset role;
select ok(exists (select 1 from private.audit_log where table_name = 'lessons' and actor = '00000000-0000-4000-a000-000000000001' and row_id = ('00000000-0000-4000-b000-000000000043')::text and diff ? 'status'), 'the owner''s publish is audited with the actor');
select ok(exists (select 1 from private.audit_log where table_name = 'tier_prices' and actor = '00000000-0000-4000-a000-000000000001' and action = 'insert'), 'a price change is audited');
select ok(exists (select 1 from private.audit_log where table_name = 'entitlements' and actor = '00000000-0000-4000-a000-000000000001' and action = 'insert'), 'a manual grant is audited');
select ok(exists (select 1 from private.audit_log where table_name = 'profiles' and actor = '00000000-0000-4000-a000-000000000001' and row_id = ('00000000-0000-4000-a000-000000000004')::text and diff->'role'->>'new' = 'assistant'), 'a role change is audited');
select ok(exists (select 1 from private.audit_log where table_name = 'lessons' and actor = '00000000-0000-4000-a000-000000000001' and row_id = ('00000000-0000-4000-b000-000000000042')::text and diff->>'transcript_md' = '[changed]'), 'transcript text is never copied into the audit log');

select * from finish(true);
rollback;
