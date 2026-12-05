-- ============================================================================================================
-- 0006_site_copy.sql
-- Purpose : site copy stored as overrides of the code registry, drafted by staff and published by the owner
--           (PLAN.md Sprint 5.5b, D39). A missing row, or a null value, means "use the code default" in lib/copy.ts.
--           1. public.site_copy: one row per edited key, with its draft and its published value. No seed.
--           2. public.site_copy_revisions: every published change, append-only.
--           3. RLS and grants: everyone reads key, page and published_value only. Nobody writes the tables directly;
--              every write goes through the functions below, run with the signed-in user's client (D37).
--           4. public.save_copy_draft(key, page, value, expected): staff save a draft, refused (RT409) when the row
--              changed since the editor loaded it.
--           5. public.admin_site_copy(page): staff read drafts (members and anon can't see draft_value).
--           6. public.publish_page(page): owner only. Publishes a page's changed drafts in one transaction and
--              writes one revision per key.
--           7. public.discard_page(page): staff reset a page's drafts to what is published.
--           8. public.restore_revision(id): staff write a revision back as a new draft. It never goes live directly.
--           9. Drops public.pages (superseded by D39; it never held data and the app never read it).
-- Requires: 0000–0005. Independent of 0007 and 0008: it runs after them in the run order because it was written later.
-- Re-run  : safe (if not exists, create or replace, drop … if exists before create; grants are idempotent).
-- Rollback: supabase/rollback/0006_site_copy.down.sql
-- Errors  : 42501 not allowed, P0002 not found, 22023 bad argument, 23514 too long or a bad key, RT409 the copy
--           changed since it was loaded. lib/backend/errors.ts turns each into a plain sentence.
-- Pages   : the list in the page checks below is lib/copy.ts COPY_PAGES without 'admin' (admin text isn't editable);
--           tests/copy-registry.test.ts fails if they drift apart.
-- ============================================================================================================

-- ---------- 1. Copy -------------------------------------------------------------------------------------------
-- updated_at is the draft's version: it changes when draft_value changes, never on publish, so an editor's
-- open draft isn't made stale by someone publishing an unrelated change.
create table if not exists public.site_copy (
  key             text primary key
                  check (char_length(key) <= 100 and key ~ '^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9]+)+$'),
  page            text not null
                  check (page in ('global','home','philosophy','about','listen','courses','coaching','contact',
                                  'sign-in','privacy','terms','disclaimer','refunds')),
  draft_value     text check (char_length(draft_value) <= 50000),
  published_value text check (char_length(published_value) <= 50000),
  updated_by      uuid references public.profiles (id) on delete set null,
  updated_at      timestamptz not null default now(),
  published_at    timestamptz,
  created_at      timestamptz not null default now()
);
create index if not exists site_copy_page_idx       on public.site_copy (page);
create index if not exists site_copy_updated_by_idx on public.site_copy (updated_by);

-- ---------- 2. Revisions --------------------------------------------------------------------------------------
create table if not exists public.site_copy_revisions (
  id           bigint generated always as identity primary key,
  key          text not null check (char_length(key) <= 100),
  page         text not null check (char_length(page) <= 40),
  value        text check (char_length(value) <= 50000),
  published_by uuid references public.profiles (id) on delete set null,
  published_at timestamptz not null default now()
);
create index if not exists site_copy_revisions_key_idx          on public.site_copy_revisions (key, id desc);
create index if not exists site_copy_revisions_page_idx         on public.site_copy_revisions (page, id desc);
create index if not exists site_copy_revisions_published_by_idx on public.site_copy_revisions (published_by);

-- Append-only, for everyone including the database owner. The one update allowed is the profile foreign key
-- clearing published_by when a profile is deleted.
create or replace function private.revisions_append_only()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.published_by is null
     and (to_jsonb(new) - 'published_by') = (to_jsonb(old) - 'published_by') then
    return new;
  end if;
  raise exception 'Copy history can''t be changed.' using errcode = '42501';
end
$$;
revoke all on function private.revisions_append_only() from public, anon, authenticated;
drop trigger if exists trg_10_append_only on public.site_copy_revisions;
create trigger trg_10_append_only before update or delete on public.site_copy_revisions
  for each row execute function private.revisions_append_only();

-- The draft's version and author are set by the database, whoever writes.
create or replace function private.stamp_copy_draft()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.updated_at := now();
    new.updated_by := (select auth.uid());
  elsif new.draft_value is distinct from old.draft_value then
    new.updated_at := now();
    new.updated_by := (select auth.uid());
  else
    new.updated_at := old.updated_at;   -- publishing, or a deleted profile clearing updated_by, isn't a new draft
  end if;
  new.page := coalesce(old.page, new.page);   -- a key never moves page (a renamed key needs a migration)
  return new;
end
$$;
revoke all on function private.stamp_copy_draft() from public, anon, authenticated;
drop trigger if exists trg_20_stamp_draft on public.site_copy;
create trigger trg_20_stamp_draft before insert or update on public.site_copy
  for each row execute function private.stamp_copy_draft();

-- ---------- 3. RLS and grants ---------------------------------------------------------------------------------
alter table public.site_copy           enable row level security;
alter table public.site_copy_revisions enable row level security;

revoke all on public.site_copy, public.site_copy_revisions from anon, authenticated;
-- Published values are public. Drafts, authors and versions are never granted to the Data API roles: staff read
-- them through admin_site_copy(). Column grants apply per role, and members are `authenticated` like staff (D35).
grant select (key, page, published_value) on public.site_copy to anon, authenticated;
grant select on public.site_copy_revisions to authenticated;

drop policy if exists site_copy_select on public.site_copy;
create policy site_copy_select on public.site_copy for select to anon, authenticated using (true);
drop policy if exists site_copy_revisions_select on public.site_copy_revisions;
create policy site_copy_revisions_select on public.site_copy_revisions for select to authenticated
  using ((select private.is_staff()));

-- Shared checks for the functions below.
create or replace function private.copy_page_valid(p text)
returns boolean language sql immutable set search_path = '' as $$
  select p in ('global','home','philosophy','about','listen','courses','coaching','contact',
               'sign-in','privacy','terms','disclaimer','refunds')
$$;
revoke all on function private.copy_page_valid(text) from public, anon, authenticated;

-- ---------- 4. Save a draft ----------------------------------------------------------------------------------
-- expected is the updated_at the editor loaded, or null when the key had no row then. Returns the new version.
-- value null means "back to the code default" for the draft. Per-key limits and markdown rules are checked by the
-- server action against the registry first (D39 §6); the table checks the hard cap and the key format.
create or replace function public.save_copy_draft(copy_key text, copy_page text, value text, expected timestamptz)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v timestamptz;
begin
  if not private.is_staff() then
    raise exception 'This area is for the team only.' using errcode = '42501';
  end if;
  if not private.copy_page_valid(copy_page) then
    raise exception 'Nothing here yet.' using errcode = '22023';
  end if;
  if expected is null then
    insert into public.site_copy (key, page, draft_value) values (copy_key, copy_page, save_copy_draft.value)
      on conflict (key) do nothing
      returning updated_at into v;
  else
    update public.site_copy c set draft_value = save_copy_draft.value
      where c.key = copy_key and c.page = copy_page and c.updated_at = expected
      returning c.updated_at into v;
  end if;
  if v is null then
    raise exception 'This text changed since you opened it.' using errcode = 'RT409';
  end if;
  return v;
end
$$;
revoke all on function public.save_copy_draft(text, text, text, timestamptz) from public, anon;
grant execute on function public.save_copy_draft(text, text, text, timestamptz) to authenticated;

-- ---------- 5. Staff read drafts ------------------------------------------------------------------------------
create or replace function public.admin_site_copy(copy_page text)
returns table (key text, page text, draft_value text, published_value text, updated_at timestamptz,
               updated_by uuid, published_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_staff() then
    raise exception 'This area is for the team only.' using errcode = '42501';
  end if;
  return query select c.key, c.page, c.draft_value, c.published_value, c.updated_at, c.updated_by, c.published_at
    from public.site_copy c where c.page = copy_page order by c.key;
end
$$;
revoke all on function public.admin_site_copy(text) from public, anon;
grant execute on function public.admin_site_copy(text) to authenticated;

-- ---------- 6. Publish a page ---------------------------------------------------------------------------------
-- Owner only (D3, D39). Every changed key of the page is published and recorded, or none is. Returns the keys.
-- Sprint 5.6 adds the page's image slots to the same transaction.
create or replace function public.publish_page(copy_page text)
returns setof text language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if not private.is_owner() then
    raise exception 'Only the owner can publish.' using errcode = '42501';
  end if;
  if not private.copy_page_valid(copy_page) then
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
end
$$;
revoke all on function public.publish_page(text) from public, anon;
grant execute on function public.publish_page(text) to authenticated;

-- ---------- 7. Discard a page's drafts ------------------------------------------------------------------------
create or replace function public.discard_page(copy_page text)
returns setof text language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if not private.is_staff() then
    raise exception 'This area is for the team only.' using errcode = '42501';
  end if;
  if not private.copy_page_valid(copy_page) then
    raise exception 'Nothing here yet.' using errcode = '22023';
  end if;
  for r in update public.site_copy c set draft_value = c.published_value
            where c.page = copy_page and c.draft_value is distinct from c.published_value
            returning c.key loop
    return next r.key;
  end loop;
end
$$;
revoke all on function public.discard_page(text) from public, anon;
grant execute on function public.discard_page(text) to authenticated;

-- ---------- 8. Restore a revision as a draft ------------------------------------------------------------------
create or replace function public.restore_revision(revision bigint)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  r public.site_copy_revisions%rowtype;
  v timestamptz;
begin
  if not private.is_staff() then
    raise exception 'This area is for the team only.' using errcode = '42501';
  end if;
  select * into r from public.site_copy_revisions s where s.id = revision;
  if not found then
    raise exception 'Nothing here yet.' using errcode = 'P0002';
  end if;
  insert into public.site_copy (key, page, draft_value) values (r.key, r.page, r.value)
    on conflict (key) do update set draft_value = excluded.draft_value
    returning updated_at into v;
  return v;
end
$$;
revoke all on function public.restore_revision(bigint) from public, anon;
grant execute on function public.restore_revision(bigint) to authenticated;

-- ---------- 9. Drop public.pages ------------------------------------------------------------------------------
-- D39 supersedes it. 0002–0004 no longer create it; this removes it where it already exists. It is refused, not
-- forced, if a row was ever written, so no text is lost: move the rows to site_copy first.
do $$
begin
  if to_regclass('public.pages') is not null then
    if exists (select 1 from public.pages) then
      raise exception 'public.pages holds rows. Move their text to site_copy before running 0006.' using errcode = '55000';
    end if;
    drop table public.pages;
  end if;
end
$$;

insert into private.schema_migrations (version) values ('0006') on conflict (version) do nothing;
