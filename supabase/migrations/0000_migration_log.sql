-- ============================================================================================================
-- 0000_migration_log.sql
-- Purpose : creates the `private` schema and private.schema_migrations, the record of which files have run.
-- Requires: nothing. Run first, on an empty DEV project, in the Supabase SQL Editor.
-- Re-run  : safe (if not exists / on conflict do nothing).
-- Rollback: supabase/rollback/0000_migration_log.down.sql
-- PLAN.md Sprint 5.2; docs/DECISIONS.md D34 (migrations are applied by hand, no Docker).
-- ============================================================================================================

create schema if not exists private;
comment on schema private is 'Not exposed through the Data API. Tables here are reached only by security-definer functions and the service role.';

-- The Data API never reads private tables. Policies call private helper functions, so the API roles keep USAGE on the
-- schema and EXECUTE on the helpers granted one by one (0004); nothing else.
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;
alter default privileges in schema private revoke all on tables from public, anon, authenticated;
alter default privileges in schema private revoke execute on functions from public, anon, authenticated;

create table if not exists private.schema_migrations (
  version    text primary key,
  applied_at timestamptz not null default now()
);
revoke all on private.schema_migrations from public, anon, authenticated;

insert into private.schema_migrations (version) values ('0000') on conflict (version) do nothing;
