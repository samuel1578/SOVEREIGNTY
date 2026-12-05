-- ============================================================================================================
-- rollback/0006_site_copy.down.sql — undoes 0006_site_copy.sql.
-- Run    : in the SQL Editor, newest first: after 0008_cms.down.sql and 0007_staff_sessions.down.sql if you are
--          rolling those back too (0006 is independent of both, so it can also be rolled back alone).
-- Re-run : safe (if exists / if not exists).
-- WARNING: this deletes every copy edit and its history. The site falls back to the code defaults in lib/copy.ts.
--          To keep them, export first: select * from public.site_copy; select * from public.site_copy_revisions;
--          With mocks off, saving, publishing and restoring copy fail ("Something went wrong") until 0006 is applied
--          again or the app is rolled back to before Sprint 5.5b.
-- It recreates public.pages exactly as 0002–0004 created it before 5.5b (empty; nothing ever read it).
-- ============================================================================================================

drop function if exists public.restore_revision(bigint);
drop function if exists public.discard_page(text);
drop function if exists public.publish_page(text);
drop function if exists public.admin_site_copy(text);
drop function if exists public.save_copy_draft(text, text, text, timestamptz);
drop table if exists public.site_copy_revisions;
drop table if exists public.site_copy;
drop function if exists private.copy_page_valid(text);
drop function if exists private.stamp_copy_draft();
drop function if exists private.revisions_append_only();

-- ---------- public.pages, as before 0006 (0002 table, 0003 indexes and triggers, 0004 grants and policies) ----
create table if not exists public.pages (
  slug       text primary key check (slug in ('home', 'philosophy', 'about', 'privacy', 'terms', 'disclaimer', 'refunds')),
  title      text not null default '' check (char_length(title) <= 300),
  body_md    text not null default '' check (char_length(body_md) <= 50000),
  seo        jsonb not null default '{}'::jsonb,
  status     public.content_status not null default 'draft',
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.pages enable row level security;
create index if not exists pages_status_idx     on public.pages (status);
create index if not exists pages_updated_by_idx on public.pages (updated_by);
drop trigger if exists trg_90_updated_at on public.pages;
create trigger trg_90_updated_at before update on public.pages for each row execute function private.set_updated_at();
drop trigger if exists trg_audit on public.pages;
create trigger trg_audit after insert or update or delete on public.pages for each row execute function private.audit();
revoke all on public.pages from anon, authenticated;
grant select on public.pages to anon, authenticated;
grant insert, update, delete on public.pages to authenticated;
drop policy if exists pages_select on public.pages;
create policy pages_select on public.pages for select to anon, authenticated
  using (status = 'published' or (select private.is_staff()));
drop policy if exists pages_write on public.pages;
create policy pages_write on public.pages for all to authenticated
  using ((select private.is_owner())) with check ((select private.is_owner()));

delete from private.schema_migrations where version = '0006';
