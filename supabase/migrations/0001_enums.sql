-- ============================================================================================================
-- 0001_enums.sql
-- Purpose : the citext extension and the enum types of SRS §7, plus message_status (D14).
-- Requires: 0000_migration_log.sql
-- Re-run  : safe (each type is created only if it doesn't exist).
-- Rollback: supabase/rollback/0001_enums.down.sql
-- ============================================================================================================

create extension if not exists citext with schema extensions;

do $$
begin
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typname = 'app_role') then
    create type public.app_role as enum ('member', 'assistant', 'owner');
  end if;
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typname = 'transcript_status') then
    create type public.transcript_status as enum ('none', 'processing', 'draft', 'approved', 'failed');
  end if;
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typname = 'content_status') then
    create type public.content_status as enum ('draft', 'published', 'archived');
  end if;
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typname = 'entitlement_src') then
    create type public.entitlement_src as enum ('purchase', 'manual_grant');
  end if;
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typname = 'purchase_status') then
    create type public.purchase_status as enum ('pending', 'paid', 'disputed', 'reversed');
  end if;
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typname = 'message_status') then
    create type public.message_status as enum ('new', 'read', 'archived');
  end if;
end
$$;

insert into private.schema_migrations (version) values ('0001') on conflict (version) do nothing;
