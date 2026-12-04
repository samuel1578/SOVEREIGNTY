-- ============================================================================================================
-- 0003_indexes_triggers.sql
-- Purpose : indexes on every foreign key and RLS predicate column; the updated_at trigger; the lesson tier/module
--           consistency trigger; the published_at trigger; private.audit() and its triggers; the auth.users insert
--           trigger that creates profiles (role 'member', onboarding answers from raw_user_meta_data, AUTH-02).
-- Requires: 0000, 0001, 0002
-- Re-run  : safe (if not exists / create or replace / drop trigger if exists).
-- Rollback: supabase/rollback/0003_indexes_triggers.down.sql
-- BEFORE triggers on one table fire in name order: trg_10_guard (0004) → trg_20_lesson_tier → trg_30_published_at
-- → trg_90_updated_at.
-- ============================================================================================================

-- ---------- Indexes -----------------------------------------------------------------------------------------
create index if not exists profiles_role_idx                 on public.profiles (role);
create index if not exists audio_categories_status_idx       on public.audio_categories (status);
create index if not exists audio_tracks_category_status_idx  on public.audio_tracks (category_id, status);
create index if not exists audio_tracks_approved_by_idx      on public.audio_tracks (transcript_approved_by);
create index if not exists audio_tracks_created_by_idx       on public.audio_tracks (created_by);
create index if not exists tiers_status_idx                  on public.tiers (status);
create index if not exists tiers_active_price_idx            on public.tiers (active_price_id);
create index if not exists tier_prices_tier_idx              on public.tier_prices (tier_id);
create index if not exists tier_prices_created_by_idx        on public.tier_prices (created_by);
create index if not exists course_modules_tier_status_idx    on public.course_modules (tier_id, status);
create index if not exists lessons_module_idx                on public.lessons (module_id);
create index if not exists lessons_tier_status_idx           on public.lessons (tier_id, status);
create index if not exists lessons_approved_by_idx           on public.lessons (transcript_approved_by);
create index if not exists purchases_user_idx                on public.purchases (user_id);
create index if not exists purchases_tier_idx                on public.purchases (tier_id);
create index if not exists entitlements_user_idx             on public.entitlements (user_id);
create index if not exists entitlements_tier_idx             on public.entitlements (tier_id);
create index if not exists entitlements_purchase_idx         on public.entitlements (purchase_id);
create index if not exists entitlements_granted_by_idx       on public.entitlements (granted_by);
create index if not exists entitlements_active_idx           on public.entitlements (user_id, tier_id) where revoked_at is null;
create index if not exists lesson_progress_lesson_idx        on public.lesson_progress (lesson_id);
create index if not exists pages_status_idx                  on public.pages (status);
create index if not exists pages_updated_by_idx              on public.pages (updated_by);
create index if not exists site_settings_updated_by_idx      on public.site_settings (updated_by);
create index if not exists contact_messages_status_idx       on public.contact_messages (status, created_at desc);
create index if not exists contact_messages_read_by_idx      on public.contact_messages (read_by);
create index if not exists audit_log_table_row_idx           on private.audit_log (table_name, row_id);
create index if not exists audit_log_created_idx             on private.audit_log (created_at desc);

-- ---------- updated_at --------------------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles','audio_categories','audio_tracks','tiers','course_modules','lessons','lesson_progress','pages','site_settings'] loop
    execute format('drop trigger if exists trg_90_updated_at on public.%I', t);
    execute format('create trigger trg_90_updated_at before update on public.%I for each row execute function private.set_updated_at()', t);
  end loop;
end
$$;

-- ---------- Lesson tier follows its module ------------------------------------------------------------------
create or replace function private.sync_lesson_tier()
returns trigger language plpgsql set search_path = '' as $$
declare module_tier uuid;
begin
  select m.tier_id into module_tier from public.course_modules m where m.id = new.module_id;
  if module_tier is null then
    raise exception 'lesson module % does not exist', new.module_id using errcode = '23503';
  end if;
  new.tier_id := module_tier;
  return new;
end
$$;
drop trigger if exists trg_20_lesson_tier on public.lessons;
create trigger trg_20_lesson_tier before insert or update of module_id, tier_id on public.lessons
  for each row execute function private.sync_lesson_tier();

-- ---------- published_at: set the first time status becomes 'published' ------------------------------------
create or replace function private.set_published_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end
$$;
drop trigger if exists trg_30_published_at on public.audio_tracks;
create trigger trg_30_published_at before insert or update of status on public.audio_tracks
  for each row execute function private.set_published_at();
drop trigger if exists trg_30_published_at on public.lessons;
create trigger trg_30_published_at before insert or update of status on public.lessons
  for each row execute function private.set_published_at();

-- ---------- Audit log ---------------------------------------------------------------------------------------
-- One row per change, with the changed columns. Long text (transcripts, bodies, descriptions) is recorded as
-- changed, never copied. Profiles are audited for role changes only, so no personal data reaches the log.
create or replace function private.audit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  o jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  n jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
  r jsonb := coalesce(n, o);
  masked constant text[] := array['transcript_md','transcript_draft_md','body_md','description_md','description','summary','value','seo'];
  changes jsonb := '{}'::jsonb;
  k text;
begin
  if tg_table_name = 'profiles' then
    changes := jsonb_build_object('role', jsonb_build_object('old', o->'role', 'new', n->'role'));
  else
    for k in select jsonb_object_keys(coalesce(n, o)) loop
      continue when k in ('updated_at', 'created_at');
      if tg_op = 'UPDATE' and (o->k) is not distinct from (n->k) then continue; end if;
      changes := changes || jsonb_build_object(k, case when k = any(masked) then to_jsonb('[changed]'::text)
                                                     else jsonb_build_object('old', o->k, 'new', n->k) end);
    end loop;
  end if;
  insert into private.audit_log (actor, action, table_name, row_id, diff)
  values ((select auth.uid()), lower(tg_op), tg_table_name,
          coalesce(r->>'id', r->>'slug', r->>'key', (r->>'user_id') || ':' || (r->>'tier_id')),
          changes);
  return null;
end
$$;

do $$
declare t text;
begin
  foreach t in array array['audio_categories','audio_tracks','tiers','tier_prices','course_modules','lessons','entitlements','pages','site_settings'] loop
    execute format('drop trigger if exists trg_audit on public.%I', t);
    execute format('create trigger trg_audit after insert or update or delete on public.%I for each row execute function private.audit()', t);
  end loop;
end
$$;
drop trigger if exists trg_audit on public.profiles;
create trigger trg_audit after update of role on public.profiles
  for each row when (old.role is distinct from new.role) execute function private.audit();

-- ---------- New auth user → profile (AUTH-02) ---------------------------------------------------------------
-- The role is always 'member': nothing in the user's metadata can choose it. Answers are clipped to the column limits.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, email, full_name, preferred_name, brought_you, country, age_range, practice, heard_from, notes, marketing)
  values (
    new.id,
    new.email,
    nullif(left(btrim(m->>'full_name'), 120), ''),
    nullif(left(btrim(m->>'preferred_name'), 60), ''),
    nullif(left(btrim(m->>'brought_you'), 1000), ''),
    nullif(left(btrim(m->>'country'), 80), ''),
    nullif(left(btrim(m->>'age_range'), 32), ''),
    nullif(left(btrim(m->>'practice'), 64), ''),
    nullif(left(btrim(m->>'heard_from'), 64), ''),
    nullif(left(btrim(m->>'notes'), 500), ''),
    coalesce((m->>'marketing')::boolean, false)
  )
  on conflict (id) do nothing;
  return new;
exception when invalid_text_representation then
  -- A malformed `marketing` value must not block sign-up: store the profile without it.
  insert into public.profiles (id, email) values (new.id, new.email) on conflict (id) do nothing;
  return new;
end
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

revoke all on function private.set_updated_at(), private.sync_lesson_tier(), private.set_published_at(), private.audit(), private.handle_new_user() from public, anon, authenticated;

insert into private.schema_migrations (version) values ('0003') on conflict (version) do nothing;
