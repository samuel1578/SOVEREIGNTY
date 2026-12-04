-- ============================================================================================================
-- 0001_enums.down.sql — undoes 0001_enums.sql.
-- Run    : after 0002_tables.down.sql, before 0000_migration_log.down.sql.
-- Re-run : safe (if exists).
-- The citext extension is left installed: other Supabase features may use it, and keeping it is harmless.
-- ============================================================================================================
drop type if exists public.message_status;
drop type if exists public.purchase_status;
drop type if exists public.entitlement_src;
drop type if exists public.content_status;
drop type if exists public.transcript_status;
drop type if exists public.app_role;

delete from private.schema_migrations where version = '0001';
