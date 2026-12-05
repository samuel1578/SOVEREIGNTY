-- ============================================================================================================
-- 0004_rls.down.sql — undoes 0004_rls.sql.
-- Run    : in the SQL Editor, before 0003_indexes_triggers.down.sql. Rollbacks run newest first.
-- Re-run : safe (if exists).
-- After it, every public table still has RLS on and no policy: the Data API reads and writes nothing.
-- ============================================================================================================
drop view if exists public.lessons_public;
drop function if exists public.admin_lessons();
drop function if exists public.admin_audio_tracks();
drop function if exists public.lesson_transcript(uuid);
drop function if exists public.set_role(uuid, public.app_role);
drop function if exists private.set_role(uuid, public.app_role);

do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' and tablename in
    ('profiles','audio_categories','audio_tracks','tiers','tier_prices','course_modules','lessons','purchases',
     'entitlements','lesson_progress','pages','site_settings','contact_messages') loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end
$$;

drop trigger if exists trg_10_guard on public.audio_categories;
drop trigger if exists trg_10_guard on public.audio_tracks;
drop trigger if exists trg_10_guard on public.course_modules;
drop trigger if exists trg_10_guard on public.lessons;
drop trigger if exists trg_10_guard on public.profiles;
drop function if exists private.guard_content();
drop function if exists private.guard_profile();

drop function if exists private.can_play_lesson(uuid);
drop function if exists private.lesson_visible(uuid);
drop function if exists private.module_visible(uuid);
drop function if exists private.tier_visible(uuid);
drop function if exists private.can(text);
drop function if exists private.has_entitlement(uuid);
drop function if exists private.is_owner();
drop function if exists private.is_staff();
drop function if exists private."current_role"();

-- Back to the Supabase default grants that existed before 0004 (RLS, still on, denies everything).
grant all on public.profiles, public.audio_categories, public.audio_tracks, public.tiers, public.tier_prices,
  public.course_modules, public.lessons, public.purchases, public.entitlements, public.lesson_progress,
  public.site_settings, public.contact_messages to anon, authenticated;
-- public.pages exists only on a database built before Sprint 5.5b, or after 0006 was rolled back.
do $$
begin
  if to_regclass('public.pages') is not null then
    grant all on public.pages to anon, authenticated;
  end if;
end
$$;

delete from private.schema_migrations where version = '0004';
