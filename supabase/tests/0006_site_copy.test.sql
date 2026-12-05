-- ============================================================================================================
-- supabase/tests/0006_site_copy.test.sql
-- Migration 0006: site copy, drafts, publishing and history (PLAN.md Sprint 5.5b, D39).
-- Proves:
--   anon and members read published values only (no drafts, authors, versions or history); members can't write;
--   staff save drafts, and a draft saved over a version that changed since is refused (RT409); an assistant can't
--   publish and the owner can; every publish writes one revision per changed key and only changed keys; publishing
--   doesn't make an open draft stale; a restore creates a draft and doesn't go live; discarding resets drafts to
--   what is published; history can't be changed; the key format, page list and length cap hold; public.pages is gone.
-- Run   : in the SQL Editor of the DEV project, after migrations 0000–0006 (0007 and 0008 are not needed; the seed is
--         optional). Self-contained; everything it creates is rolled back. "All pass" = the run ends with no error.
--         A failure raises "N test(s) failed" (finish(true)); see supabase/tests/README.md.
-- ============================================================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(53);

-- ---------- Fixture (as the database owner; everything is rolled back) -----------------------------------------
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-a000-000000000001', 'rts-test-owner@example.test',     'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000002', 'rts-test-assistant@example.test', 'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a000-000000000003', 'rts-test-member@example.test',    'authenticated', 'authenticated', '{}');
update public.profiles set role = 'owner'     where id = '00000000-0000-4000-a000-000000000001';
update public.profiles set role = 'assistant' where id = '00000000-0000-4000-a000-000000000002';
-- Only this run's rows are on the test pages (rolled back), so counts are exact.
delete from public.site_copy where page in ('home', 'about');
insert into public.site_copy (key, page, draft_value, published_value) values
  ('home.welcome', 'home', 'Published welcome', 'Published welcome'),
  ('home.closing', 'home', 'Same', 'Same'),
  ('about.body',   'about', 'About draft', null);

-- ---------- Structure and grants ------------------------------------------------------------------------------
select ok(to_regclass('public.site_copy') is not null and to_regclass('public.site_copy_revisions') is not null,
  'site_copy and site_copy_revisions exist');
select ok(to_regclass('public.pages') is null, 'public.pages is gone (D39)');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname in ('site_copy', 'site_copy_revisions') and c.relrowsecurity), 2, 'RLS is on for both tables');
select ok(not has_function_privilege('anon', 'public.save_copy_draft(text, text, text, timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.admin_site_copy(text)', 'execute')
  and not has_function_privilege('anon', 'public.publish_page(text)', 'execute')
  and not has_function_privilege('anon', 'public.discard_page(text)', 'execute')
  and not has_function_privilege('anon', 'public.restore_revision(bigint)', 'execute'), 'anon can call none of the 0006 functions');
select ok(has_column_privilege('anon', 'public.site_copy', 'published_value', 'select')
  and not has_column_privilege('anon', 'public.site_copy', 'draft_value', 'select')
  and not has_column_privilege('authenticated', 'public.site_copy', 'draft_value', 'select')
  and not has_column_privilege('authenticated', 'public.site_copy', 'updated_by', 'select')
  and not has_column_privilege('authenticated', 'public.site_copy', 'updated_at', 'select'),
  'the Data API roles may select key, page and published_value only');
select ok(not has_table_privilege('authenticated', 'public.site_copy', 'insert')
  and not has_table_privilege('authenticated', 'public.site_copy', 'update')
  and not has_table_privilege('authenticated', 'public.site_copy', 'delete')
  and not has_table_privilege('authenticated', 'public.site_copy_revisions', 'insert')
  and not has_table_privilege('authenticated', 'public.site_copy_revisions', 'update')
  and not has_table_privilege('authenticated', 'public.site_copy_revisions', 'delete')
  and not has_table_privilege('anon', 'public.site_copy_revisions', 'select'),
  'nobody writes the tables directly, and anon has no history');
select throws_ok($sql$ insert into public.site_copy (key, page) values ('Home welcome', 'home') $sql$, '23514', null,
  'the key format is checked');
select throws_ok($sql$ insert into public.site_copy (key, page) values ('admin.messages.heading', 'admin') $sql$, '23514', null,
  'admin text has no page to be stored on');
select throws_ok($sql$ insert into public.site_copy (key, page, draft_value) values ('home.capTest', 'home', repeat('x', 50001)) $sql$,
  '23514', null, 'the hard length cap holds');

-- ---------- Anon ----------------------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select is((select string_agg(key || '=' || coalesce(published_value, '(default)'), ', ' order by key) from public.site_copy where page = 'home'),
  'home.closing=Same, home.welcome=Published welcome', 'anon reads published values');
select is((select published_value from public.site_copy where key = 'about.body'), null, 'an unpublished key reads as null (the code default)');
select throws_ok($sql$ select draft_value from public.site_copy $sql$, '42501', null, 'anon cannot read drafts');
select throws_ok($sql$ select id from public.site_copy_revisions $sql$, '42501', null, 'anon cannot read the history');
select throws_ok($sql$ select public.save_copy_draft('home.welcome', 'home', 'x', null) $sql$, '42501', null, 'anon cannot save a draft');

-- ---------- A member ------------------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000003', 'role', 'authenticated')::text, true);
set local role authenticated;
select is((select published_value from public.site_copy where key = 'home.welcome'), 'Published welcome', 'a member reads published values');
select throws_ok($sql$ select draft_value from public.site_copy $sql$, '42501', null, 'a member cannot read drafts');
select throws_ok($sql$ select * from public.admin_site_copy('home') $sql$, '42501', null, 'a member cannot read drafts through the staff function');
select throws_ok($sql$ select public.save_copy_draft('home.welcome', 'home', 'member text', null) $sql$, '42501', null, 'a member cannot save a draft');
select throws_ok($sql$ insert into public.site_copy (key, page, draft_value) values ('home.listen.body', 'home', 'x') $sql$, '42501', null,
  'a member cannot insert copy directly');
select throws_ok($sql$ update public.site_copy set published_value = 'x' where key = 'home.welcome' $sql$, '42501', null,
  'a member cannot update copy directly');
select throws_ok($sql$ select public.publish_page('home') $sql$, '42501', null, 'a member cannot publish');
select is((select count(*)::int from public.site_copy_revisions), 0, 'a member sees no history');

-- ---------- The assistant: drafts yes, publishing no -----------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
select ok(public.save_copy_draft('home.philosophy.heading', 'home', 'A new heading', null) is not null,
  'the assistant saves a draft of a key with no row yet');
select throws_ok($sql$ select public.save_copy_draft('home.philosophy.heading', 'home', 'Again, as if new', null) $sql$, 'RT409', null,
  'saving "as new" over a row someone created since is refused');
select throws_ok($sql$ select public.save_copy_draft('home.welcome', 'home', 'Stale', '2000-01-01 00:00:00+00') $sql$, 'RT409', null,
  'a draft saved over a version that changed since is refused');
select set_config('test.v1', (select updated_at::text from public.admin_site_copy('home') where key = 'home.welcome'), true);
select set_config('test.v2', public.save_copy_draft('home.welcome', 'home', 'Assistant welcome', current_setting('test.v1')::timestamptz)::text, true);
select ok(current_setting('test.v2')::timestamptz > current_setting('test.v1')::timestamptz, 'a save over the loaded version works and returns the new version');
select throws_ok($sql$ select public.save_copy_draft('home.welcome', 'home', 'Old screen', current_setting('test.v1')::timestamptz) $sql$, 'RT409', null,
  'the screen that loaded before that save is refused');
select throws_ok($sql$ select public.save_copy_draft('home.welcome', 'about', 'Moved', current_setting('test.v2')::timestamptz) $sql$, 'RT409', null,
  'a key cannot be saved on another page');
select throws_ok($sql$ select public.save_copy_draft('home.welcome', 'admin', 'x', null) $sql$, '22023', null, 'an unknown page is refused');
select is((select updated_by from public.admin_site_copy('home') where key = 'home.welcome'), '00000000-0000-4000-a000-000000000002'::uuid,
  'the database records who saved the draft');
select is((select count(*)::int from public.admin_site_copy('home')), 3, 'the assistant reads the page''s drafts');
select throws_ok($sql$ select public.publish_page('home') $sql$, '42501', null, 'an assistant cannot publish');
select throws_ok($sql$ update public.site_copy set published_value = 'x' where key = 'home.welcome' $sql$, '42501', null,
  'an assistant cannot write a published value directly');

reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select is((select published_value from public.site_copy where key = 'home.welcome'), 'Published welcome', 'the assistant''s draft is not public');

-- ---------- The owner publishes -------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select results_eq($sql$ select k from public.publish_page('home') k order by 1 $sql$,
  array['home.philosophy.heading', 'home.welcome'], 'the owner publishes the page''s changed keys only');
select is((select count(*)::int from public.site_copy_revisions where page = 'home' and published_by = '00000000-0000-4000-a000-000000000001'),
  2, 'the publish wrote one revision per changed key');
select is((select updated_at from public.admin_site_copy('home') where key = 'home.welcome'), current_setting('test.v2')::timestamptz,
  'publishing does not change the draft''s version');
select is((select count(*)::int from public.publish_page('home')), 0, 'publishing again with no changes publishes nothing');
select is((select count(*)::int from public.site_copy_revisions where page = 'home' and published_by = '00000000-0000-4000-a000-000000000001'), 2, '… and writes no revision');
select throws_ok($sql$ select public.publish_page('nowhere') $sql$, '22023', null, 'an unknown page is refused');
-- Publishing a draft that is null (back to the code default) records it too.
select set_config('test.v3', public.save_copy_draft('home.closing', 'home', null,
  (select updated_at from public.admin_site_copy('home') where key = 'home.closing'))::text, true);
select results_eq($sql$ select k from public.publish_page('home') k $sql$, array['home.closing'], 'a key reset to its default is published');
select ok(exists (select 1 from public.site_copy_revisions where key = 'home.closing' and value is null and published_by = '00000000-0000-4000-a000-000000000001'), '… and its revision records the reset');

reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select is((select string_agg(key || '=' || coalesce(published_value, '(default)'), ', ' order by key) from public.site_copy where page = 'home'),
  'home.closing=(default), home.philosophy.heading=A new heading, home.welcome=Assistant welcome', 'anon sees what the owner published');

-- ---------- Restore and discard -------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select public.save_copy_draft('home.welcome', 'home', 'Owner welcome', (select updated_at from public.admin_site_copy('home') where key = 'home.welcome'));
select public.publish_page('home');

reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
select ok(public.restore_revision((select min(id) from public.site_copy_revisions where key = 'home.welcome' and published_by = '00000000-0000-4000-a000-000000000001')) is not null,
  'the assistant restores an older revision');
select is((select draft_value || ' / ' || published_value from public.admin_site_copy('home') where key = 'home.welcome'),
  'Assistant welcome / Owner welcome', 'the restore is a draft; the published value is unchanged');
select throws_ok($sql$ select public.restore_revision(-1) $sql$, 'P0002', null, 'restoring a revision that does not exist is refused');
select results_eq($sql$ select k from public.discard_page('home') k $sql$, array['home.welcome'], 'discarding resets the page''s changed drafts');
select is((select count(*)::int from public.admin_site_copy('home') where draft_value is distinct from published_value), 0,
  '… so nothing on the page is unpublished');

reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-000000000003', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($sql$ select public.restore_revision((select 1::bigint)) $sql$, '42501', null, 'a member cannot restore');
select throws_ok($sql$ select public.discard_page('home') $sql$, '42501', null, 'a member cannot discard');

-- ---------- History is append-only, for everyone -------------------------------------------------------------
reset role;
select throws_ok($sql$ update public.site_copy_revisions set value = 'rewritten' $sql$, '42501', null, 'history cannot be rewritten');
select throws_ok($sql$ delete from public.site_copy_revisions $sql$, '42501', null, 'history cannot be deleted');
select ok(exists (select 1 from private.schema_migrations where version = '0006'), 'migration 0006 is recorded');

select * from finish(true);
rollback;
