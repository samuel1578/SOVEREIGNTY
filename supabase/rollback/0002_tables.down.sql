-- ============================================================================================================
-- 0002_tables.down.sql — undoes 0002_tables.sql. DESTROYS ALL DATA in these tables. DEV project only.
-- Run    : after 0003_indexes_triggers.down.sql, before 0001_enums.down.sql.
-- Re-run : safe (if exists).
-- ============================================================================================================
drop table if exists public.contact_messages;
drop table if exists public.site_settings;
drop table if exists public.pages;
drop table if exists public.lesson_progress;
drop table if exists public.entitlements;
drop table if exists public.purchases;
drop table if exists public.lessons;
drop table if exists public.course_modules;
alter table if exists public.tiers drop constraint if exists tiers_active_price_id_fkey;
drop table if exists public.tier_prices;
drop table if exists public.tiers;
drop table if exists public.audio_tracks;
drop table if exists public.audio_categories;
drop table if exists public.profiles;
drop table if exists private.rate_limits;
drop table if exists private.audit_log;
drop table if exists private.stripe_events;

delete from private.schema_migrations where version = '0002';
