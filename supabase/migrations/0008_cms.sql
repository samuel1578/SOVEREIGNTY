-- ============================================================================================================
-- 0008_cms.sql
-- Purpose : the database side of admin saves (PLAN.md Sprint 5.5a, D41, D42). Everything here runs as the signed-in
--           user (security invoker) unless it says otherwise, so RLS, column grants and the guard triggers of 0004
--           keep applying (D37).
--           1. public.reorder_content(kind, moved, target): a drag-and-drop move in one transaction.
--           2. public.set_tier_price(tier, amount): the owner's price change in one transaction.
--           3. public.merge_site_setting(key, patch): settings saves merge keys instead of replacing (R-04).
--           4. public.approve_transcript(kind, item, version): approves the STORED draft, refused if it changed
--              since the reviewer loaded it (R-05). Security definer: it reads the protected draft column.
--           5. public.end_sessions(target): owner only, ends someone else's sessions (F-15, D41). Security definer.
--           6. public.remove_staff(target): owner only, demotes to member and ends their sessions (F-15).
--           7. public.admin_activity(max_rows, before_id): owner only, the audit log without personal data.
--           8. Contact messages: read_by / read_at are stamped by the database, not sent by the client.
-- Requires: 0000–0005 and 0007 (0006 is reserved for Sprint 5.5b and is independent of this file).
-- Re-run  : safe (create or replace; drop trigger if exists before create; grants are idempotent).
-- Rollback: supabase/rollback/0008_cms.down.sql
-- Errors  : 42501 not allowed, P0002 not found, 22023 bad argument, RT409 the item changed since it was loaded.
--           lib/backend/errors.ts turns each into a plain sentence; SQL text never reaches the browser.
-- ============================================================================================================

-- ---------- 1. Reorder -------------------------------------------------------------------------------------
-- Moves `moved` to the place of `target` within one list, then renumbers that list 0..n-1, as the admin's mock did:
-- modules within their tier, lessons within their module, free audio as one list. The list is locked first, so two
-- reorders at once queue instead of interleaving; any refusal leaves every row as it was.
create or replace function public.reorder_content(kind text, moved uuid, target uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  scope uuid;
  target_scope uuid;
  ids uuid[];
  pos int;
begin
  if not private.can('write_content') then
    raise exception 'This area is for the team only.' using errcode = '42501';
  end if;
  if moved is null or target is null or kind is null then
    raise exception 'Nothing here yet.' using errcode = '22023';
  end if;
  case kind
    when 'modules' then
      select m.tier_id into scope from public.course_modules m where m.id = moved;
      select m.tier_id into target_scope from public.course_modules m where m.id = target;
      if scope is null or scope is distinct from target_scope then
        raise exception 'Nothing here yet.' using errcode = 'P0002';
      end if;
      perform 1 from public.course_modules m where m.tier_id = scope order by m.id for update;
      select array_agg(m.id order by m.sort_order, m.created_at, m.id) into ids
        from public.course_modules m where m.tier_id = scope;
    when 'lessons' then
      select l.module_id into scope from public.lessons l where l.id = moved;
      select l.module_id into target_scope from public.lessons l where l.id = target;
      if scope is null or scope is distinct from target_scope then
        raise exception 'Nothing here yet.' using errcode = 'P0002';
      end if;
      perform 1 from public.lessons l where l.module_id = scope order by l.id for update;
      select array_agg(l.id order by l.sort_order, l.created_at, l.id) into ids
        from public.lessons l where l.module_id = scope;
    when 'audio' then
      if not exists (select 1 from public.audio_tracks t where t.id = moved)
         or not exists (select 1 from public.audio_tracks t where t.id = target) then
        raise exception 'Nothing here yet.' using errcode = 'P0002';
      end if;
      perform 1 from public.audio_tracks t order by t.id for update;
      select array_agg(t.id order by t.sort_order, t.created_at, t.id) into ids from public.audio_tracks t;
    else
      raise exception 'Nothing here yet.' using errcode = '22023';
  end case;

  if moved = target then
    return;
  end if;
  pos := array_position(ids, target);
  ids := array_remove(ids, moved);
  ids := ids[1:pos - 1] || moved || ids[pos:];

  case kind
    when 'modules' then
      update public.course_modules m set sort_order = (u.ord - 1)::int
        from unnest(ids) with ordinality as u(id, ord) where m.id = u.id and m.sort_order <> u.ord - 1;
    when 'lessons' then
      update public.lessons l set sort_order = (u.ord - 1)::int
        from unnest(ids) with ordinality as u(id, ord) where l.id = u.id and l.sort_order <> u.ord - 1;
    else
      update public.audio_tracks t set sort_order = (u.ord - 1)::int
        from unnest(ids) with ordinality as u(id, ord) where t.id = u.id and t.sort_order <> u.ord - 1;
  end case;
end
$$;
revoke all on function public.reorder_content(text, uuid, uuid) from public, anon;
grant execute on function public.reorder_content(text, uuid, uuid) to authenticated;

-- ---------- 2. Tier price ----------------------------------------------------------------------------------
-- One active price per tier (tier_prices_one_active). The old price is kept, inactive: past purchases point at it.
-- `amount` null takes the price away. The Stripe price is created in Sprint 5.11; until then stripe_price_id is null.
create or replace function public.set_tier_price(tier uuid, amount int)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  current_amount int;
  new_id uuid;
begin
  if not private.is_owner() then
    raise exception 'Only the owner can change prices.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.tiers t where t.id = tier) then
    raise exception 'Nothing here yet.' using errcode = 'P0002';
  end if;
  if amount is not null and amount < 1 then
    raise exception 'A price must be at least 1p.' using errcode = '22023';
  end if;
  select p.unit_amount into current_amount from public.tier_prices p where p.tier_id = tier and p.is_active;
  if current_amount is not distinct from amount then
    return;
  end if;
  update public.tier_prices p set is_active = false where p.tier_id = tier and p.is_active;
  if amount is not null then
    insert into public.tier_prices (tier_id, unit_amount, is_active, created_by)
      values (tier, amount, true, (select auth.uid())) returning id into new_id;
  end if;
  update public.tiers t set active_price_id = new_id where t.id = tier;
end
$$;
revoke all on function public.set_tier_price(uuid, int) from public, anon;
grant execute on function public.set_tier_price(uuid, int) to authenticated;

-- ---------- 3. Settings: merge, never replace (R-04) -------------------------------------------------------
-- The keys in `patch` replace those keys only; every other key of the setting stays. RLS decides who may write
-- which setting (owner any; an assistant 'coaching' only, through private.can).
create or replace function public.merge_site_setting(setting text, patch jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if patch is null or jsonb_typeof(patch) <> 'object' then
    raise exception 'Some of these details are not valid.' using errcode = '22023';
  end if;
  insert into public.site_settings as s (key, value, updated_by)
    values (setting, patch, (select auth.uid()))
  on conflict (key) do update set value = s.value || excluded.value, updated_by = excluded.updated_by;
end
$$;
revoke all on function public.merge_site_setting(text, jsonb) from public, anon;
grant execute on function public.merge_site_setting(text, jsonb) to authenticated;

-- ---------- 4. Approve a transcript by version (R-05) --------------------------------------------------------
-- Approves the draft that is stored, never text sent with the request. `version` is the item's updated_at as the
-- reviewer loaded it; any change since (another save, another approval) refuses with RT409. Security definer
-- because the draft column isn't granted to the API roles, so the checks guard_content would make are made here:
-- staff only, and private.can decides live (edit_live_transcript) or unpublished (edit_unpublished_transcript).
-- Returns the item's new version.
create or replace function public.approve_transcript(kind text, item uuid, version timestamptz)
returns timestamptz language plpgsql volatile security definer set search_path = '' as $$
declare
  item_status public.content_status;
  draft text;
  stored timestamptz;
begin
  if not private.is_staff() then
    raise exception 'This area is for the team only.' using errcode = '42501';
  end if;
  if kind = 'lessons' then
    select l.status, l.transcript_draft_md, l.updated_at into item_status, draft, stored
      from public.lessons l where l.id = item for update;
  elsif kind = 'audio' then
    select t.status, t.transcript_draft_md, t.updated_at into item_status, draft, stored
      from public.audio_tracks t where t.id = item for update;
  else
    raise exception 'Nothing here yet.' using errcode = '22023';
  end if;
  if not found then
    raise exception 'Nothing here yet.' using errcode = 'P0002';
  end if;
  if not private.can(case when item_status = 'published' then 'edit_live_transcript' else 'edit_unpublished_transcript' end) then
    raise exception 'Only the owner can change the transcript of live content.' using errcode = '42501';
  end if;
  if version is null or stored is distinct from version then
    raise exception 'This transcript changed since you opened it.' using errcode = 'RT409';
  end if;
  if draft is null or btrim(draft) = '' then
    raise exception 'There is no draft to approve.' using errcode = '22023';
  end if;
  if kind = 'lessons' then
    update public.lessons l set transcript_md = draft, transcript_draft_md = null, transcript_status = 'approved',
      transcript_approved_at = now(), transcript_approved_by = (select auth.uid())
      where l.id = item returning l.updated_at into stored;
  else
    update public.audio_tracks t set transcript_md = draft, transcript_draft_md = null, transcript_status = 'approved',
      transcript_approved_at = now(), transcript_approved_by = (select auth.uid())
      where t.id = item returning t.updated_at into stored;
  end if;
  return stored;
end
$$;
revoke all on function public.approve_transcript(text, uuid, timestamptz) from public, anon;
grant execute on function public.approve_transcript(text, uuid, timestamptz) to authenticated;

-- ---------- 5. End someone's sessions (F-15, D41) ------------------------------------------------------------
-- Deletes the target's auth.sessions rows (their refresh tokens go with them: auth.refresh_tokens.session_id
-- cascades) and their recorded staff devices. Owner only; never the caller's own sessions (signing out does that).
-- Returns how many sessions ended.
create or replace function public.end_sessions(target uuid)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare n int;
begin
  if not private.is_owner() then
    raise exception 'Only the owner can end someone''s sessions.' using errcode = '42501';
  end if;
  if target is null or target = (select auth.uid()) then
    raise exception 'You can''t end your own sessions here.' using errcode = '42501';
  end if;
  delete from auth.sessions s where s.user_id = target;
  get diagnostics n = row_count;
  delete from private.staff_devices d where d.user_id = target;
  return n;
end
$$;
revoke all on function public.end_sessions(uuid) from public, anon;
grant execute on function public.end_sessions(uuid) to authenticated;

-- ---------- 6. Remove someone from the team (F-15) ---------------------------------------------------------
-- Demotes to member (private.set_role: owner only, never the last owner) and ends their sessions, in one
-- transaction. Never the caller: an owner leaving is a separate, deliberate step.
create or replace function public.remove_staff(target uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not private.is_owner() then
    raise exception 'Only the owner can change the team.' using errcode = '42501';
  end if;
  if target is null or target = (select auth.uid()) then
    raise exception 'You can''t remove yourself from the team.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = target and p.role in ('owner', 'assistant')) then
    raise exception 'No such person.' using errcode = 'P0002';
  end if;
  perform private.set_role(target, 'member');
  perform public.end_sessions(target);
end
$$;
revoke all on function public.remove_staff(uuid) from public, anon;
grant execute on function public.remove_staff(uuid) to authenticated;

-- ---------- 7. Activity (owner only, no personal data) -------------------------------------------------------
-- Newest first, `max_rows` (1–200, default 50) at a time; pass the last id seen as `before_id` for the next page.
-- Only who (an id), what, which table and row, which fields (names only) and when: never the diff's values, so no
-- name, email, transcript or message text can come out of it.
create or replace function public.admin_activity(max_rows int default 50, before_id bigint default null)
returns table (id bigint, actor uuid, action text, table_name text, row_id text, fields text[], created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not private.is_owner() then
    raise exception 'Only the owner can see the activity log.' using errcode = '42501';
  end if;
  return query
    select a.id, a.actor, a.action, a.table_name, a.row_id,
      coalesce(array(select k from jsonb_object_keys(case when jsonb_typeof(a.diff) = 'object' then a.diff else '{}'::jsonb end) k order by k), '{}'::text[]),
      a.created_at
    from private.audit_log a
    where admin_activity.before_id is null or a.id < admin_activity.before_id
    order by a.id desc
    limit least(greatest(coalesce(admin_activity.max_rows, 50), 1), 200);
end
$$;
revoke all on function public.admin_activity(int, bigint) from public, anon;
grant execute on function public.admin_activity(int, bigint) to authenticated;

-- ---------- 8. Contact messages: the database stamps who read them -------------------------------------------
-- Staff change status only (column grant in 0004). read_by and read_at follow the status change and can't be
-- set to anything else by a signed-in user.
create or replace function private.stamp_message_read()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    if new.status is distinct from old.status then
      new.read_by := (select auth.uid());
      new.read_at := now();
    else
      new.read_by := old.read_by;
      new.read_at := old.read_at;
    end if;
  end if;
  return new;
end
$$;
revoke all on function private.stamp_message_read() from public, anon, authenticated;
drop trigger if exists trg_20_message_read on public.contact_messages;
create trigger trg_20_message_read before update on public.contact_messages
  for each row execute function private.stamp_message_read();

insert into private.schema_migrations (version) values ('0008') on conflict (version) do nothing;
