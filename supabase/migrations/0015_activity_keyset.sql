-- ============================================================================================================
-- 0015_activity_keyset.sql
-- Purpose : Admin → Activity pages through the audit log by keyset, 25 rows at a time, newest first.
--           1. audit_log_created_id_idx on private.audit_log (created_at desc, id desc): the exact order the page
--              reads, so each page is an index range scan however long the log grows. It replaces 0003's
--              audit_log_created_idx (created_at desc), which it covers.
--           2. public.admin_activity_page(max_rows, before_at, before_id): rows strictly after the cursor in
--              (created_at desc, id desc) order. No offset. `before_at` alone (no id) means "older than this time",
--              for a date filter's upper bound. Owner only (42501), like 0008's admin_activity, and it returns the
--              same columns: ids, actions, tables, field names and times, never a diff's values.
--           0008's admin_activity(int, bigint) stays as it is (its pgTAP still calls it); the app no longer uses it.
-- Requires: 0000-0008.
-- Re-run  : safe (if not exists, create or replace, drop index if exists).
-- Rollback: supabase/rollback/0015_activity_keyset.down.sql
-- D45     : 0000-0014 are not edited; this file changes them forward.
-- ============================================================================================================

create index if not exists audit_log_created_id_idx on private.audit_log (created_at desc, id desc);
drop index if exists private.audit_log_created_idx;

create or replace function public.admin_activity_page(max_rows int default 25, before_at timestamptz default null,
  before_id bigint default null)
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
    where admin_activity_page.before_at is null
       or (admin_activity_page.before_id is null and a.created_at < admin_activity_page.before_at)
       or (a.created_at, a.id) < (admin_activity_page.before_at, admin_activity_page.before_id)
    order by a.created_at desc, a.id desc
    limit least(greatest(coalesce(admin_activity_page.max_rows, 25), 1), 200);
end
$$;
comment on function public.admin_activity_page(int, timestamptz, bigint) is
  'Admin → Activity, newest first by (created_at, id); pass the last row''s created_at and id for the next page. Owner only.';
revoke all on function public.admin_activity_page(int, timestamptz, bigint) from public, anon;
grant execute on function public.admin_activity_page(int, timestamptz, bigint) to authenticated;

insert into private.schema_migrations (version) values ('0015') on conflict (version) do nothing;
