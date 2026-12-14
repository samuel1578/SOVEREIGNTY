-- ============================================================================================================
-- supabase/tests/0013_cache_invalidation.test.sql
-- Migration 0013: database-driven cache invalidation (PLAN.md "Cache invalidation", D50).
-- Proves:
--   private.notify_revalidate() exists, runs as its owner with an empty search_path, and is not executable by anon or
--   authenticated;
--   every allowlisted table has trg_95_revalidate, AFTER INSERT OR UPDATE OR DELETE, FOR EACH STATEMENT, calling it,
--   and no other table has it;
--   pg_net is installed;
--   a write on a watched table succeeds (with or without the Vault secrets: the function never fails a write);
--   the migration is recorded.
-- Run   : in the SQL Editor of the DEV project, after migrations 0000-0006 and 0013 (the seed is optional).
--         Self-contained; everything it creates is rolled back, and pg_net sends nothing for a rolled-back
--         transaction. "All pass" = the run ends with no error. A failure raises "N test(s) failed" (finish(true));
--         see supabase/tests/README.md.
-- ============================================================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- ---------- The function -----------------------------------------------------------------------------------------
select ok(to_regprocedure('private.notify_revalidate()') is not null, 'notify_revalidate exists');
select ok((select prosecdef and proconfig @> array['search_path=""'] from pg_proc
  where oid = 'private.notify_revalidate()'::regprocedure), 'notify_revalidate runs as its owner with an empty search_path');
select ok(not has_function_privilege('anon', 'private.notify_revalidate()', 'execute'),
  'anon may not execute notify_revalidate');
select ok(not has_function_privilege('authenticated', 'private.notify_revalidate()', 'execute'),
  'authenticated may not execute notify_revalidate');

-- ---------- The triggers -----------------------------------------------------------------------------------------
-- tgtype 28 = INSERT (4) | DELETE (8) | UPDATE (16), with neither ROW (1) nor BEFORE (2): after, for each statement.
create temporary table rts_watched (name text) on commit drop;
insert into rts_watched values ('tiers'), ('tier_prices'), ('course_modules'), ('lessons'), ('audio_categories'),
  ('audio_tracks'), ('site_copy');

select ok(exists (
  select 1 from pg_trigger g
  where g.tgrelid = ('public.' || w.name)::regclass and g.tgname = 'trg_95_revalidate' and not g.tgisinternal
    and g.tgtype = 28 and g.tgfoid = 'private.notify_revalidate()'::regprocedure),
  format('%s: after insert, update or delete, for each statement, calls notify_revalidate', w.name))
from rts_watched w order by w.name;

-- 0014 adds image_slots to the watched tables (D53); this file also runs before 0014 is applied.
select is((select array_agg(c.relname::text order by c.relname) from pg_trigger g join pg_class c on c.oid = g.tgrelid
            where g.tgname = 'trg_95_revalidate'),
  (select array_agg(n order by n) from (select name from rts_watched
     union all select 'image_slots' where to_regclass('public.image_slots') is not null) t(n)),
  'only the seven watched tables (and image_slots, once 0014 is applied) have the trigger');

-- ---------- pg_net and a write -------------------------------------------------------------------------------------
select ok(to_regprocedure('net.http_post(text, jsonb, jsonb, jsonb, integer)') is not null, 'pg_net is installed');
select lives_ok($sql$
  insert into public.tiers (id, slug, name, theme_key, status) values
    ('00000000-0000-4000-b000-000000000013', 'rts-test-tier-0013', 'Tier', 'brown', 'draft');
  update public.tiers set name = 'Tier 0013' where id = '00000000-0000-4000-b000-000000000013';
  delete from public.tiers where id = '00000000-0000-4000-b000-000000000013';
$sql$, 'a write on a watched table succeeds');

select is((select count(*)::int from private.schema_migrations where version = '0013'), 1,
  'the migration is recorded');

select * from finish(true);
rollback;
