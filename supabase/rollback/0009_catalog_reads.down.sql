-- ============================================================================================================
-- rollback/0009_catalog_reads.down.sql — undoes 0009_catalog_reads.sql.
-- Re-run : safe (if exists).
-- No data is lost: has_transcript is generated from transcript_md, which stays.
-- Warning: with mocks off, the public course pages read lessons_public.has_transcript and tier_addresses(), so they
-- fail (an error state with a retry) until 0009 is applied again or the app is rolled back to before Sprint 5.5c.
-- ============================================================================================================

drop function if exists public.tier_addresses();

-- A view can't lose a column through create or replace, so it is recreated as 0004 left it, with its grants.
drop view if exists public.lessons_public;
create view public.lessons_public with (security_invoker = true) as
  select id, module_id, tier_id, slug, title, summary, duration_seconds, is_preview, sort_order, status, published_at
  from public.lessons;
revoke all on public.lessons_public from anon, authenticated;
grant select on public.lessons_public to anon, authenticated;

alter table public.lessons drop column if exists has_transcript;

delete from private.schema_migrations where version = '0009';
