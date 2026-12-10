-- ============================================================================================================
-- rollback/0013_cache_invalidation.down.sql - undoes 0013_cache_invalidation.sql.
-- Re-run  : safe (if exists).
-- Warning: SQL and dashboard edits no longer expire the app's cache; they show within the `content` lifetime (1 h,
--          at most 1 day) or after `pnpm cache:refresh`. The pg_net and pgcrypto extensions and the Vault secrets are
--          left in place (other features may use them); delete the secrets by hand if they are no longer wanted:
--            delete from vault.secrets where name in ('rts_revalidate_url', 'rts_revalidate_secret');
-- ============================================================================================================

do $$
declare t text;
begin
  foreach t in array array['tiers', 'tier_prices', 'course_modules', 'lessons', 'audio_categories', 'audio_tracks', 'site_copy'] loop
    execute format('drop trigger if exists trg_95_revalidate on public.%I', t);
  end loop;
end
$$;

drop function if exists private.notify_revalidate();

delete from private.schema_migrations where version = '0013';
