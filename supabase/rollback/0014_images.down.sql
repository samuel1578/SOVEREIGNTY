-- ============================================================================================================
-- rollback/0014_images.down.sql — undoes 0014_images.sql and puts back 0006's publish_page (copy only).
-- Re-run : safe (if exists).
-- Warning: deletes every image slot edit, its history and the asset records. Objects already in R2 are not removed.
--          Profile photo addresses are cleared first, because they point at the asset records. With mocks off the
--          image screens and profile photos fail (an error state with a retry) until 0014 is applied again.
-- ============================================================================================================

drop trigger if exists trg_95_revalidate on public.image_slots;
drop trigger if exists trg_20_avatar on public.profiles;
drop function if exists private.guard_avatar();
update public.profiles set avatar_url = null where avatar_url like '/img/a/%';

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

drop function if exists public.published_images();
drop function if exists public.delete_image_asset(uuid);
drop function if exists public.admin_image_history(text);
drop function if exists public.admin_image_slots();
drop function if exists public.discard_image_draft(text);
drop function if exists public.save_image_draft(text, text, uuid, text, numeric, numeric, boolean);
drop function if exists private.slot_asset_usable(text, uuid);
drop table if exists public.image_slot_revisions;
drop table if exists public.image_slots;
drop function if exists private.stamp_image_draft();
drop function if exists private.top_width(jsonb);
drop function if exists public.claim_image_upload(uuid);
drop trigger if exists trg_10_limit on public.media_assets;
drop function if exists private.limit_media_uploads();
drop table if exists public.media_assets;
drop function if exists private.image_page_valid(text);
drop function if exists private.can_edit_images();

delete from private.schema_migrations where version = '0014';
