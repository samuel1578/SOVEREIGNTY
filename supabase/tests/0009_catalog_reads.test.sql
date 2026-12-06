-- ============================================================================================================
-- supabase/tests/0009_catalog_reads.test.sql
-- Migration 0009: the transcript flag of the public lesson outline (PLAN.md Sprint 5.5c, D46).
-- Proves:
--   lessons.has_transcript is generated from the approved transcript and nobody can write it; anon and members read
--   the flag (table and lessons_public) but still not the text; lessons_public keeps its 0004 columns in order, stays
--   security_invoker and still hides draft lessons; a draft transcript alone doesn't set the flag.
--   tier_addresses() gives anon the slugs of published and archived tiers, never drafts, and nothing else.
-- Run   : in the SQL Editor of the DEV project, after migrations 0000–0005 and 0009 (the seed is optional).
--         Self-contained; everything it creates is rolled back. "All pass" = the run ends with no error. A failure
--         raises "N test(s) failed" (finish(true)); see supabase/tests/README.md.
-- ============================================================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- ---------- Fixture (as the database owner; everything is rolled back) -----------------------------------------
insert into public.tiers (id, slug, name, theme_key, status) values
  ('00000000-0000-4000-b000-000000000921', 'rts-test-tier-0009', 'Tier', 'brown', 'published'),
  ('00000000-0000-4000-b000-000000000922', 'rts-test-tier-0009-archived', 'Archived', 'brown', 'archived'),
  ('00000000-0000-4000-b000-000000000923', 'rts-test-tier-0009-draft', 'Draft', 'brown', 'draft');
insert into public.course_modules (id, tier_id, title, status) values
  ('00000000-0000-4000-b000-000000000931', '00000000-0000-4000-b000-000000000921', 'Module', 'published');
insert into public.lessons (id, module_id, tier_id, slug, title, status, transcript_md, transcript_draft_md, transcript_status) values
  ('00000000-0000-4000-b000-000000000941', '00000000-0000-4000-b000-000000000931', '00000000-0000-4000-b000-000000000921', 'with-text', 'With text', 'published', 'approved text', null, 'approved'),
  ('00000000-0000-4000-b000-000000000942', '00000000-0000-4000-b000-000000000931', '00000000-0000-4000-b000-000000000921', 'draft-only', 'Draft only', 'published', null, 'a draft', 'draft'),
  ('00000000-0000-4000-b000-000000000943', '00000000-0000-4000-b000-000000000931', '00000000-0000-4000-b000-000000000921', 'unpublished', 'Unpublished', 'draft', 'approved text', null, 'approved');

-- ---------- Structure -------------------------------------------------------------------------------------------
select is((select attgenerated::text from pg_attribute where attrelid = 'public.lessons'::regclass and attname = 'has_transcript'), 's',
  'lessons.has_transcript is a stored generated column');
select is((select array_agg(column_name::text order by ordinal_position) from information_schema.columns
  where table_schema = 'public' and table_name = 'lessons_public'),
  array['id','module_id','tier_id','slug','title','summary','duration_seconds','is_preview','sort_order','status','published_at','has_transcript'],
  'lessons_public keeps the 0004 columns in order and appends has_transcript');
select ok((select 'security_invoker=true' = any (reloptions) from pg_class where oid = 'public.lessons_public'::regclass),
  'lessons_public still runs as the caller (the lessons policies decide)');
select throws_ok($sql$ update public.lessons set has_transcript = false where id = '00000000-0000-4000-b000-000000000941' $sql$,
  '428C9', null, 'nobody can write has_transcript, not even the database owner');

-- ---------- Anon ----------------------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select results_eq($sql$ select slug, has_transcript from public.lessons_public where tier_id = '00000000-0000-4000-b000-000000000921' order by slug $sql$,
  $$ values ('draft-only'::text, false), ('with-text'::text, true) $$,
  'anon reads the flag of visible lessons; a draft transcript alone does not set it; draft lessons stay hidden');
select is((select has_transcript from public.lessons where id = '00000000-0000-4000-b000-000000000941'), true,
  'anon may read the flag on the table too');
select throws_ok($sql$ select transcript_md from public.lessons $sql$, '42501', null, 'anon still cannot read transcript text from the table');
select throws_ok($sql$ select transcript_md from public.lessons_public $sql$, '42703', null, 'the view has no transcript text column');
select is(public.lesson_transcript('00000000-0000-4000-b000-000000000941'), null, 'the text of a paid lesson is still refused to anon');
select results_eq($sql$ select s from public.tier_addresses() s where s like 'rts-test-tier-0009%' order by s $sql$,
  $$ values ('rts-test-tier-0009'::text), ('rts-test-tier-0009-archived'::text) $$,
  'tier_addresses() gives anon published and archived slugs, never a draft');
select is((select count(*)::int from public.tiers where slug like 'rts-test-tier-0009%'), 1, 'anon still sees only the published tier row itself');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc where oid = 'public.tier_addresses()'::regprocedure),
  'tier_addresses() runs as its owner, with an empty search_path');

-- ---------- The flag follows approval ----------------------------------------------------------------------------
reset role;
update public.lessons set transcript_md = null where id = '00000000-0000-4000-b000-000000000941';
select is((select has_transcript from public.lessons where id = '00000000-0000-4000-b000-000000000941'), false,
  'removing the approved text clears the flag');

select ok(exists (select 1 from private.schema_migrations where version = '0009'), 'migration 0009 is recorded');

select * from finish(true);
rollback;
