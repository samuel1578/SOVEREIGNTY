-- ============================================================================================================
-- supabase/tests/0001_schema.test.sql
-- Structure, checks and triggers.
-- Proves:
--   all tables exist with RLS on; private tables closed to the API roles; helpers are security definer, stable,
--   search_path ''; no MFA helper or aal check (D33); migrations recorded; currency, amount, mime, topic checks;
--   unique (tier_id, slug) (R-01); lesson tier follows its module; published_at set once; new users are members
--   with their sign-up answers (AUTH-02); status changes are audited.
-- Run   : in the SQL Editor of the DEV project, after migrations 0000–0004 (the seed is optional). Self-contained;
--         everything it creates is rolled back. "All pass" = the run ends with no error. A failure raises
--         "N test(s) failed" (finish(true)); see supabase/tests/README.md.
-- ============================================================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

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

-- Structure
select is((select count(*)::int from pg_tables where schemaname = 'public' and tablename = any(array['profiles','audio_categories','audio_tracks','tiers','tier_prices','course_modules','lessons','purchases','entitlements','lesson_progress','pages','site_settings','contact_messages'])), 13, 'every SRS §7 table and contact_messages exist');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 0, 'RLS is on for every public table');
select ok(not has_table_privilege('anon', 'private.audit_log', 'select') and not has_table_privilege('authenticated', 'private.audit_log', 'select') and not has_table_privilege('authenticated', 'private.stripe_events', 'select') and not has_table_privilege('authenticated', 'private.rate_limits', 'insert') and not has_table_privilege('anon', 'private.schema_migrations', 'select'), 'private tables are closed to the Data API roles');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname in ('current_role','is_staff','is_owner','has_entitlement','can') and p.prosecdef and p.provolatile = 's' and p.proconfig @> array['search_path=""']), 5, 'helpers are security definer, stable, search_path empty');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('private','public') and p.proname ilike '%mfa%'), 0, 'no MFA helpers (D33)');
select is((select count(*)::int from pg_proc p where p.prosrc ilike '%aal%' and p.pronamespace in (select oid from pg_namespace where nspname in ('private','public'))), 0, 'no function checks aal (D33)');
select results_eq('select version from private.schema_migrations where version <= ''0004'' order by version', array['0000','0001','0002','0003','0004'], 'migrations 0000-0004 are recorded');
-- Checks
select throws_ok($sql$ insert into public.tier_prices (tier_id, currency, unit_amount) values ('00000000-0000-4000-b000-000000000021', 'usd', 100) $sql$, '23514', null, 'tier_prices.currency must be gbp');
select throws_ok($sql$ insert into public.tier_prices (tier_id, unit_amount) values ('00000000-0000-4000-b000-000000000021', 0) $sql$, '23514', null, 'tier_prices.unit_amount must be > 0');
select throws_ok($sql$ update public.lessons set mime = 'audio/wav' where id = '00000000-0000-4000-b000-000000000041' $sql$, '23514', null, 'audio mime allow-list');
select throws_ok($sql$ insert into public.lessons (module_id, tier_id, slug, title) values ('00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021', 'preview', 'Same slug') $sql$, '23505', null, 'unique (tier_id, slug) on lessons (R-01)');
select throws_ok($sql$ insert into public.contact_messages (name, email, topic, message) values ('A', 'a@example.test', 'Spam', 'long enough message') $sql$, '23514', null, 'contact topic allow-list');
-- Triggers
insert into public.lessons (id, module_id, tier_id, slug, title) values ('00000000-0000-4000-b000-000000000049', '00000000-0000-4000-b000-000000000033', '00000000-0000-4000-b000-000000000021', 'tier-follows-module', 'Wrong tier given');
select is((select tier_id from public.lessons where id = '00000000-0000-4000-b000-000000000049'), '00000000-0000-4000-b000-000000000023', 'a lesson''s tier follows its module');
update public.lessons set status = 'published' where id = '00000000-0000-4000-b000-000000000043';
select isnt((select published_at from public.lessons where id = '00000000-0000-4000-b000-000000000043'), null, 'published_at is set on first publish');
-- now() is fixed inside a transaction, so pin the first publish date to the past before republishing.
update public.lessons set published_at = '2020-01-01T00:00:00Z' where id = '00000000-0000-4000-b000-000000000043';
update public.lessons set status = 'draft' where id = '00000000-0000-4000-b000-000000000043';
update public.lessons set status = 'published' where id = '00000000-0000-4000-b000-000000000043';
select is((select published_at from public.lessons where id = '00000000-0000-4000-b000-000000000043'), '2020-01-01T00:00:00Z'::timestamptz, 'published_at keeps the first publish date');
insert into auth.users (id, email, aud, role, raw_user_meta_data) values ('00000000-0000-4000-a000-000000000005', 'rts-test-new@example.test', 'authenticated', 'authenticated', '{"role":"owner","preferred_name":"  Sam  ","brought_you":"Quiet mornings","marketing":true}');
select is((select role::text from public.profiles where id = '00000000-0000-4000-a000-000000000005'), 'member', 'a new user is a member, whatever the metadata says (AUTH-02)');
select is((select preferred_name || '|' || brought_you || '|' || marketing::text from public.profiles where id = '00000000-0000-4000-a000-000000000005'), 'Sam|Quiet mornings|true', 'sign-up answers are copied to the profile');
select ok(exists (select 1 from private.audit_log where table_name = 'lessons' and row_id = ('00000000-0000-4000-b000-000000000043')::text and diff ? 'status'), 'a status change is audited');

select * from finish(true);
rollback;
