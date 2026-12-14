-- ============================================================================================================
-- rollback/0015_activity_keyset.down.sql - undoes 0015_activity_keyset.sql.
-- Re-run  : safe (if exists, if not exists).
-- Warning: the app's Activity page calls admin_activity_page; deploy the app version before 0015 first.
-- ============================================================================================================

drop function if exists public.admin_activity_page(int, timestamptz, bigint);
create index if not exists audit_log_created_idx on private.audit_log (created_at desc);
drop index if exists private.audit_log_created_id_idx;

delete from private.schema_migrations where version = '0015';
