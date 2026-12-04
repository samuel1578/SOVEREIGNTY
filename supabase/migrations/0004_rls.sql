-- ============================================================================================================
-- 0004_rls.sql
-- Purpose : RLS helpers, table grants, every SRS §8 policy (adapted by D33: no MFA), the owner-only status guard,
--           the single assistant-rules helper, the lessons_public view, protected-column access, and role changes.
-- Requires: 0000, 0001, 0002, 0003
-- Re-run  : safe (create or replace; drop policy/trigger if exists before create; grants are idempotent).
-- Rollback: supabase/rollback/0004_rls.down.sql
--
-- Rules (docs/DECISIONS.md D33, D35):
--   * The role comes from public.profiles.role only, never from JWT claims. No aal / MFA check anywhere.
--   * User id, role and assurance are separate: no policy compares a user id with a role (F-22).
--   * Only the owner changes status / published_at (trigger trg_10_guard). What an assistant may do is decided in
--     ONE place, private.can(action); flip a rule there.
--   * Drafts and archived content are not readable by anon or members; a member who owns an archived tier keeps it (D26).
--   * Protected columns (r2_key, draft transcripts, approval stamps) are not granted to anon/authenticated at all.
--     Approved lesson transcripts: public.lesson_transcript(). Staff full rows: public.admin_lessons() and
--     public.admin_audio_tracks().
-- ============================================================================================================

-- ---------- Helpers (security definer, stable, search_path = '') --------------------------------------------
-- "current_role" is quoted because CURRENT_ROLE is an SQL keyword.
create or replace function private."current_role"()
returns public.app_role language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = (select auth.uid())
$$;

create or replace function private.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private."current_role"() in ('owner', 'assistant'), false)
$$;

create or replace function private.is_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private."current_role"() = 'owner', false)
$$;

create or replace function private.has_entitlement(tier uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.entitlements e
    where e.user_id = (select auth.uid()) and e.tier_id = tier and e.revoked_at is null
  )
$$;

-- The assistant rules, in one place (SRS §8). The owner may do everything; an assistant only what is listed.
--   write_content            create and edit categories, audio, modules and lessons (never status, D3)
--   edit_unpublished_transcript  work on and approve the transcript of an unpublished item (D27)
--   write_coaching_settings  site_settings key 'coaching' only
-- Owner-only by default (D23, open questions 6 and 12): edit_live_transcript, edit_images. Add one here to allow it.
create or replace function private.can(action text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case private."current_role"()
    when 'owner' then true
    when 'assistant' then action = any (array['write_content', 'edit_unpublished_transcript', 'write_coaching_settings'])
    else false
  end
$$;

-- Visibility (lib/services/visibility.ts): a lesson is visible when it, its module and its tier are published;
-- an archived tier stays visible to a member who owns it (D26). Draft tiers are visible to nobody here.
create or replace function private.tier_visible(tier uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.tiers t
    where t.id = tier and (t.status = 'published' or (t.status = 'archived' and private.has_entitlement(t.id)))
  )
$$;

create or replace function private.module_visible(module uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.course_modules m
    where m.id = module and m.status = 'published' and private.tier_visible(m.tier_id)
  )
$$;

create or replace function private.lesson_visible(lesson uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lessons l
    where l.id = lesson and l.status = 'published' and private.module_visible(l.module_id)
  )
$$;

-- May the current user play this lesson (and so store progress for it)? Staff always; others when it is visible
-- and is a preview or owned (F-14).
create or replace function private.can_play_lesson(lesson uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_staff() or exists (
    select 1 from public.lessons l
    where l.id = lesson and private.lesson_visible(l.id) and (l.is_preview or private.has_entitlement(l.tier_id))
  )
$$;

revoke all on function private."current_role"(), private.is_staff(), private.is_owner(), private.has_entitlement(uuid),
  private.can(text), private.tier_visible(uuid), private.module_visible(uuid), private.lesson_visible(uuid),
  private.can_play_lesson(uuid) from public;
grant execute on function private."current_role"(), private.is_staff(), private.is_owner(), private.has_entitlement(uuid),
  private.can(text), private.tier_visible(uuid), private.module_visible(uuid), private.lesson_visible(uuid),
  private.can_play_lesson(uuid) to anon, authenticated, service_role;

-- ---------- Owner-only fields (status, publish date, live placement, live transcripts, covers) -----------------
-- Security invoker on purpose: current_user is then the caller's role. The service role and the database owner
-- (webhooks, jobs, migrations, set_role) pass; signed-in users are checked.
create or replace function private.guard_content()
returns trigger language plpgsql set search_path = '' as $$
declare
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  live boolean := (o->>'status') = 'published';
  always_owner text[] := array['status', 'published_at'];
  live_owner text[] := '{}';
  transcript text[] := '{}';
  k text;
begin
  if current_user not in ('anon', 'authenticated') or private.is_owner() then
    return new;
  end if;
  case tg_table_name
    when 'lessons' then
      always_owner := always_owner || array['is_preview'];
      live_owner := array['tier_id', 'module_id', 'r2_key', 'mime', 'size_bytes', 'duration_seconds'];
      transcript := array['transcript_md', 'transcript_draft_md', 'transcript_status', 'transcript_approved_at', 'transcript_approved_by'];
    when 'audio_tracks' then
      if not private.can('edit_images') then always_owner := always_owner || array['cover_key']; end if;
      live_owner := array['category_id', 'r2_key', 'mime', 'size_bytes', 'duration_seconds'];
      transcript := array['transcript_md', 'transcript_draft_md', 'transcript_status', 'transcript_approved_at', 'transcript_approved_by'];
    when 'audio_categories' then
      always_owner := always_owner || array['slug'];
    when 'course_modules' then
      always_owner := always_owner || array['tier_id'];
    else
      null;
  end case;
  foreach k in array always_owner || case when live then live_owner else '{}'::text[] end loop
    if (o->k) is distinct from (n->k) then
      raise exception 'Only the owner can change % here.', k using errcode = '42501';
    end if;
  end loop;
  foreach k in array transcript loop
    if (o->k) is distinct from (n->k)
       and not private.can(case when live then 'edit_live_transcript' else 'edit_unpublished_transcript' end) then
      raise exception 'Only the owner can change the transcript of live content.' using errcode = '42501';
    end if;
  end loop;
  return new;
end
$$;

do $$
declare t text;
begin
  foreach t in array array['audio_categories', 'audio_tracks', 'course_modules', 'lessons'] loop
    execute format('drop trigger if exists trg_10_guard on public.%I', t);
    execute format('create trigger trg_10_guard before update on public.%I for each row execute function private.guard_content()', t);
  end loop;
end
$$;

-- Profiles: nobody signed in changes a role, an email or a Stripe id directly. Roles change only through
-- private.set_role (owner, below), which runs as the database owner.
create or replace function private.guard_profile()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') and (
       new.role is distinct from old.role or new.id is distinct from old.id
       or new.email is distinct from old.email or new.stripe_customer_id is distinct from old.stripe_customer_id) then
    raise exception 'This field can''t be changed here.' using errcode = '42501';
  end if;
  return new;
end
$$;
drop trigger if exists trg_10_guard on public.profiles;
create trigger trg_10_guard before update on public.profiles for each row execute function private.guard_profile();

revoke all on function private.guard_content(), private.guard_profile() from public, anon, authenticated;

-- ---------- Role changes: owner only, and never the last owner (AUTH-06, F-15) -------------------------------
create or replace function private.set_role(target uuid, new_role public.app_role)
returns void language plpgsql security definer set search_path = '' as $$
declare old_role public.app_role;
begin
  if not private.is_owner() then
    raise exception 'Only the owner can change roles.' using errcode = '42501';
  end if;
  select p.role into old_role from public.profiles p where p.id = target for update;
  if not found then
    raise exception 'No such person.' using errcode = 'P0002';
  end if;
  if old_role = 'owner' and new_role <> 'owner'
     and (select count(*) from public.profiles p where p.role = 'owner') <= 1 then
    raise exception 'The last owner can''t be removed.' using errcode = '42501';
  end if;
  update public.profiles set role = new_role where id = target;
end
$$;
revoke all on function private.set_role(uuid, public.app_role) from public, anon;
grant execute on function private.set_role(uuid, public.app_role) to authenticated, service_role;

-- The Data API only reaches public functions: a thin wrapper that runs as the caller.
create or replace function public.set_role(target uuid, new_role public.app_role)
returns void language sql security invoker set search_path = '' as $$
  select private.set_role(target, new_role)
$$;
revoke all on function public.set_role(uuid, public.app_role) from public, anon;
grant execute on function public.set_role(uuid, public.app_role) to authenticated;

-- ---------- Table grants: the Data API roles get only what the policies below use ---------------------------
revoke all on public.profiles, public.audio_categories, public.audio_tracks, public.tiers, public.tier_prices,
  public.course_modules, public.lessons, public.purchases, public.entitlements, public.lesson_progress,
  public.pages, public.site_settings, public.contact_messages from anon, authenticated;

grant select on public.audio_categories, public.tiers, public.tier_prices, public.course_modules, public.pages,
  public.site_settings to anon, authenticated;
-- Outline columns only. r2_key, mime, size, draft transcripts and approval stamps are never granted.
grant select (id, category_id, slug, title, description, transcript_md, duration_seconds, cover_key, cover_alt,
  status, published_at, sort_order, created_at, updated_at) on public.audio_tracks to anon, authenticated;
grant select (id, module_id, tier_id, slug, title, summary, duration_seconds, is_preview, sort_order, status,
  published_at, created_at, updated_at) on public.lessons to anon, authenticated;

grant insert, update, delete on public.audio_categories, public.audio_tracks, public.course_modules, public.lessons,
  public.tiers, public.pages to authenticated;
grant insert, update on public.site_settings to authenticated;
grant insert on public.tier_prices to authenticated;
grant update (is_active) on public.tier_prices to authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, preferred_name, brought_you, country, age_range, practice, heard_from, notes, marketing,
  text_size, avatar_url) on public.profiles to authenticated;
grant select on public.purchases to authenticated;
grant select, insert, update on public.entitlements to authenticated;
grant select, insert, update on public.lesson_progress to authenticated;
grant select on public.contact_messages to authenticated;
grant update (status, read_by, read_at) on public.contact_messages to authenticated;

-- ---------- Policies ----------------------------------------------------------------------------------------
-- profiles: own row; staff read all (SRS §8). Role changes only through set_role.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_staff()));
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- audio_categories
drop policy if exists audio_categories_select on public.audio_categories;
create policy audio_categories_select on public.audio_categories for select to anon, authenticated
  using (status = 'published' or (select private.is_staff()));
drop policy if exists audio_categories_insert on public.audio_categories;
create policy audio_categories_insert on public.audio_categories for insert to authenticated
  with check ((select private.can('write_content')) and ((select private.is_owner()) or status = 'draft'));
drop policy if exists audio_categories_update on public.audio_categories;
create policy audio_categories_update on public.audio_categories for update to authenticated
  using ((select private.can('write_content'))) with check ((select private.can('write_content')));
drop policy if exists audio_categories_delete on public.audio_categories;
create policy audio_categories_delete on public.audio_categories for delete to authenticated
  using ((select private.is_owner()));

-- audio_tracks (free audio: a published track and its approved transcript are public)
drop policy if exists audio_tracks_select on public.audio_tracks;
create policy audio_tracks_select on public.audio_tracks for select to anon, authenticated
  using (status = 'published' or (select private.is_staff()));
drop policy if exists audio_tracks_insert on public.audio_tracks;
create policy audio_tracks_insert on public.audio_tracks for insert to authenticated
  with check ((select private.can('write_content'))
    and ((select private.is_owner()) or (status = 'draft' and published_at is null and cover_key is null and transcript_md is null)));
drop policy if exists audio_tracks_update on public.audio_tracks;
create policy audio_tracks_update on public.audio_tracks for update to authenticated
  using ((select private.can('write_content'))) with check ((select private.can('write_content')));
drop policy if exists audio_tracks_delete on public.audio_tracks;
create policy audio_tracks_delete on public.audio_tracks for delete to authenticated
  using ((select private.is_owner()));

-- tiers: published to all; archived to members who own it (D26); writes owner-only (D23; SRS allowed assistants
-- to edit tier copy, the app does not — D33).
drop policy if exists tiers_select on public.tiers;
create policy tiers_select on public.tiers for select to anon, authenticated
  using (status = 'published' or (status = 'archived' and (select private.has_entitlement(id))) or (select private.is_staff()));
drop policy if exists tiers_write on public.tiers;
create policy tiers_write on public.tiers for all to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));

-- tier_prices: active prices are public; staff read all; owner inserts and (de)activates. No delete: history stays.
drop policy if exists tier_prices_select on public.tier_prices;
create policy tier_prices_select on public.tier_prices for select to anon, authenticated
  using (is_active or (select private.is_staff()));
drop policy if exists tier_prices_insert on public.tier_prices;
create policy tier_prices_insert on public.tier_prices for insert to authenticated
  with check ((select private.is_owner()));
drop policy if exists tier_prices_update on public.tier_prices;
create policy tier_prices_update on public.tier_prices for update to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));

-- course_modules
drop policy if exists course_modules_select on public.course_modules;
create policy course_modules_select on public.course_modules for select to anon, authenticated
  using ((status = 'published' and (select private.tier_visible(tier_id))) or (select private.is_staff()));
drop policy if exists course_modules_insert on public.course_modules;
create policy course_modules_insert on public.course_modules for insert to authenticated
  with check ((select private.can('write_content')) and ((select private.is_owner()) or status = 'draft'));
drop policy if exists course_modules_update on public.course_modules;
create policy course_modules_update on public.course_modules for update to authenticated
  using ((select private.can('write_content'))) with check ((select private.can('write_content')));
drop policy if exists course_modules_delete on public.course_modules;
create policy course_modules_delete on public.course_modules for delete to authenticated
  using ((select private.is_owner()));

-- lessons: outline rows of visible lessons for everyone (columns limited by the grant above); staff all rows.
drop policy if exists lessons_select on public.lessons;
create policy lessons_select on public.lessons for select to anon, authenticated
  using ((status = 'published' and (select private.module_visible(module_id))) or (select private.is_staff()));
drop policy if exists lessons_insert on public.lessons;
create policy lessons_insert on public.lessons for insert to authenticated
  with check ((select private.can('write_content'))
    and ((select private.is_owner()) or (status = 'draft' and published_at is null and not is_preview and transcript_md is null)));
drop policy if exists lessons_update on public.lessons;
create policy lessons_update on public.lessons for update to authenticated
  using ((select private.can('write_content'))) with check ((select private.can('write_content')));
drop policy if exists lessons_delete on public.lessons;
create policy lessons_delete on public.lessons for delete to authenticated
  using ((select private.is_owner()));

-- purchases: a member reads their own; the owner reads all. Written only by the Stripe webhook (service role).
drop policy if exists purchases_select on public.purchases;
create policy purchases_select on public.purchases for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_owner()));

-- entitlements: own; staff read all; owner grants and revokes (revoked_at). No delete.
drop policy if exists entitlements_select on public.entitlements;
create policy entitlements_select on public.entitlements for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff()));
drop policy if exists entitlements_insert on public.entitlements;
create policy entitlements_insert on public.entitlements for insert to authenticated
  with check ((select private.is_owner()));
drop policy if exists entitlements_update on public.entitlements;
create policy entitlements_update on public.entitlements for update to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));

-- lesson_progress: own rows, only for a lesson the member may play (F-14); the owner reads all.
drop policy if exists lesson_progress_select on public.lesson_progress;
create policy lesson_progress_select on public.lesson_progress for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_owner()));
drop policy if exists lesson_progress_insert on public.lesson_progress;
create policy lesson_progress_insert on public.lesson_progress for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_play_lesson(lesson_id));
drop policy if exists lesson_progress_update on public.lesson_progress;
create policy lesson_progress_update on public.lesson_progress for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and private.can_play_lesson(lesson_id));

-- pages: published to all; staff read all; owner writes.
drop policy if exists pages_select on public.pages;
create policy pages_select on public.pages for select to anon, authenticated
  using (status = 'published' or (select private.is_staff()));
drop policy if exists pages_write on public.pages;
create policy pages_write on public.pages for all to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));

-- site_settings: readable by all (contact, social, SEO defaults, coaching are public). Owner writes any key; an
-- assistant only 'coaching', through private.can.
drop policy if exists site_settings_select on public.site_settings;
create policy site_settings_select on public.site_settings for select to anon, authenticated using (true);
drop policy if exists site_settings_insert on public.site_settings;
create policy site_settings_insert on public.site_settings for insert to authenticated
  with check ((select private.is_owner()) or (key = 'coaching' and (select private.can('write_coaching_settings'))));
drop policy if exists site_settings_update on public.site_settings;
create policy site_settings_update on public.site_settings for update to authenticated
  using ((select private.is_owner()) or (key = 'coaching' and (select private.can('write_coaching_settings'))))
  with check ((select private.is_owner()) or (key = 'coaching' and (select private.can('write_coaching_settings'))));

-- contact_messages (D14): no Data API insert (the server action uses the service role); staff read and update
-- status only (column grant); nobody deletes.
drop policy if exists contact_messages_select on public.contact_messages;
create policy contact_messages_select on public.contact_messages for select to authenticated
  using ((select private.is_staff()));
drop policy if exists contact_messages_update on public.contact_messages;
create policy contact_messages_update on public.contact_messages for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

-- ---------- lessons_public view and protected columns -------------------------------------------------------
create or replace view public.lessons_public with (security_invoker = true) as
  select id, module_id, tier_id, slug, title, summary, duration_seconds, is_preview, sort_order, status, published_at
  from public.lessons;
revoke all on public.lessons_public from anon, authenticated;
grant select on public.lessons_public to anon, authenticated;

-- The approved transcript of a lesson: staff, or anyone who may play it (preview or entitled).
create or replace function public.lesson_transcript(lesson uuid)
returns text language sql stable security definer set search_path = '' as $$
  select l.transcript_md from public.lessons l
  where l.id = lesson and private.can_play_lesson(l.id)
$$;
revoke all on function public.lesson_transcript(uuid) from public;
grant execute on function public.lesson_transcript(uuid) to anon, authenticated;

-- Full rows, protected columns included, for the admin. Refused for anyone but staff.
create or replace function public.admin_lessons()
returns setof public.lessons language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_staff() then
    raise exception 'This area is for the team only.' using errcode = '42501';
  end if;
  return query select * from public.lessons order by tier_id, sort_order;
end
$$;
create or replace function public.admin_audio_tracks()
returns setof public.audio_tracks language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_staff() then
    raise exception 'This area is for the team only.' using errcode = '42501';
  end if;
  return query select * from public.audio_tracks order by sort_order;
end
$$;
revoke all on function public.admin_lessons(), public.admin_audio_tracks() from public, anon;
grant execute on function public.admin_lessons(), public.admin_audio_tracks() to authenticated;

insert into private.schema_migrations (version) values ('0004') on conflict (version) do nothing;
