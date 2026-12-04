-- ============================================================================================================
-- 0003_indexes_triggers.down.sql — undoes 0003_indexes_triggers.sql.
-- Run    : after 0004_rls.down.sql, before 0002_tables.down.sql.
-- Re-run : safe (if exists).
-- ============================================================================================================
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists private.handle_new_user();

do $$
declare t text;
begin
  foreach t in array array['audio_categories','audio_tracks','tiers','tier_prices','course_modules','lessons','entitlements','pages','site_settings','profiles'] loop
    execute format('drop trigger if exists trg_audit on public.%I', t);
  end loop;
  foreach t in array array['profiles','audio_categories','audio_tracks','tiers','course_modules','lessons','lesson_progress','pages','site_settings'] loop
    execute format('drop trigger if exists trg_90_updated_at on public.%I', t);
  end loop;
end
$$;
drop function if exists private.audit();
drop trigger if exists trg_30_published_at on public.audio_tracks;
drop trigger if exists trg_30_published_at on public.lessons;
drop function if exists private.set_published_at();
drop trigger if exists trg_20_lesson_tier on public.lessons;
drop function if exists private.sync_lesson_tier();
drop function if exists private.set_updated_at();

drop index if exists public.profiles_role_idx;
drop index if exists public.audio_categories_status_idx;
drop index if exists public.audio_tracks_category_status_idx;
drop index if exists public.audio_tracks_approved_by_idx;
drop index if exists public.audio_tracks_created_by_idx;
drop index if exists public.tiers_status_idx;
drop index if exists public.tiers_active_price_idx;
drop index if exists public.tier_prices_tier_idx;
drop index if exists public.tier_prices_created_by_idx;
drop index if exists public.course_modules_tier_status_idx;
drop index if exists public.lessons_module_idx;
drop index if exists public.lessons_tier_status_idx;
drop index if exists public.lessons_approved_by_idx;
drop index if exists public.purchases_user_idx;
drop index if exists public.purchases_tier_idx;
drop index if exists public.entitlements_user_idx;
drop index if exists public.entitlements_tier_idx;
drop index if exists public.entitlements_purchase_idx;
drop index if exists public.entitlements_granted_by_idx;
drop index if exists public.entitlements_active_idx;
drop index if exists public.lesson_progress_lesson_idx;
drop index if exists public.pages_status_idx;
drop index if exists public.pages_updated_by_idx;
drop index if exists public.site_settings_updated_by_idx;
drop index if exists public.contact_messages_status_idx;
drop index if exists public.contact_messages_read_by_idx;
drop index if exists private.audit_log_table_row_idx;
drop index if exists private.audit_log_created_idx;

delete from private.schema_migrations where version = '0003';
