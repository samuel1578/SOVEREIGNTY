-- ============================================================================================================
-- 0000_migration_log.down.sql — undoes 0000_migration_log.sql. Run last, after every other rollback.
-- Re-run : safe (if exists). Fails on purpose if anything else is still in the private schema.
-- ============================================================================================================
drop table if exists private.schema_migrations;
alter default privileges in schema private grant execute on functions to public;
drop schema if exists private;
