-- ============================================================================================================
-- 0014_images.sql
-- Purpose : site images and profile photos on R2 (PLAN.md Sprints 5.6 and 5.7, D39, D43, D53).
--           1. public.media_assets: one uploaded image. Created `pending` by the uploader (the row is the single-use
--              upload ticket), claimed once by public.claim_image_upload, then marked `ready` or `failed` by the
--              server with the service role after sharp has re-encoded it. Originals are never served.
--           2. public.image_slots: edits of the slots in lib/home-media.ts, with a draft and a published value
--              (D39). No row means the slot's default; there is no seed.
--           3. public.image_slot_revisions: every published change, append-only. Their assets are never removed.
--           4. Functions: save_image_draft, discard_image_draft, admin_image_slots, admin_image_history,
--              delete_image_asset, published_images (anon), and public.publish_page extended to a page's images.
--           5. profiles.avatar_url may only name the member's own finished profile photo, at /img/a/<id>/<width>.webp
--              with a width the photo really has (trg_20_avatar).
--           6. trg_95_revalidate on image_slots (0013), so an SQL edit expires the public images too.
--           7. trg_10_limit on media_assets: at most 5 open uploads per person, and 20 new ones an hour for a member
--              or 60 for staff (API roles).
--           8. media_assets.cleaned_at: set by the server's sweep (lib/backend/image-sweep.ts) once a failed upload's
--              or a removed profile photo's R2 objects are gone. No API role can write it.
-- Requires: 0000-0006 and 0013 (private.notify_revalidate). Independent of 0007-0012.
-- Re-run  : safe (if not exists, create or replace, drop … if exists before create; grants are idempotent).
-- Rollback: supabase/rollback/0014_images.down.sql
-- D45     : 0000-0013 are not edited; this file changes them forward (publish_page is replaced here).
-- Errors  : 42501 not allowed, P0002 not found, 22023 bad argument, RT410 upload ticket expired or used, P0001 too many
--           uploads (trg_10_limit; the message is shown as it is),
--           RT423 the image is in use (the slot keys are in DETAIL). lib/backend/errors.ts and lib/backend/images.ts
--           turn each into a plain sentence.
-- Windows : the ticket (a pending row) lives one hour; the presigned PUT lives 15 minutes (lib/r2.ts).
-- Pages   : private.image_page_valid lists the pages a slot is published with: the copy pages that show images,
--           plus `library` and `admin`, which have no public editor page (PLAN.md 5.6). lib/images.ts SLOT_PAGES
--           must match; tests/images-registry.test.ts fails if they drift apart.
-- ============================================================================================================

-- ---------- Who may change site images ------------------------------------------------------------------------
-- D23 / D5: the owner only, until she answers PLAN.md open question 6. Change here and in lib/config.ts together.
create or replace function private.can_edit_images()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_owner()
$$;
revoke all on function private.can_edit_images() from public, anon;
grant execute on function private.can_edit_images() to authenticated;

create or replace function private.image_page_valid(p text)
returns boolean language sql immutable set search_path = '' as $$
  select p in ('home','philosophy','listen','courses','coaching','about','contact','sign-in','library','admin')
$$;
revoke all on function private.image_page_valid(text) from public, anon, authenticated;

-- ---------- 1. Assets -----------------------------------------------------------------------------------------
create table if not exists public.media_assets (
  id            uuid primary key default gen_random_uuid(),
  purpose       text not null check (purpose in ('slot', 'avatar')),
  -- The slot it was uploaded for (its minimum width is checked at finalise). It may later fill another slot whose
  -- minimum it also meets (D53).
  slot_key      text check (char_length(slot_key) <= 100 and slot_key ~ '^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9]+)+$'),
  status        text not null default 'pending' check (status in ('pending', 'processing', 'ready', 'failed')),
  original_name text not null check (char_length(original_name) between 1 and 255),
  -- Declared at upload; replaced by the detected type at finalise.
  mime          text not null check (mime in ('image/jpeg', 'image/png', 'image/webp', 'image/avif')),
  bytes         bigint not null check (bytes > 0 and bytes <= 15728640),
  width         integer check (width > 0 and width <= 12000),
  height        integer check (height > 0 and height <= 12000),
  -- [{"width":640,"bytes":12345}, …], ascending. Site images are served at /img/<id>/<width>.webp (R2 variants/),
  -- profile photos at /img/a/<id>/<width>.webp (R2 avatars/). The original (R2 originals/) is deleted after finalise.
  variants      jsonb not null default '[]'::jsonb check (jsonb_typeof(variants) = 'array'),
  sha256        text check (sha256 ~ '^[0-9a-f]{64}$'),
  created_by    uuid default auth.uid() references public.profiles (id) on delete set null,
  expires_at    timestamptz not null default now() + interval '1 hour',
  claimed_at    timestamptz,
  created_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  -- When the sweep removed the R2 objects of a failed upload or a removed profile photo. Service role only.
  cleaned_at    timestamptz,
  constraint media_assets_slot_purpose check ((purpose = 'slot') = (slot_key is not null)),
  constraint media_assets_ticket_window check (expires_at <= created_at + interval '1 hour'),
  constraint media_assets_ready_has_variants check (status <> 'ready' or (width is not null and height is not null
    and sha256 is not null and jsonb_array_length(variants) > 0))
);
comment on table public.media_assets is
  'Uploaded images (PLAN.md 5.6). The pending row is the single-use upload ticket. Only re-encoded WebP variants are served; originals never are.';

create index if not exists media_assets_created_by_idx on public.media_assets (created_by);
create index if not exists media_assets_pending_idx on public.media_assets (expires_at) where status = 'pending';

alter table public.media_assets enable row level security;
revoke all on public.media_assets from anon, authenticated;
-- The uploader sends only what it declares; id, status, owner and expiry are the database's.
grant select on public.media_assets to authenticated;
grant insert (purpose, slot_key, original_name, mime, bytes) on public.media_assets to authenticated;

drop policy if exists media_assets_select on public.media_assets;
create policy media_assets_select on public.media_assets for select to authenticated
  using (created_by = (select auth.uid()) or (purpose = 'slot' and (select private.can_edit_images())));
-- A site image needs the image permission; a profile photo needs only a signed-in account (D43).
drop policy if exists media_assets_insert on public.media_assets;
create policy media_assets_insert on public.media_assets for insert to authenticated
  with check (created_by = (select auth.uid()) and status = 'pending'
              and (purpose = 'avatar' or (select private.can_edit_images())));

-- ---------- Upload limits (API roles) -------------------------------------------------------------------------
-- A member can insert pending rows straight through the Data API, so the database caps them, whoever calls:
-- 5 open uploads for everyone (pending and in date, or processing for under 15 minutes; older ones are the sweep's),
-- and new rows an hour by role: 20 for a member, 60 for staff (private.is_staff(); the app's own staff limit is also
-- 60, lib/rate-limit.ts imageUpload). The database owner and the service role are not checked. Security invoker on purpose: current_user is the caller's role, and RLS shows the caller
-- their own rows.
create or replace function private.limit_media_uploads()
returns trigger language plpgsql set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  open_uploads integer;
  last_hour integer;
  hourly_cap integer;
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  select count(*) into open_uploads from public.media_assets m
   where m.created_by = uid
     and ((m.status = 'pending' and m.expires_at > now())
          or (m.status = 'processing' and m.claimed_at > now() - interval '15 minutes'));
  if open_uploads >= 5 then
    raise exception 'Too many uploads are still in progress. Wait for them to finish, then try again.'
      using errcode = 'P0001';
  end if;
  select count(*) into last_hour from public.media_assets m
   where m.created_by = uid and m.created_at > now() - interval '1 hour';
  hourly_cap := case when private.is_staff() then 60 else 20 end;
  if last_hour >= hourly_cap then
    raise exception 'Too many uploads in the last hour. Please try again later.' using errcode = 'P0001';
  end if;
  return new;
end
$$;
revoke all on function private.limit_media_uploads() from public, anon, authenticated;
drop trigger if exists trg_10_limit on public.media_assets;
create trigger trg_10_limit before insert on public.media_assets
  for each row execute function private.limit_media_uploads();

-- ---------- Claim one upload, atomically ----------------------------------------------------------------------
-- F-19: the caller's own row, still pending and in date. Anything else gets the same plain refusal. Claiming moves
-- the row to `processing`, so a second finalise of the same ticket is refused too. Completion (ready/failed) is
-- written by the server with the service role, after it has re-encoded the bytes it read once.
create or replace function public.claim_image_upload(asset uuid)
returns table (purpose text, slot_key text, mime text, bytes bigint)
language plpgsql security definer set search_path = '' as $$
declare
  claimed public.media_assets;
begin
  if (select auth.uid()) is null then
    raise exception 'Please sign in to continue.' using errcode = '42501';
  end if;
  update public.media_assets m
     set status = 'processing', claimed_at = now()
   where m.id = asset
     and m.created_by = (select auth.uid())
     and m.status = 'pending'
     and m.expires_at > now()
     and m.deleted_at is null
     and (m.purpose = 'avatar' or private.can_edit_images())
  returning * into claimed;
  if claimed.id is null then
    raise exception 'This upload link has expired or was already used. Please upload the file again.'
      using errcode = 'RT410';
  end if;
  return query select claimed.purpose, claimed.slot_key, claimed.mime, claimed.bytes;
end
$$;
revoke all on function public.claim_image_upload(uuid) from public, anon;
grant execute on function public.claim_image_upload(uuid) to authenticated;

-- The widest variant: its width is part of every public address of the asset.
create or replace function private.top_width(v jsonb)
returns integer language sql immutable set search_path = '' as $$
  select max((e->>'width')::integer) from jsonb_array_elements(v) e
$$;
revoke all on function private.top_width(jsonb) from public, anon, authenticated;

-- ---------- 2. Slots ------------------------------------------------------------------------------------------
-- updated_at is the draft's version: it changes when a draft column changes, never on publish.
create table if not exists public.image_slots (
  key                 text primary key
                      check (char_length(key) <= 100 and key ~ '^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9]+)+$'),
  page                text not null check (private.image_page_valid(page)),
  -- From the registry at save time: a decorative slot may be published without alt text.
  decorative          boolean not null default false,
  draft_asset_id      uuid references public.media_assets (id) on delete restrict,
  draft_alt           text not null default '' check (char_length(draft_alt) <= 250),
  draft_focal_x       numeric(3,2) not null default 0.5 check (draft_focal_x between 0 and 1),
  draft_focal_y       numeric(3,2) not null default 0.5 check (draft_focal_y between 0 and 1),
  published_asset_id  uuid references public.media_assets (id) on delete restrict,
  published_alt       text not null default '' check (char_length(published_alt) <= 250),
  published_focal_x   numeric(3,2) not null default 0.5 check (published_focal_x between 0 and 1),
  published_focal_y   numeric(3,2) not null default 0.5 check (published_focal_y between 0 and 1),
  updated_by          uuid references public.profiles (id) on delete set null,
  updated_at          timestamptz not null default now(),
  published_at        timestamptz,
  created_at          timestamptz not null default now(),
  constraint image_slots_published_alt check (published_asset_id is null or decorative or char_length(published_alt) > 0)
);
create index if not exists image_slots_page_idx on public.image_slots (page);
create index if not exists image_slots_draft_asset_idx on public.image_slots (draft_asset_id);
create index if not exists image_slots_published_asset_idx on public.image_slots (published_asset_id);
create index if not exists image_slots_updated_by_idx on public.image_slots (updated_by);

create or replace function private.stamp_image_draft()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT'
     or (new.draft_asset_id, new.draft_alt, new.draft_focal_x, new.draft_focal_y)
        is distinct from (old.draft_asset_id, old.draft_alt, old.draft_focal_x, old.draft_focal_y) then
    new.updated_at := now();
    new.updated_by := (select auth.uid());
  else
    new.updated_at := old.updated_at;
  end if;
  if tg_op = 'UPDATE' then
    new.page := old.page;   -- a slot never moves page (a renamed slot needs a migration)
  end if;
  return new;
end
$$;
revoke all on function private.stamp_image_draft() from public, anon, authenticated;
drop trigger if exists trg_20_stamp_draft on public.image_slots;
create trigger trg_20_stamp_draft before insert or update on public.image_slots
  for each row execute function private.stamp_image_draft();

-- ---------- 3. Revisions --------------------------------------------------------------------------------------
create table if not exists public.image_slot_revisions (
  id           bigint generated always as identity primary key,
  key          text not null check (char_length(key) <= 100),
  page         text not null check (char_length(page) <= 40),
  asset_id     uuid references public.media_assets (id) on delete restrict,
  alt          text not null default '' check (char_length(alt) <= 250),
  focal_x      numeric(3,2) not null default 0.5,
  focal_y      numeric(3,2) not null default 0.5,
  published_by uuid references public.profiles (id) on delete set null,
  published_at timestamptz not null default now()
);
create index if not exists image_slot_revisions_key_idx on public.image_slot_revisions (key, id desc);
create index if not exists image_slot_revisions_asset_idx on public.image_slot_revisions (asset_id);
create index if not exists image_slot_revisions_published_by_idx on public.image_slot_revisions (published_by);

-- 0006's append-only rule (only a deleted profile clearing published_by is allowed).
drop trigger if exists trg_10_append_only on public.image_slot_revisions;
create trigger trg_10_append_only before update or delete on public.image_slot_revisions
  for each row execute function private.revisions_append_only();

-- ---------- RLS and grants for slots and revisions ------------------------------------------------------------
alter table public.image_slots          enable row level security;
alter table public.image_slot_revisions enable row level security;
revoke all on public.image_slots, public.image_slot_revisions from anon, authenticated;
-- Published values are public; drafts are read through admin_image_slots(). Nobody writes either table directly.
grant select (key, page, decorative, published_asset_id, published_alt, published_focal_x, published_focal_y)
  on public.image_slots to anon, authenticated;
drop policy if exists image_slots_select on public.image_slots;
create policy image_slots_select on public.image_slots for select to anon, authenticated using (true);
grant select on public.image_slot_revisions to authenticated;
drop policy if exists image_slot_revisions_select on public.image_slot_revisions;
create policy image_slot_revisions_select on public.image_slot_revisions for select to authenticated
  using ((select private.can_edit_images()));

-- ---------- 4. Functions --------------------------------------------------------------------------------------
-- An asset a slot may show: a finished site image. A deleted one only if it is in this slot's history (a restore).
-- In a SQL function a column name wins over a parameter of the same name, and media_assets has a slot_key column: the
-- parameters are prefixed and every reference is qualified, so p_slot_key is always the slot being saved.
drop function if exists private.slot_asset_usable(text, uuid);
create or replace function private.slot_asset_usable(p_slot_key text, p_asset uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.media_assets m
                  where m.id = slot_asset_usable.p_asset and m.purpose = 'slot' and m.status = 'ready'
                    and (m.deleted_at is null
                         or exists (select 1 from public.image_slot_revisions r
                                     where r.key = slot_asset_usable.p_slot_key
                                       and r.asset_id = slot_asset_usable.p_asset)))
$$;
revoke all on function private.slot_asset_usable(text, uuid) from public, anon, authenticated;

-- Saves a slot's draft. asset null means "back to the default". The per-slot rules (minimum width, alt text) are
-- checked by the server against lib/home-media.ts first; the table checks the hard limits.
create or replace function public.save_image_draft(slot_key text, slot_page text, asset uuid, alt text,
                                                   focal_x numeric, focal_y numeric, decorative boolean)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v timestamptz;
begin
  if not private.can_edit_images() then
    raise exception 'You don''t have permission to change images.' using errcode = '42501';
  end if;
  if not private.image_page_valid(slot_page) then
    raise exception 'Nothing here yet.' using errcode = '22023';
  end if;
  if asset is not null then
    if not private.slot_asset_usable(slot_key, asset) then
      raise exception 'This image is no longer available. Upload it again.' using errcode = 'P0002';
    end if;
    -- Hold the asset until this transaction ends, so a concurrent delete_image_asset (which takes FOR UPDATE) waits,
    -- then sees this slot using it. Checked again under the lock: a delete that committed first wins.
    perform 1 from public.media_assets m where m.id = asset for share;
    if not private.slot_asset_usable(slot_key, asset) then
      raise exception 'This image is no longer available. Upload it again.' using errcode = 'P0002';
    end if;
  end if;
  insert into public.image_slots as s (key, page, decorative, draft_asset_id, draft_alt, draft_focal_x, draft_focal_y)
    values (slot_key, slot_page, coalesce(save_image_draft.decorative, false), asset, coalesce(alt, ''),
            coalesce(focal_x, 0.5), coalesce(focal_y, 0.5))
    on conflict (key) do update set decorative = excluded.decorative, draft_asset_id = excluded.draft_asset_id,
      draft_alt = excluded.draft_alt, draft_focal_x = excluded.draft_focal_x, draft_focal_y = excluded.draft_focal_y
    returning s.updated_at into v;
  return v;
end
$$;
revoke all on function public.save_image_draft(text, text, uuid, text, numeric, numeric, boolean) from public, anon;
grant execute on function public.save_image_draft(text, text, uuid, text, numeric, numeric, boolean) to authenticated;

-- Sets a slot's draft back to what is published.
create or replace function public.discard_image_draft(slot_key text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_edit_images() then
    raise exception 'You don''t have permission to change images.' using errcode = '42501';
  end if;
  update public.image_slots s
     set draft_asset_id = s.published_asset_id, draft_alt = s.published_alt,
         draft_focal_x = s.published_focal_x, draft_focal_y = s.published_focal_y
   where s.key = slot_key;
  return found;
end
$$;
revoke all on function public.discard_image_draft(text) from public, anon;
grant execute on function public.discard_image_draft(text) to authenticated;

-- Every stored slot with its draft and published image (the widest variant's width, for the address).
create or replace function public.admin_image_slots()
returns table (key text, page text, draft_asset_id uuid, draft_width integer, draft_alt text, draft_focal_x numeric,
               draft_focal_y numeric, published_asset_id uuid, published_width integer, published_alt text,
               published_focal_x numeric, published_focal_y numeric, updated_at timestamptz, updated_by_name text,
               published_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can_edit_images() then
    raise exception 'You don''t have permission to change images.' using errcode = '42501';
  end if;
  return query
    select s.key, s.page, s.draft_asset_id, private.top_width(d.variants), s.draft_alt, s.draft_focal_x, s.draft_focal_y,
           s.published_asset_id, private.top_width(p.variants), s.published_alt, s.published_focal_x, s.published_focal_y,
           s.updated_at, coalesce(nullif(u.full_name, ''), nullif(u.preferred_name, ''), ''), s.published_at
      from public.image_slots s
      left join public.media_assets d on d.id = s.draft_asset_id
      left join public.media_assets p on p.id = s.published_asset_id
      left join public.profiles u on u.id = s.updated_by
     order by s.key;
end
$$;
revoke all on function public.admin_image_slots() from public, anon;
grant execute on function public.admin_image_slots() to authenticated;

-- A slot's published history, one entry per asset. A deleted image leaves the list (Admin → Images → History → Delete);
-- its revision rows and R2 objects are kept.
create or replace function public.admin_image_history(slot_key text)
returns table (asset_id uuid, width integer, original_name text, alt text, focal_x numeric, focal_y numeric,
               published_at timestamptz, published_by_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can_edit_images() then
    raise exception 'You don''t have permission to change images.' using errcode = '42501';
  end if;
  return query
    select distinct on (r.asset_id) r.asset_id, private.top_width(m.variants), m.original_name, r.alt, r.focal_x, r.focal_y,
           r.published_at, coalesce(nullif(u.full_name, ''), nullif(u.preferred_name, ''), '')
      from public.image_slot_revisions r
      join public.media_assets m on m.id = r.asset_id and m.status = 'ready' and m.deleted_at is null
      left join public.profiles u on u.id = r.published_by
     where r.key = admin_image_history.slot_key   -- qualified: media_assets also has a slot_key column (42702)
     order by r.asset_id, r.id desc;
end
$$;
revoke all on function public.admin_image_history(text) from public, anon;
grant execute on function public.admin_image_history(text) to authenticated;

-- Soft delete. Owner only, checked here as publish_page does (D23), not only through can_edit_images(): widening
-- image rights later must not widen who can delete. Refused while a slot's draft or published value uses the asset; the keys are in DETAIL.
-- An asset only in a revision may be deleted: the cleanup job keeps its R2 objects so it can still be restored.
create or replace function public.delete_image_asset(asset uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare used text;
begin
  if not private.can_edit_images() then
    raise exception 'You don''t have permission to change images.' using errcode = '42501';
  end if;
  if not private.is_owner() then
    raise exception 'You don''t have permission to change images.' using errcode = '42501';
  end if;
  -- Locked before the references are read: a save_image_draft in flight holds FOR SHARE, so this waits for it.
  perform 1 from public.media_assets m where m.id = asset and m.purpose = 'slot' and m.deleted_at is null for update;
  if not found then
    raise exception 'Nothing here yet.' using errcode = 'P0002';
  end if;
  select string_agg(s.key, ',' order by s.key) into used from public.image_slots s
   where s.draft_asset_id = asset or s.published_asset_id = asset;
  if used is not null then
    raise exception 'in-use' using errcode = 'RT423', detail = used;
  end if;
  update public.media_assets m set deleted_at = now() where m.id = asset;
end
$$;
revoke all on function public.delete_image_asset(uuid) from public, anon;
grant execute on function public.delete_image_asset(uuid) to authenticated;

-- The public read (anon, cached by the app per page): published images whose asset is finished.
create or replace function public.published_images()
returns table (key text, page text, asset_id uuid, width integer, alt text, focal_x numeric, focal_y numeric)
language sql stable security definer set search_path = '' as $$
  select s.key, s.page, s.published_asset_id, private.top_width(m.variants), s.published_alt,
         s.published_focal_x, s.published_focal_y
    from public.image_slots s
    join public.media_assets m on m.id = s.published_asset_id and m.status = 'ready'
   order by s.key
$$;
revoke all on function public.published_images() from public;
grant execute on function public.published_images() to anon, authenticated;

-- ---------- publish_page: a page's copy and images in one transaction (D39) -----------------------------------
-- Replaces 0006's version. Owner only. Returns every key that went live (copy keys, then slot keys).
create or replace function public.publish_page(copy_page text)
returns setof text language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if not private.is_owner() then
    raise exception 'Only the owner can publish.' using errcode = '42501';
  end if;
  if not (private.copy_page_valid(copy_page) or private.image_page_valid(copy_page)) then
    raise exception 'Nothing here yet.' using errcode = '22023';
  end if;
  for r in select c.key, c.draft_value from public.site_copy c
            where c.page = copy_page and c.draft_value is distinct from c.published_value
            order by c.key for update loop
    insert into public.site_copy_revisions (key, page, value, published_by)
      values (r.key, copy_page, r.draft_value, (select auth.uid()));
    update public.site_copy c set published_value = r.draft_value, published_at = now() where c.key = r.key;
    return next r.key;
  end loop;
  for r in select s.key, s.draft_asset_id, s.draft_alt, s.draft_focal_x, s.draft_focal_y from public.image_slots s
            where s.page = copy_page
              and (s.draft_asset_id, s.draft_alt, s.draft_focal_x, s.draft_focal_y)
                  is distinct from (s.published_asset_id, s.published_alt, s.published_focal_x, s.published_focal_y)
            order by s.key for update loop
    insert into public.image_slot_revisions (key, page, asset_id, alt, focal_x, focal_y, published_by)
      values (r.key, copy_page, r.draft_asset_id, r.draft_alt, r.draft_focal_x, r.draft_focal_y, (select auth.uid()));
    update public.image_slots s
       set published_asset_id = r.draft_asset_id, published_alt = r.draft_alt,
           published_focal_x = r.draft_focal_x, published_focal_y = r.draft_focal_y, published_at = now()
     where s.key = r.key;
    return next r.key;
  end loop;
end
$$;
revoke all on function public.publish_page(text) from public, anon;
grant execute on function public.publish_page(text) to authenticated;

-- ---------- 5. Profile photos ---------------------------------------------------------------------------------
-- D43: the member's own client writes profiles.avatar_url (column grant, 0004). It may only name a finished profile
-- photo that the profile's own member uploaded, at the address the app serves it from (/img/a/<id>/<width>.webp, D53),
-- with a width the photo was really encoded at. The service role and the
-- database owner are not checked, as in guard_r2_key. Security invoker on purpose: current_user is the caller's role,
-- and the member reads their own media_assets rows through RLS.
create or replace function private.guard_avatar()
returns trigger language plpgsql set search_path = '' as $$
declare
  -- Prefixed: an unqualified `width` would be ambiguous with media_assets.width inside the query below (42702).
  v_asset uuid;
  v_width integer;
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if new.avatar_url is null or (tg_op = 'UPDATE' and new.avatar_url is not distinct from old.avatar_url) then
    return new;
  end if;
  if new.avatar_url !~ '^/img/a/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[1-9][0-9]{0,4}\.webp$' then
    raise exception 'That photo could not be used.' using errcode = '42501';
  end if;
  v_asset := substring(new.avatar_url from 8 for 36)::uuid;
  v_width := substring(new.avatar_url from 45 for (char_length(new.avatar_url) - 49))::integer;
  if not exists (select 1 from public.media_assets m
                  where m.id = v_asset and m.purpose = 'avatar' and m.status = 'ready' and m.deleted_at is null
                    and m.created_by = new.id
                    and exists (select 1 from jsonb_array_elements(m.variants) e where (e->>'width')::integer = v_width)) then
    raise exception 'That photo could not be used.' using errcode = '42501';
  end if;
  return new;
end
$$;
revoke all on function private.guard_avatar() from public, anon, authenticated;
drop trigger if exists trg_20_avatar on public.profiles;
create trigger trg_20_avatar before insert or update of avatar_url on public.profiles
  for each row execute function private.guard_avatar();

-- ---------- 6. Database-driven cache invalidation (0013) ------------------------------------------------------
do $$
begin
  if to_regprocedure('private.notify_revalidate()') is not null then
    execute 'drop trigger if exists trg_95_revalidate on public.image_slots';
    execute 'create trigger trg_95_revalidate after insert or update or delete on public.image_slots
               for each statement execute function private.notify_revalidate()';
  end if;
end
$$;

insert into private.schema_migrations (version) values ('0014') on conflict (version) do nothing;
