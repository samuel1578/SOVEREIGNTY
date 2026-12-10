-- ============================================================================================================
-- 0013_cache_invalidation.sql
-- Purpose : database-driven cache invalidation (PLAN.md "Cache invalidation", D50).
--           An edit made outside the admin (SQL editor, Table editor, a script) never reached the app's cache tags, so
--           the public pages kept the old content until a restart. After this migration every write statement on a
--           cached table asks the app to expire that table's tags:
--           1. private.notify_revalidate(): a statement-level trigger function. It reads the endpoint URL and the
--              shared secret from Vault, builds {"tables":[<table>],"ts":<epoch seconds>}, signs the exact text that
--              is sent with HMAC-SHA256 (hex) and queues a POST with pg_net (5 s timeout). The app maps the table to
--              tags with its own allowlist (lib/revalidate.ts); no tag name ever comes from here.
--           2. trg_95_revalidate: after insert/update/delete, for each statement, on every allowlisted table:
--              tiers, tier_prices, course_modules, lessons, audio_categories, audio_tracks, site_copy.
--           A write never fails because of this: a missing secret, a missing extension or any other error returns
--           silently. pg_net queues the request in the writer's transaction and sends it only after commit, so a
--           rolled-back write sends nothing. Delivery is best effort; the app's `content` cache profile (1 h
--           revalidate, 1 day expiry) bounds how long a missed request can leave content stale.
-- Requires: 0000-0006 (the tables above; site_copy is 0006). pg_net and pgcrypto (both available on Supabase).
-- Re-run  : safe (if not exists, create or replace, drop trigger if exists before create).
-- Rollback: supabase/rollback/0013_cache_invalidation.down.sql
-- D45     : 0000-0012 are not edited; this file changes them forward.
--
-- One-off setup per environment, in the SQL editor, AFTER this migration (placeholders only; never commit values):
--   select vault.create_secret('https://<site host>/api/revalidate', 'rts_revalidate_url');
--   select vault.create_secret('<REVALIDATE_SECRET of that environment>', 'rts_revalidate_secret');
-- To change one later:
--   select vault.update_secret((select id from vault.secrets where name = 'rts_revalidate_url'), '<new value>');
-- DEV: Supabase cannot reach http://localhost, so leave DEV's Vault secrets unset (the triggers then do nothing) and
-- run `pnpm cache:refresh` after an SQL edit, or point rts_revalidate_url at a public tunnel to your machine.
-- Check what was sent:  select id, status_code, error_msg, created from net._http_response order by created desc limit 20;
-- ============================================================================================================

create extension if not exists pg_net;
create extension if not exists pgcrypto with schema extensions;

-- ---------- 1. The trigger function -----------------------------------------------------------------------------
-- Security definer: the writer (an admin's session, the dashboard, a script) may not read Vault or call pg_net. The
-- body is built as jsonb and signed as jsonb::text, because net.http_post sends exactly body::text.
create or replace function private.notify_revalidate()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  target  text;
  secret  text;
  payload jsonb;
begin
  begin
    select decrypted_secret into target from vault.decrypted_secrets where name = 'rts_revalidate_url' limit 1;
    select decrypted_secret into secret from vault.decrypted_secrets where name = 'rts_revalidate_secret' limit 1;
    if target is null or target = '' or secret is null or secret = '' then
      return null;
    end if;
    payload := jsonb_build_object('tables', jsonb_build_array(tg_table_name), 'ts', floor(extract(epoch from now()))::bigint);
    perform net.http_post(
      url := target,
      body := payload,
      headers := jsonb_build_object(
        'content-type', 'application/json',
        'x-rts-signature', encode(extensions.hmac(payload::text, secret, 'sha256'), 'hex')),
      timeout_milliseconds := 5000);
  exception when others then
    -- Never fail the write. The bounded cache lifetime catches up.
    return null;
  end;
  return null;
end
$$;
revoke all on function private.notify_revalidate() from public, anon, authenticated;

-- ---------- 2. The triggers -------------------------------------------------------------------------------------
-- The same list as REVALIDATE_TABLES in lib/revalidate.ts (tests/revalidate.test.ts keeps the two in step).
do $$
declare t text;
begin
  foreach t in array array['tiers', 'tier_prices', 'course_modules', 'lessons', 'audio_categories', 'audio_tracks', 'site_copy'] loop
    execute format('drop trigger if exists trg_95_revalidate on public.%I', t);
    execute format('create trigger trg_95_revalidate after insert or update or delete on public.%I '
                   'for each statement execute function private.notify_revalidate()', t);
  end loop;
end
$$;

insert into private.schema_migrations (version) values ('0013') on conflict (version) do nothing;
