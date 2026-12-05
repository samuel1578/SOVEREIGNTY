-- ============================================================================================================
-- supabase/tests/0008_cms.test.sql
-- Migration 0008: admin saves (PLAN.md Sprint 5.5a, D41, D42).
-- Proves:
--   an assistant saves content but can't change status, tiers, prices, settings (except coaching) or the team, and
--   can't end sessions or read the activity log; the owner can do each of these; the last owner is protected;
--   settings saves merge keys (R-04); approval approves the stored draft and refuses a stale version (R-05); a
--   reorder renumbers one list and a refused reorder changes nothing; removing someone from the team demotes them
--   and ends their sessions (F-15); activity rows hold no email or name; read_by is stamped by the database; anon
--   can call none of the new functions.
-- Run   : in the SQL Editor of the DEV project, after migrations 0000–0005, 0007 and 0008 (the seed is optional).
--         Self-contained; everything it creates is rolled back. "All pass" = the run ends with no error. A failure
--         raises "N test(s) failed" (finish(true)); see supabase/tests/README.md.
-- ============================================================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(50);

-- ---------- Fixture (as the database owner; everything is rolled back) -----------------------------------------
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-a000-000000000001', 'rts-test-owner@example.test',      'authenticated', 'authenticated', '{"full_name":"Test Owner Name"}'),
  ('00000000-0000-4000-a000-000000000002', 'rts-test-assistant@example.test',  'authenticated', 'authenticated', '{"full_name":"Test Assistant Name"}'),
  ('00000000-0000-4000-a000-000000000003', 'rts-test-member@example.test',     'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000004', 'rts-test-assistant2@example.test', 'authenticated', 'authenticated', '{}');
update public.profiles set role = 'owner'     where id = '00000000-0000-4000-a000-000000000001';
update public.profiles set role = 'assistant' where id in ('00000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000004');
-- The test owner is the only owner for this run (rolled back), so the last-owner rule can be tested.
update public.profiles set role = 'member' where role = 'owner' and id <> '00000000-0000-4000-a000-000000000001';
insert into auth.sessions (id, user_id, created_at, updated_at) values
  ('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-a000-000000000002', now(), now()),
  ('00000000-0000-4000-c000-000000000012', '00000000-0000-4000-a000-000000000002', now(), now()),
  ('00000000-0000-4000-c000-000000000004', '00000000-0000-4000-a000-000000000004', now(), now());
insert into private.staff_devices (user_id, fingerprint) values ('00000000-0000-4000-a000-000000000002', repeat('e', 64));

insert into public.audio_categories (id, slug, title, status) values
  ('00000000-0000-4000-b000-000000000001', 'rts-test-cat', 'Category', 'published');
insert into public.tiers (id, slug, name, theme_key, status) values
  ('00000000-0000-4000-b000-000000000021', 'rts-test-tier', 'Tier', 'brown', 'draft');
insert into public.course_modules (id, tier_id, title, status, sort_order) values
  ('00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021', 'Module one', 'draft', 0),
  ('00000000-0000-4000-b000-000000000032', '00000000-0000-4000-b000-000000000021', 'Module two', 'published', 1);
insert into public.lessons (id, module_id, tier_id, slug, title, status, sort_order, transcript_md, transcript_draft_md, transcript_status) values
  ('00000000-0000-4000-b000-000000000041', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021', 'one',   'Lesson one',   'draft', 0, null, 'draft to approve', 'draft'),
  ('00000000-0000-4000-b000-000000000042', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021', 'two',   'Lesson two',   'draft', 1, null, null, 'none'),
  ('00000000-0000-4000-b000-000000000043', '00000000-0000-4000-b000-000000000031', '00000000-0000-4000-b000-000000000021', 'three', 'Lesson three', 'draft', 2, null, null, 'none'),
  ('00000000-0000-4000-b000-000000000044', '00000000-0000-4000-b000-000000000032', '00000000-0000-4000-b000-000000000021', 'live',  'Live lesson',  'published', 0, 'approved text', 'new live draft', 'draft');
insert into public.contact_messages (id, name, email, topic, message) values
  ('00000000-0000-4000-b000-000000000061', 'Test Visitor', 'visitor@example.test', 'General question', 'A test message, long enough.');
insert into public.site_settings (key, value) values
  ('contact', '{"email":"test@example.test"}'), ('coaching', '{"introMd":"kept"}')
  on conflict (key) do update set value = excluded.value;

-- ---------- Grants ----------------------------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.reorder_content(text, uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.set_tier_price(uuid, int)', 'execute')
  and not has_function_privilege('anon', 'public.merge_site_setting(text, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.approve_transcript(text, uuid, timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.end_sessions(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.remove_staff(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.admin_activity(int, bigint)', 'execute'), 'anon can call none of the 0008 functions');

-- ---------- A member ------------------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000003', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($sql$ select public.reorder_content('lessons', '00000000-0000-4000-b000-000000000043', '00000000-0000-4000-b000-000000000041') $sql$,
  '42501', null, 'a member cannot reorder');
select throws_ok($sql$ select public.approve_transcript('lessons', '00000000-0000-4000-b000-000000000041', now()) $sql$,
  '42501', null, 'a member cannot approve a transcript');
select throws_ok($sql$ select public.end_sessions('00000000-0000-4000-a000-000000000004') $sql$, '42501', null, 'a member cannot end sessions');

-- ---------- The assistant: content yes ------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($sql$ insert into public.course_modules (id, tier_id, title, sort_order) values
  ('00000000-0000-4000-b000-000000000033', '00000000-0000-4000-b000-000000000021', 'Assistant module', 2) $sql$, 'the assistant adds a module (a draft)');
select lives_ok($sql$ update public.lessons set title = 'Lesson one, edited', summary = 'New summary' where id = '00000000-0000-4000-b000-000000000041' $sql$,
  'the assistant edits a lesson');
select lives_ok($sql$ update public.audio_categories set title = 'Category, edited' where id = '00000000-0000-4000-b000-000000000001' $sql$,
  'the assistant edits a category');

-- ---------- The assistant: status, tiers, prices, settings, team, sessions, activity no ----------------------
select throws_ok($sql$ update public.lessons set status = 'published' where id = '00000000-0000-4000-b000-000000000042' $sql$,
  '42501', null, 'the assistant cannot publish a lesson (database refusal)');
select throws_ok($sql$ update public.course_modules set status = 'published' where id = '00000000-0000-4000-b000-000000000031' $sql$,
  '42501', null, 'the assistant cannot publish a module');
select is((select count(*)::int from (select 1 from public.tiers where id = '00000000-0000-4000-b000-000000000021') x), 1, 'the assistant can read the draft tier');
with u as (update public.tiers set status = 'published', name = 'Changed' where id = '00000000-0000-4000-b000-000000000021' returning 1)
select is((select count(*)::int from u), 0, 'the assistant cannot change a tier (no row is updated)');
select throws_ok($sql$ select public.set_tier_price('00000000-0000-4000-b000-000000000021', 4900) $sql$, '42501', null, 'the assistant cannot set a price');
select throws_ok($sql$ select public.merge_site_setting('contact', '{"email":"x@example.test"}') $sql$, '42501', null,
  'the assistant cannot change site settings');
select lives_ok($sql$ select public.merge_site_setting('coaching', '{"calLink":"https://cal.com/x"}') $sql$, 'the assistant saves coaching settings');
select throws_ok($sql$ select public.set_role('00000000-0000-4000-a000-000000000004', 'member') $sql$, '42501', null, 'the assistant cannot change roles');
select throws_ok($sql$ select public.remove_staff('00000000-0000-4000-a000-000000000004') $sql$, '42501', null, 'the assistant cannot remove anyone from the team');
select throws_ok($sql$ select public.end_sessions('00000000-0000-4000-a000-000000000004') $sql$, '42501', null, 'the assistant cannot end sessions');
select throws_ok($sql$ select * from public.admin_activity() $sql$, '42501', null, 'the assistant cannot read the activity log');

-- ---------- Approval by version (R-05) ----------------------------------------------------------------------
select throws_ok($sql$ select public.approve_transcript('lessons', '00000000-0000-4000-b000-000000000041', '2000-01-01 00:00:00+00') $sql$,
  'RT409', null, 'approval with a stale version is refused');
select throws_ok($sql$ select public.approve_transcript('lessons', '00000000-0000-4000-b000-000000000041', null) $sql$,
  'RT409', null, 'approval without a version is refused');
select lives_ok($sql$ select public.approve_transcript('lessons', '00000000-0000-4000-b000-000000000041',
  (select updated_at from public.lessons where id = '00000000-0000-4000-b000-000000000041')) $sql$,
  'the assistant approves the stored draft of an unpublished lesson at its current version');
select throws_ok($sql$ select public.approve_transcript('lessons', '00000000-0000-4000-b000-000000000044',
  (select updated_at from public.lessons where id = '00000000-0000-4000-b000-000000000044')) $sql$,
  '42501', null, 'the assistant cannot approve the transcript of a live lesson');

-- ---------- Reorder (one transaction) -----------------------------------------------------------------------
select lives_ok($sql$ select public.reorder_content('lessons', '00000000-0000-4000-b000-000000000043', '00000000-0000-4000-b000-000000000041') $sql$,
  'the assistant moves lesson three to the top');
select is((select array_agg(slug order by sort_order) from public.lessons where module_id = '00000000-0000-4000-b000-000000000031'),
  array['three', 'one', 'two'], 'the module''s lessons are renumbered in their new order');
select is((select array_agg(sort_order order by sort_order) from public.lessons where module_id = '00000000-0000-4000-b000-000000000031'),
  array[0, 1, 2], 'the order is 0..n-1 with no gaps or duplicates');
select throws_ok($sql$ select public.reorder_content('lessons', '00000000-0000-4000-b000-000000000041', '00000000-0000-4000-b000-000000000044') $sql$,
  'P0002', null, 'a move into another module is refused');
select is((select array_agg(slug order by sort_order) from public.lessons where module_id = '00000000-0000-4000-b000-000000000031'),
  array['three', 'one', 'two'], 'a refused reorder changes nothing');

-- ---------- Contact messages: read_by is stamped ------------------------------------------------------------
select lives_ok($sql$ update public.contact_messages set status = 'read', read_by = '00000000-0000-4000-a000-000000000001'
  where id = '00000000-0000-4000-b000-000000000061' $sql$, 'the assistant marks a message read');

-- ---------- The owner ------------------------------------------------------------------------------------------
reset role;
select is((select read_by from public.contact_messages where id = '00000000-0000-4000-b000-000000000061'),
  '00000000-0000-4000-a000-000000000002'::uuid, 'read_by is the person who changed the status, not what the client sent');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($sql$ update public.lessons set status = 'published' where id = '00000000-0000-4000-b000-000000000041' $sql$, 'the owner publishes a lesson');
select lives_ok($sql$ update public.tiers set status = 'published' where id = '00000000-0000-4000-b000-000000000021' $sql$, 'the owner publishes a tier');
select lives_ok($sql$ select public.set_tier_price('00000000-0000-4000-b000-000000000021', 4900) $sql$, 'the owner sets a price');
select lives_ok($sql$ select public.set_tier_price('00000000-0000-4000-b000-000000000021', 5900) $sql$, 'the owner changes the price');
select is((select array_agg(unit_amount::text || ':' || is_active::text order by unit_amount) from public.tier_prices where tier_id = '00000000-0000-4000-b000-000000000021'),
  array['4900:false', '5900:true'], 'the old price is kept inactive, the new one is the only active price');
select is((select p.unit_amount from public.tiers t join public.tier_prices p on p.id = t.active_price_id where t.id = '00000000-0000-4000-b000-000000000021'),
  5900, 'the tier points at the active price');
select lives_ok($sql$ select public.merge_site_setting('contact', '{"phone":"0100"}') $sql$, 'the owner saves one site setting');
select is((select value from public.site_settings where key = 'contact'), '{"email":"test@example.test","phone":"0100"}'::jsonb,
  'R-04: saving one key keeps the others');
select is((select value->>'introMd' from public.site_settings where key = 'coaching'), 'kept', 'R-04: the assistant''s coaching save kept the other keys');
select lives_ok($sql$ select public.approve_transcript('lessons', '00000000-0000-4000-b000-000000000044',
  (select updated_at from public.lessons where id = '00000000-0000-4000-b000-000000000044')) $sql$, 'the owner approves the transcript of a live lesson');
reset role;
select is((select transcript_md || '|' || coalesce(transcript_draft_md, '-') || '|' || transcript_status::text from public.lessons where id = '00000000-0000-4000-b000-000000000044'),
  'new live draft|-|approved', 'the stored draft became the approved text');

-- ---------- Team: removal ends sessions; the last owner stays -----------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($sql$ select public.remove_staff('00000000-0000-4000-a000-000000000002') $sql$, 'the owner removes the assistant from the team');
select is(public.end_sessions('00000000-0000-4000-a000-000000000004'), 1, 'the owner ends another assistant''s sessions');
select throws_ok($sql$ select public.end_sessions('00000000-0000-4000-a000-000000000001') $sql$, '42501', null, 'the owner cannot end her own sessions here');
select throws_ok($sql$ select public.remove_staff('00000000-0000-4000-a000-000000000001') $sql$, '42501', null, 'the owner cannot remove herself');
select throws_ok($sql$ select public.set_role('00000000-0000-4000-a000-000000000001', 'member') $sql$, '42501', null, 'the last owner cannot be demoted');
reset role;
select is((select role::text from public.profiles where id = '00000000-0000-4000-a000-000000000002')
  || ':' || (select count(*) from auth.sessions where user_id = '00000000-0000-4000-a000-000000000002')
  || ':' || (select count(*) from private.staff_devices where user_id = '00000000-0000-4000-a000-000000000002'),
  'member:0:0', 'the removed assistant is a member with no sessions and no recorded devices');

-- ---------- Activity -----------------------------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select ok((select count(*) from public.admin_activity(5)) = 5, 'the owner reads the activity log, a page at a time');
select ok(not exists (select 1 from public.admin_activity(200) a
  where a::text ~* '(@|Test Owner Name|Test Assistant Name|Test Visitor|approved text|draft to approve)'),
  'activity rows hold no email, name or transcript text');
select ok((select max(id) from public.admin_activity(5, (select min(id) from public.admin_activity(5))))
  < (select min(id) from public.admin_activity(5)), 'the next page starts below the last id seen');

reset role;
select ok(exists (select 1 from private.schema_migrations where version = '0008'), 'migration 0008 is recorded');

select * from finish(true);
rollback;
