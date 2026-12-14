-- ============================================================================================================
-- supabase/tests/0014_images.test.sql
-- Migration 0014: site images and profile photos (PLAN.md Sprints 5.6 and 5.7, D39, D43, D53).
-- Proves:
--   media_assets is readable by its uploader (and site images by the owner), insertable only with the declared
--   columns, never updatable or deletable through the Data API, and capped at 5 open uploads per person and 20 new
--   rows an hour for a member, 60 for staff (the database owner and the service role are not capped); cleaned_at is the server's alone; a
--   pending row is claimed once, by its uploader, while in date (RT410 otherwise); slots are written only through
--   the functions, which are the owner's (D23); a deleted image can be put back only into a slot whose history holds
--   it (the slot_asset_usable fix: the parameter, not media_assets.slot_key, names the slot); publish_page publishes a
--   page's copy and images in one transaction; an image a slot uses can't be deleted (RT423, keys in DETAIL), and
--   only the owner deletes, even if image rights are later given to other staff; the two
--   functions that race take row locks; profiles.avatar_url names only the member's own finished photo at
--   /img/a/<id>/<width>.webp with a width it was encoded at; image_slots expires the cache (0013).
-- Run   : in the SQL Editor of the DEV project, after migrations 0000-0014 (the seed is optional).
--         Self-contained; everything it creates is rolled back. "All pass" = the run ends with no error. A
--         failure raises "N test(s) failed" (finish(true)); see supabase/tests/README.md.
-- ============================================================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(130);

-- ---------- Fixture (as the database owner; everything is rolled back) -----------------------------------------
insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('00000000-0000-4000-a014-000000000001', 'rts-test-owner-0014@example.test',     'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a014-000000000002', 'rts-test-assistant-0014@example.test', 'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a014-000000000003', 'rts-test-member-a-0014@example.test',  'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a014-000000000004', 'rts-test-member-b-0014@example.test',  'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a014-000000000005', 'rts-test-member-c-0014@example.test',  'authenticated', 'authenticated', '{}'),
  ('00000000-0000-4000-a014-000000000006', 'rts-test-member-d-0014@example.test',  'authenticated', 'authenticated', '{}');
update public.profiles set role = 'owner'     where id = '00000000-0000-4000-a014-000000000001';
update public.profiles set role = 'assistant' where id = '00000000-0000-4000-a014-000000000002';
-- Unpublished edits already in DEV on the pages used here would change what publish_page returns: put them back
-- to their published values (rolled back with everything else).
update public.site_copy set draft_value = published_value where page in ('about', 'contact');
update public.image_slots set draft_asset_id = published_asset_id, draft_alt = published_alt,
       draft_focal_x = published_focal_x, draft_focal_y = published_focal_y where page in ('about', 'contact');

-- Assets. c014-…0a* site images, …0b* profile photos. Finished ones have their variants.
insert into public.media_assets (id, purpose, slot_key, status, original_name, mime, bytes, width, height, variants, sha256, created_by, deleted_at) values
  -- ready site images
  ('00000000-0000-4000-c014-0000000000a1', 'slot', 'rtsTest.about1', 'ready', 'one.jpg', 'image/webp', 1000, 1600, 1000,
   '[{"width":640,"bytes":100},{"width":1600,"bytes":400}]', repeat('a', 64), '00000000-0000-4000-a014-000000000001', null),
  ('00000000-0000-4000-c014-0000000000a2', 'slot', 'rtsTest.about1', 'ready', 'two.jpg', 'image/webp', 1000, 1600, 1000,
   '[{"width":640,"bytes":100},{"width":1600,"bytes":400}]', repeat('b', 64), '00000000-0000-4000-a014-000000000001', null),
  ('00000000-0000-4000-c014-0000000000a3', 'slot', 'rtsTest.about1', 'ready', 'three.jpg', 'image/webp', 1000, 1600, 1000,
   '[{"width":640,"bytes":100}]', repeat('c', 64), '00000000-0000-4000-a014-000000000001', null),
  -- not finished
  ('00000000-0000-4000-c014-0000000000a4', 'slot', 'rtsTest.about1', 'pending', 'pending.jpg', 'image/jpeg', 1000, null, null,
   '[]', null, '00000000-0000-4000-a014-000000000001', null),
  ('00000000-0000-4000-c014-0000000000a5', 'slot', 'rtsTest.about1', 'failed', 'failed.jpg', 'image/jpeg', 1000, null, null,
   '[]', null, '00000000-0000-4000-a014-000000000001', null),
  -- deleted site images: a6 was uploaded for about1 but published only in tier1; a7 published only in about1
  ('00000000-0000-4000-c014-0000000000a6', 'slot', 'rtsTest.about1', 'ready', 'moved.jpg', 'image/webp', 1000, 1600, 1000,
   '[{"width":640,"bytes":100}]', repeat('d', 64), '00000000-0000-4000-a014-000000000001', now()),
  ('00000000-0000-4000-c014-0000000000a7', 'slot', 'rtsTest.about1', 'ready', 'stayed.jpg', 'image/webp', 1000, 1600, 1000,
   '[{"width":640,"bytes":100}]', repeat('e', 64), '00000000-0000-4000-a014-000000000001', now()),
  -- only in a revision (deletable)
  ('00000000-0000-4000-c014-0000000000a8', 'slot', 'rtsTest.contact1', 'ready', 'old.jpg', 'image/webp', 1000, 1600, 1000,
   '[{"width":640,"bytes":100}]', repeat('f', 64), '00000000-0000-4000-a014-000000000001', null),
  -- profile photos
  ('00000000-0000-4000-c014-0000000000b1', 'avatar', null, 'ready', 'me.jpg', 'image/webp', 1000, 320, 320,
   '[{"width":320,"bytes":100}]', repeat('1', 64), '00000000-0000-4000-a014-000000000003', null),
  ('00000000-0000-4000-c014-0000000000b2', 'avatar', null, 'pending', 'me2.jpg', 'image/jpeg', 1000, null, null,
   '[]', null, '00000000-0000-4000-a014-000000000003', null),
  ('00000000-0000-4000-c014-0000000000b3', 'avatar', null, 'ready', 'gone.jpg', 'image/webp', 1000, 320, 320,
   '[{"width":320,"bytes":100}]', repeat('2', 64), '00000000-0000-4000-a014-000000000003', now()),
  ('00000000-0000-4000-c014-0000000000b4', 'avatar', null, 'ready', 'b.jpg', 'image/webp', 1000, 320, 320,
   '[{"width":320,"bytes":100}]', repeat('3', 64), '00000000-0000-4000-a014-000000000004', null);
insert into public.image_slot_revisions (key, page, asset_id, alt, published_by) values
  ('rtsTest.tier1',    'courses', '00000000-0000-4000-c014-0000000000a6', 'Moved',  '00000000-0000-4000-a014-000000000001'),
  ('rtsTest.about1',   'about',   '00000000-0000-4000-c014-0000000000a7', 'Stayed', '00000000-0000-4000-a014-000000000001'),
  ('rtsTest.contact1', 'contact', '00000000-0000-4000-c014-0000000000a8', 'Old',    '00000000-0000-4000-a014-000000000001');
-- A copy draft on the About page, published together with its images.
insert into public.site_copy (key, page, draft_value, published_value)
  values ('rtsTest.aboutCopy', 'about', 'New words', 'Old words');

-- ---------- Schema (1-5) ----------------------------------------------------------------------------------------
select ok((select bool_and(c.relrowsecurity) from pg_class c
  where c.oid in ('public.media_assets'::regclass, 'public.image_slots'::regclass, 'public.image_slot_revisions'::regclass))
  and (select count(*) from pg_class c where c.oid in ('public.media_assets'::regclass, 'public.image_slots'::regclass,
       'public.image_slot_revisions'::regclass)) = 3,
  '1: the three tables exist with row level security on');
select is((select array_agg(p order by p) from unnest(array['home','philosophy','listen','courses','coaching','about','contact',
  'sign-in','library','admin','nope','global','privacy']) p where private.image_page_valid(p)),
  array['about','admin','coaching','contact','courses','home','library','listen','philosophy','sign-in'],
  '2: a slot is published with one of exactly ten pages');
select is((select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where (n.nspname, p.proname) in (('public','claim_image_upload'),('public','save_image_draft'),('public','discard_image_draft'),
        ('public','admin_image_slots'),('public','admin_image_history'),('public','delete_image_asset'),('public','published_images'),
        ('public','publish_page'),('private','slot_asset_usable'),('private','can_edit_images'))
    and p.prosecdef and p.proconfig @> array['search_path=""']),
  array['admin_image_history','admin_image_slots','can_edit_images','claim_image_upload','delete_image_asset',
        'discard_image_draft','publish_page','published_images','save_image_draft','slot_asset_usable'],
  '3: every function that reads or writes for the caller runs as its owner, with an empty search_path');
select ok((select bool_and(not p.prosecdef and p.proconfig @> array['search_path=""']) from pg_proc p
  where p.oid in ('private.guard_avatar()'::regprocedure, 'private.limit_media_uploads()'::regprocedure)),
  '3: the avatar guard and the upload limit run as the caller (they read current_user), with an empty search_path');
select ok(not has_function_privilege('anon', 'public.claim_image_upload(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.save_image_draft(text, text, uuid, text, numeric, numeric, boolean)', 'execute')
  and not has_function_privilege('anon', 'public.discard_image_draft(text)', 'execute')
  and not has_function_privilege('anon', 'public.admin_image_slots()', 'execute')
  and not has_function_privilege('anon', 'public.admin_image_history(text)', 'execute')
  and not has_function_privilege('anon', 'public.delete_image_asset(uuid)', 'execute'),
  '4: anon can run none of the editing functions');
select ok(has_function_privilege('anon', 'public.published_images()', 'execute'), '5: anon can read the published images');

-- ---------- cleaned_at and the upload limits: grants (new) ------------------------------------------------------
select ok(not has_column_privilege('authenticated', 'public.media_assets', 'cleaned_at', 'insert')
  and not has_column_privilege('authenticated', 'public.media_assets', 'cleaned_at', 'update')
  and not has_column_privilege('anon', 'public.media_assets', 'cleaned_at', 'update'),
  'cleaned_at: no API role may write it');
select lives_ok($sql$ update public.media_assets set cleaned_at = now() where id = '00000000-0000-4000-c014-0000000000a5' $sql$,
  'cleaned_at: the database owner (and the sweep, with the service role) sets it');
select ok(exists (select 1 from pg_trigger where tgname = 'trg_10_limit' and tgrelid = 'public.media_assets'::regclass
  and not tgisinternal), 'the upload limit trigger is on media_assets');

-- ---------- Locks (new) -----------------------------------------------------------------------------------------
-- The race itself needs two sessions; these prove the locks are taken, and the cases below that both functions
-- still succeed and refuse as before.
select ok(pg_get_functiondef('public.save_image_draft(text, text, uuid, text, numeric, numeric, boolean)'::regprocedure)
  ~ 'for share', 'save_image_draft locks the asset FOR SHARE before saving');
select ok(pg_get_functiondef('public.delete_image_asset(uuid)'::regprocedure) ~ 'for update',
  'delete_image_asset locks the asset FOR UPDATE before reading the slots');

-- ---------- anon (6, 20, 21, 22, 25) ----------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok($sql$ select count(*) from public.media_assets $sql$, '42501', null, '6: anon cannot read media_assets');
select throws_ok($sql$ select public.claim_image_upload('00000000-0000-4000-c014-0000000000a4') $sql$, '42501', null,
  '20: anon cannot claim an upload');
select lives_ok($sql$ select key, page, decorative, published_asset_id, published_alt, published_focal_x, published_focal_y
  from public.image_slots $sql$, '21: anon reads the published columns of image_slots');
select throws_ok($sql$ select draft_asset_id from public.image_slots $sql$, '42501', null, '22: anon cannot read a draft');
select throws_ok($sql$ select updated_by from public.image_slots $sql$, '42501', null, '22: anon cannot read who edited a slot');
select throws_ok($sql$ select count(*) from public.image_slot_revisions $sql$, '42501', null, '25: anon cannot read the image history');
select throws_ok($sql$ insert into public.image_slots (key, page) values ('rtsTest.anon', 'about') $sql$, '42501', null,
  '24: anon cannot write image_slots');

-- ---------- Member A (7, 8, 11, 12, 13, 23, 24, 25, 28, 35, 47) ----------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a014-000000000003', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into public.media_assets (purpose, original_name, mime, bytes) values ('avatar', 'new.jpg', 'image/jpeg', 2048);
select ok((select created_by = '00000000-0000-4000-a014-000000000003' and status = 'pending'
  and expires_at between now() + interval '59 minutes' and now() + interval '1 hour'
  from public.media_assets where original_name = 'new.jpg'),
  '7: a member creates a profile photo upload: theirs, pending, for one hour');
select throws_ok($sql$ insert into public.media_assets (purpose, slot_key, original_name, mime, bytes)
  values ('slot', 'rtsTest.about1', 'x.jpg', 'image/jpeg', 10) $sql$, '42501', null, '8: a member cannot upload a site image');
select throws_ok($sql$ insert into public.media_assets (purpose, original_name, mime, bytes, status)
  values ('avatar', 'x.jpg', 'image/jpeg', 10, 'ready') $sql$, '42501', null, '11: a member cannot set the status');
select throws_ok($sql$ insert into public.media_assets (purpose, original_name, mime, bytes, expires_at)
  values ('avatar', 'x.jpg', 'image/jpeg', 10, now() + interval '1 day') $sql$, '42501', null, '11: a member cannot set the expiry');
select throws_ok($sql$ insert into public.media_assets (purpose, original_name, mime, bytes, created_by)
  values ('avatar', 'x.jpg', 'image/jpeg', 10, '00000000-0000-4000-a014-000000000004') $sql$, '42501', null,
  '11: a member cannot upload in someone else''s name');
select throws_ok($sql$ insert into public.media_assets (purpose, original_name, mime, bytes, variants)
  values ('avatar', 'x.jpg', 'image/jpeg', 10, '[{"width":320}]') $sql$, '42501', null, '11: a member cannot set the variants');
select throws_ok($sql$ insert into public.media_assets (purpose, original_name, mime, bytes, cleaned_at)
  values ('avatar', 'x.jpg', 'image/jpeg', 10, now()) $sql$, '42501', null, 'a member cannot set cleaned_at');
select throws_ok($sql$ update public.media_assets set status = 'ready' where id = '00000000-0000-4000-c014-0000000000b2' $sql$,
  '42501', null, '12: a member cannot update an upload');
select throws_ok($sql$ delete from public.media_assets where id = '00000000-0000-4000-c014-0000000000b2' $sql$,
  '42501', null, '12: a member cannot delete an upload');
select is((select count(*)::int from public.media_assets where purpose = 'slot'), 0, '13: a member sees no site images');
select lives_ok($sql$ select key, page, published_asset_id, published_alt from public.image_slots $sql$,
  '23: a member reads the published columns, as anon does');
select throws_ok($sql$ select draft_alt from public.image_slots $sql$, '42501', null, '23: a member cannot read a draft');
select throws_ok($sql$ update public.image_slots set published_alt = 'x' $sql$, '42501', null, '24: a member cannot write image_slots');
select is((select count(*)::int from public.image_slot_revisions), 0, '25: a member sees no image history');
select throws_ok($sql$ select public.save_image_draft('rtsTest.about1', 'about', '00000000-0000-4000-c014-0000000000a1', 'x', 0.5, 0.5, false) $sql$,
  '42501', null, '28: a member cannot save a draft');
select throws_ok($sql$ select * from public.admin_image_slots() $sql$, '42501', null, '35: a member cannot list the drafts');
select throws_ok($sql$ select public.delete_image_asset('00000000-0000-4000-c014-0000000000a3') $sql$, '42501', null,
  '47: a member cannot delete an image');

-- ---------- Member B (13, 17) -----------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a014-000000000004', 'role', 'authenticated')::text, true);
set local role authenticated;
select is((select count(*)::int from public.media_assets where created_by = '00000000-0000-4000-a014-000000000003'), 0,
  '13: another member cannot see A''s uploads');
select throws_ok($sql$ select public.claim_image_upload('00000000-0000-4000-c014-0000000000b2') $sql$, 'RT410',
  'This upload link has expired or was already used. Please upload the file again.', '17: another member''s upload is refused');

-- ---------- Assistant (10, 19, 28, 34, 35, 39, 47) ----------------------------------------------------------------
reset role;
insert into public.media_assets (id, purpose, slot_key, original_name, mime, bytes, created_by)
  values ('00000000-0000-4000-c014-0000000000c2', 'slot', 'rtsTest.about1', 'asst.jpg', 'image/jpeg', 10, '00000000-0000-4000-a014-000000000002');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a014-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($sql$ insert into public.media_assets (purpose, slot_key, original_name, mime, bytes)
  values ('slot', 'rtsTest.about1', 'x.jpg', 'image/jpeg', 10) $sql$, '42501', null, '10: an assistant cannot upload a site image (D23)');
select throws_ok($sql$ select public.claim_image_upload('00000000-0000-4000-c014-0000000000c2') $sql$, 'RT410', null,
  '19: an assistant cannot claim a site image upload, even their own row');
select throws_ok($sql$ select public.save_image_draft('rtsTest.about1', 'about', '00000000-0000-4000-c014-0000000000a1', 'x', 0.5, 0.5, false) $sql$,
  '42501', null, '28: an assistant cannot save a draft');
select throws_ok($sql$ select public.discard_image_draft('rtsTest.about1') $sql$, '42501', null, '34: an assistant cannot discard a draft');
select throws_ok($sql$ select * from public.admin_image_history('rtsTest.about1') $sql$, '42501', null, '35: an assistant cannot read the history');
select throws_ok($sql$ select public.publish_page('about') $sql$, '42501', null, '39: an assistant cannot publish');
select throws_ok($sql$ select public.delete_image_asset('00000000-0000-4000-c014-0000000000a3') $sql$, '42501', null,
  '47: an assistant cannot delete an image');

-- ---------- Owner: uploads and claims (9, 13, 15, 16, 18, 24, 25) -----------------------------------------------
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a014-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into public.media_assets (purpose, slot_key, original_name, mime, bytes)
  values ('slot', 'rtsTest.about1', 'owner.jpg', 'image/jpeg', 4096);
select ok(exists (select 1 from public.media_assets where original_name = 'owner.jpg' and status = 'pending'),
  '9: the owner uploads a site image');
select is((select count(*)::int from public.media_assets where purpose = 'avatar' and created_by = '00000000-0000-4000-a014-000000000003'), 0,
  '13: the owner sees site images but not a member''s profile photo');
select is((select status from public.media_assets m where m.original_name = 'owner.jpg'), 'pending', '15: before the claim it is pending');
select results_eq($sql$ select * from public.claim_image_upload((select id from public.media_assets where original_name = 'owner.jpg')) $sql$,
  $$ values ('slot'::text, 'rtsTest.about1'::text, 'image/jpeg'::text, 4096::bigint) $$,
  '15: the owner claims their own pending upload and gets what was declared');
select is((select status from public.media_assets m where m.original_name = 'owner.jpg'), 'processing', '15: the claimed row is processing');
select throws_ok($sql$ select public.claim_image_upload((select id from public.media_assets where original_name = 'owner.jpg')) $sql$,
  'RT410', null, '16: a second claim of the same upload is refused');
select throws_ok($sql$ delete from public.image_slots $sql$, '42501', null, '24: the owner cannot write image_slots directly either');
select ok((select count(*) from public.image_slot_revisions where key like 'rtsTest.%') = 3, '25: the owner reads the image history');
reset role;
update public.media_assets set expires_at = now() - interval '1 minute' where id = '00000000-0000-4000-c014-0000000000a4';
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a014-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($sql$ select public.claim_image_upload('00000000-0000-4000-c014-0000000000a4') $sql$, 'RT410', null,
  '18: an expired upload is refused');

-- ---------- Owner: drafts (27, 29, 30, 31, 32, 33, 34, 35) ------------------------------------------------------
select lives_ok($sql$ select public.save_image_draft('rtsTest.about1', 'about', '00000000-0000-4000-c014-0000000000a1', 'Her', 0.2, 0.8, false) $sql$,
  '27: the owner saves a draft with a finished site image');
select is((select row(s.page, s.published_asset_id is null)::text from public.admin_image_slots() s where s.key = 'rtsTest.about1'),
  row('about', true)::text, '27: the draft is stored for the page, and nothing is published yet');
select throws_ok($sql$ select public.save_image_draft('rtsTest.about2', 'about', '00000000-0000-4000-c014-0000000000a4', 'x', 0.5, 0.5, false) $sql$,
  'P0002', null, '29: a pending upload cannot fill a slot');
select throws_ok($sql$ select public.save_image_draft('rtsTest.about2', 'about', '00000000-0000-4000-c014-0000000000a5', 'x', 0.5, 0.5, false) $sql$,
  'P0002', null, '29: a failed upload cannot fill a slot');
select throws_ok($sql$ select public.save_image_draft('rtsTest.about2', 'about', '00000000-0000-4000-c014-0000000000b1', 'x', 0.5, 0.5, false) $sql$,
  'P0002', null, '29: a profile photo cannot fill a slot');
-- 30. a6 was uploaded for about1 and published only in tier1; a7 was published only in about1. Both are deleted. A
-- deleted image may come back only into a slot whose history holds it, whatever slot it was uploaded for. Before the
-- fix, slot_key in slot_asset_usable meant media_assets.slot_key (the upload's slot), so both of these were wrong.
select lives_ok($sql$ select public.save_image_draft('rtsTest.tier1', 'courses', '00000000-0000-4000-c014-0000000000a6', 'Moved', 0.5, 0.5, false) $sql$,
  '30: a deleted image comes back into the slot whose history holds it');
select throws_ok($sql$ select public.save_image_draft('rtsTest.tier1', 'courses', '00000000-0000-4000-c014-0000000000a7', 'x', 0.5, 0.5, false) $sql$,
  'P0002', null, '30: a deleted image cannot go into a slot whose history does not hold it, even its upload slot''s neighbour');
select throws_ok($sql$ select public.save_image_draft('rtsTest.about1', 'nope', '00000000-0000-4000-c014-0000000000a1', 'x', 0.5, 0.5, false) $sql$,
  '22023', null, '31: an unknown page is refused');
select throws_ok($sql$ select public.save_image_draft('rtsTest.about1', 'about', '00000000-0000-4000-c014-0000000000a1', 'x', 1.5, 0.5, false) $sql$,
  '23514', null, '32: a focal point outside 0..1 is refused');
select throws_ok($sql$ select public.save_image_draft('rtsTest.about1', 'about', '00000000-0000-4000-c014-0000000000a1', repeat('x', 251), 0.5, 0.5, false) $sql$,
  '23514', null, '32: alt text over 250 characters is refused');
reset role;
alter table public.image_slots disable trigger trg_20_stamp_draft;
update public.image_slots set updated_at = now() - interval '1 day', updated_by = null where key = 'rtsTest.about1';
alter table public.image_slots enable trigger trg_20_stamp_draft;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a014-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($sql$ select public.save_image_draft('rtsTest.about1', 'about', '00000000-0000-4000-c014-0000000000a2', 'Her', 0.5, 0.5, false) $sql$,
  '33: a second save of the slot');
select is((select s.updated_at = now() from public.admin_image_slots() s where s.key = 'rtsTest.about1'), true,
  '33: the second save moves updated_at (the draft''s version) to now');
reset role;
select is((select updated_by from public.image_slots where key = 'rtsTest.about1'), '00000000-0000-4000-a014-000000000001'::uuid,
  '33: and records the owner as the editor');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a014-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select ok(exists (select 1 from public.admin_image_history('rtsTest.contact1') h where h.asset_id = '00000000-0000-4000-c014-0000000000a8'),
  '35: the owner reads a slot''s history');
select is((select count(*)::int from public.admin_image_history('rtsTest.about1')), 0,
  '35: a deleted image leaves the history list');

-- ---------- Owner: publish (36-42) ------------------------------------------------------------------------------
-- 41 first: about1's draft is fine, but about2 has a finished image with no alt text on a slot that is not
-- decorative, so publishing fails at about2; the copy published before it is rolled back too.
select lives_ok($sql$ select public.save_image_draft('rtsTest.about2', 'about', '00000000-0000-4000-c014-0000000000a3', '', 0.5, 0.5, false) $sql$,
  '41: a draft without alt text can be saved (it is checked when it is published)');
select throws_ok($sql$ select public.publish_page('about') $sql$, '23514', null, '41: publishing a slot without alt text fails');
select is((select published_value from public.site_copy where key = 'rtsTest.aboutCopy'), 'Old words',
  '41: and the page''s copy is not published either: copy and images go live together or not at all');
select lives_ok($sql$ select public.save_image_draft('rtsTest.about2', 'about', '00000000-0000-4000-c014-0000000000a3', 'Garden', 0.5, 0.5, false) $sql$,
  '41: the alt text is added');
select results_eq($sql$ select * from public.publish_page('about') $sql$,
  $$ values ('rtsTest.aboutCopy'::text), ('rtsTest.about1'::text), ('rtsTest.about2'::text) $$,
  '37: publishing returns the copy keys, then the slot keys');
select is((select row(s.published_asset_id, s.published_alt, s.published_focal_x)::text from public.image_slots s where s.key = 'rtsTest.about1'),
  row('00000000-0000-4000-c014-0000000000a2'::uuid, 'Her', 0.50::numeric(3,2))::text, '36: the published values are the draft''s');
select is((select count(*)::int from public.image_slot_revisions where key in ('rtsTest.about1', 'rtsTest.about2')), 3,
  '36: one revision for each slot that changed (about1 already had one)');
select is((select published_value from public.site_copy where key = 'rtsTest.aboutCopy'), 'New words', '36: the copy went live with them');
select is((select count(*)::int from public.publish_page('contact')), 0, '38: a page with nothing to publish returns nothing');
select is((select count(*)::int from public.image_slot_revisions where page = 'contact'), 1, '38: and writes no revision');
select lives_ok($sql$ select count(*) from public.publish_page('library') $sql$, '40: library has images and no copy page, and publishes');
select lives_ok($sql$ select count(*) from public.publish_page('admin') $sql$, '40: so does admin');
select throws_ok($sql$ select public.publish_page('nope') $sql$, '22023', null, '40: an unknown page is refused');
select lives_ok($sql$ select public.save_image_draft('rtsTest.about2', 'about', '00000000-0000-4000-c014-0000000000a1', 'Next', 0.5, 0.5, false) $sql$,
  '34: a new draft on a published slot');
select ok(public.discard_image_draft('rtsTest.about2'), '34: discarding it reports a change');
select is((select row(s.draft_asset_id, s.draft_alt)::text from public.admin_image_slots() s where s.key = 'rtsTest.about2'),
  row('00000000-0000-4000-c014-0000000000a3'::uuid, 'Garden')::text, '34: the draft is the published image again');

-- ---------- Owner: delete (43-46) -------------------------------------------------------------------------------
select lives_ok($sql$ select public.save_image_draft('rtsTest.contact2', 'contact', '00000000-0000-4000-c014-0000000000a1', 'x', 0.5, 0.5, false) $sql$,
  '43: a1 is now only in contact2''s draft');
select throws_ok($sql$ select public.delete_image_asset('00000000-0000-4000-c014-0000000000a1') $sql$, 'RT423', 'in-use',
  '43: an image a draft uses cannot be deleted');
select throws_ok($sql$ select public.delete_image_asset('00000000-0000-4000-c014-0000000000a3') $sql$, 'RT423', 'in-use',
  '44: an image a slot shows (published) cannot be deleted');
-- The slot keys travel in DETAIL (the app turns them into labels). pgTAP can't read DETAIL, so a temporary helper
-- does, called as the database owner with the owner's claims (delete_image_asset checks auth.uid(), not the role).
reset role;
create function pg_temp.delete_detail(a uuid) returns text language plpgsql as $f$
declare d text;
begin
  perform public.delete_image_asset(a);
  return null;
exception when sqlstate 'RT423' then
  get stacked diagnostics d = pg_exception_detail;
  return d;
end $f$;
select is(pg_temp.delete_detail('00000000-0000-4000-c014-0000000000a1'), 'rtsTest.contact2', '43: DETAIL names the draft''s slot');
select is(pg_temp.delete_detail('00000000-0000-4000-c014-0000000000a3'), 'rtsTest.about2', '44: DETAIL names the published slot');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a014-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($sql$ select public.delete_image_asset('00000000-0000-4000-c014-0000000000a8') $sql$,
  '45: an image only in a slot''s history can be deleted');
select ok((select deleted_at is not null from public.media_assets where id = '00000000-0000-4000-c014-0000000000a8'),
  '45: it is soft-deleted (the row and its R2 objects stay for the history)');
select throws_ok($sql$ select public.delete_image_asset('00000000-0000-4000-c014-0000000000a8') $sql$, 'P0002', null,
  '46: an image already deleted is not found');
select throws_ok($sql$ select public.delete_image_asset('00000000-0000-4000-c014-0000000000b1') $sql$, 'P0002', null,
  '46: a profile photo is not deleted this way');

-- ---------- 42: the public read -------------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select results_eq($sql$ select key, asset_id, width, alt from public.published_images() where key like 'rtsTest.%' order by key $sql$,
  $$ values ('rtsTest.about1'::text, '00000000-0000-4000-c014-0000000000a2'::uuid, 1600, 'Her'::text),
            ('rtsTest.about2'::text, '00000000-0000-4000-c014-0000000000a3'::uuid, 640, 'Garden'::text) $$,
  '42: anon reads the published images with their widest variant, and no draft');

-- ---------- 26: history is append-only --------------------------------------------------------------------------
reset role;
select throws_ok($sql$ update public.image_slot_revisions set alt = 'changed' where key = 'rtsTest.about1' $sql$, '42501', null,
  '26: even the database owner cannot change a revision');
select throws_ok($sql$ delete from public.image_slot_revisions where key = 'rtsTest.about1' $sql$, '42501', null,
  '26: or delete one');

-- ---------- 14: table checks ------------------------------------------------------------------------------------
select throws_ok($sql$ insert into public.media_assets (purpose, slot_key, original_name, mime, bytes, created_by)
  values ('avatar', 'rtsTest.about1', 'x.jpg', 'image/jpeg', 10, null) $sql$, '23514', null, '14: a profile photo has no slot');
select throws_ok($sql$ insert into public.media_assets (purpose, original_name, mime, bytes)
  values ('slot', 'x.jpg', 'image/jpeg', 10) $sql$, '23514', null, '14: a site image has a slot');
select throws_ok($sql$ insert into public.media_assets (purpose, original_name, mime, bytes)
  values ('avatar', 'x.jpg', 'image/jpeg', 15728641) $sql$, '23514', null, '14: the 15 MB cap is in the table');
select throws_ok($sql$ insert into public.media_assets (purpose, original_name, mime, bytes)
  values ('avatar', 'x.svg', 'image/svg+xml', 10) $sql$, '23514', null, '14: SVG is never stored');
select throws_ok($sql$ insert into public.media_assets (purpose, original_name, mime, bytes, status)
  values ('avatar', 'x.jpg', 'image/jpeg', 10, 'ready') $sql$, '23514', null, '14: ready means finished: variants, size and hash');
select ok((select expires_at <= created_at + interval '1 hour' from public.media_assets where id = '00000000-0000-4000-c014-0000000000a4'),
  '18: an expired row still meets the one-hour window check');

-- ---------- Profile photos (48-52 and the address format) ------------------------------------------------------
update public.profiles set avatar_url = '/legacy/photo.png' where id = '00000000-0000-4000-a014-000000000004';
select lives_ok($sql$ update public.profiles set avatar_url = 'https://evil.example/x.png' where id = '00000000-0000-4000-a014-000000000005' $sql$,
  '52: the database owner is not checked');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a014-000000000003', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($sql$ update public.profiles set avatar_url = '/img/a/00000000-0000-4000-c014-0000000000b1/320.webp'
  where id = '00000000-0000-4000-a014-000000000003' $sql$, '48: a member uses their own finished photo, at the width it was made');
select throws_ok($sql$ update public.profiles set avatar_url = '/img/a/00000000-0000-4000-c014-0000000000b1/640.webp'
  where id = '00000000-0000-4000-a014-000000000003' $sql$, '42501', 'That photo could not be used.',
  'avatar: a width the photo was not made at is refused');
select throws_ok($sql$ update public.profiles set avatar_url = '/img/00000000-0000-4000-c014-0000000000b1/320.webp'
  where id = '00000000-0000-4000-a014-000000000003' $sql$, '42501', null,
  'avatar: the old address (/img/<id>/<w>.webp, now a site image''s) is refused, even for their own photo');
select throws_ok($sql$ update public.profiles set avatar_url = '/img/00000000-0000-4000-c014-0000000000a2/640.webp'
  where id = '00000000-0000-4000-a014-000000000003' $sql$, '42501', null, '49: a site image''s address is refused');
select throws_ok($sql$ update public.profiles set avatar_url = '/img/a/00000000-0000-4000-c014-0000000000a2/640.webp'
  where id = '00000000-0000-4000-a014-000000000003' $sql$, '42501', null, '49: a site image under the profile photo path is refused');
select throws_ok($sql$ update public.profiles set avatar_url = '/img/a/00000000-0000-4000-c014-0000000000b4/320.webp'
  where id = '00000000-0000-4000-a014-000000000003' $sql$, '42501', null, '49: another member''s photo is refused');
select throws_ok($sql$ update public.profiles set avatar_url = '/img/a/00000000-0000-4000-c014-0000000000b2/320.webp'
  where id = '00000000-0000-4000-a014-000000000003' $sql$, '42501', null, '49: an unfinished photo is refused');
select throws_ok($sql$ update public.profiles set avatar_url = '/img/a/00000000-0000-4000-c014-0000000000b3/320.webp'
  where id = '00000000-0000-4000-a014-000000000003' $sql$, '42501', null, '49: a removed photo is refused');
select throws_ok($sql$ update public.profiles set avatar_url = 'https://evil.example/x.png'
  where id = '00000000-0000-4000-a014-000000000003' $sql$, '42501', null, '49: an outside address is refused');
select throws_ok($sql$ update public.profiles set avatar_url = '/img/a/00000000-0000-4000-c014-0000000000b1/0320.webp'
  where id = '00000000-0000-4000-a014-000000000003' $sql$, '42501', null, 'avatar: a width with a leading zero is refused');
select lives_ok($sql$ update public.profiles set avatar_url = null where id = '00000000-0000-4000-a014-000000000003' $sql$,
  '50: a member removes their photo');
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a014-000000000004', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($sql$ update public.profiles set full_name = 'B' where id = '00000000-0000-4000-a014-000000000004' $sql$,
  '51: changing only the name does not check an older photo address');

-- ---------- Upload limits (new) ---------------------------------------------------------------------------------
-- Member C: 20 rows in the last hour (all finished or failed, so none is open).
reset role;
insert into public.media_assets (purpose, original_name, mime, bytes, status, created_by)
  select 'avatar', 'old' || g || '.jpg', 'image/jpeg', 10, 'failed', '00000000-0000-4000-a014-000000000005' from generate_series(1, 20) g;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a014-000000000005', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($sql$ insert into public.media_assets (purpose, original_name, mime, bytes) values ('avatar', 'x.jpg', 'image/jpeg', 10) $sql$,
  'P0001', 'Too many uploads in the last hour. Please try again later.', 'limit: the 21st upload in an hour is refused');
-- Member D: five open uploads, then a sixth.
reset role;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a014-000000000006', 'role', 'authenticated')::text, true);
set local role authenticated;
insert into public.media_assets (purpose, original_name, mime, bytes)
  select 'avatar', 'open' || g || '.jpg', 'image/jpeg', 10 from generate_series(1, 5) g;
select throws_ok($sql$ insert into public.media_assets (purpose, original_name, mime, bytes) values ('avatar', 'x.jpg', 'image/jpeg', 10) $sql$,
  'P0001', 'Too many uploads are still in progress. Wait for them to finish, then try again.', 'limit: a sixth open upload is refused');
reset role;
update public.media_assets set expires_at = now() - interval '1 minute' where original_name = 'open1.jpg'
   and created_by = '00000000-0000-4000-a014-000000000006';
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a014-000000000006', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($sql$ insert into public.media_assets (purpose, original_name, mime, bytes) values ('avatar', 'x.jpg', 'image/jpeg', 10) $sql$,
  'limit: an expired upload no longer counts as open');
reset role;
select lives_ok($sql$ insert into public.media_assets (purpose, original_name, mime, bytes, created_by)
  select 'avatar', 'many' || g || '.jpg', 'image/jpeg', 10, '00000000-0000-4000-a014-000000000006' from generate_series(1, 25) g $sql$,
  'limit: the database owner is not capped');
set local role service_role;
select lives_ok($sql$ insert into public.media_assets (purpose, original_name, mime, bytes, created_by)
  values ('avatar', 'svc.jpg', 'image/jpeg', 10, '00000000-0000-4000-a014-000000000006') $sql$,
  'limit: nor is the service role');

-- Owner (staff): the same 5 open uploads, but 60 new rows an hour, not 20.
reset role;
insert into public.media_assets (purpose, slot_key, original_name, mime, bytes, created_by)
  select 'slot', 'rtsTest.about1', 'ownopen' || g || '.jpg', 'image/jpeg', 10, '00000000-0000-4000-a014-000000000001'
    from generate_series(1, 5 - (select count(*)::int from public.media_assets m where m.created_by = '00000000-0000-4000-a014-000000000001'
     and ((m.status = 'pending' and m.expires_at > now()) or (m.status = 'processing' and m.claimed_at > now() - interval '15 minutes')))) g;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a014-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($sql$ insert into public.media_assets (purpose, slot_key, original_name, mime, bytes) values ('slot', 'rtsTest.about1', 'x.jpg', 'image/jpeg', 10) $sql$,
  'P0001', 'Too many uploads are still in progress. Wait for them to finish, then try again.', 'limit: staff get no more than 5 open uploads either');
reset role;
update public.media_assets set status = 'failed' where created_by = '00000000-0000-4000-a014-000000000001' and original_name like 'ownopen%';
insert into public.media_assets (purpose, slot_key, original_name, status, mime, bytes, created_by)
  select 'slot', 'rtsTest.about1', 'ownold' || g || '.jpg', 'failed', 'image/jpeg', 10, '00000000-0000-4000-a014-000000000001'
    from generate_series(1, 20 - (select count(*)::int from public.media_assets m where m.created_by = '00000000-0000-4000-a014-000000000001' and m.created_at > now() - interval '1 hour')) g;
select is((select count(*)::int from public.media_assets m where m.created_by = '00000000-0000-4000-a014-000000000001' and m.created_at > now() - interval '1 hour'), 20, 'limit: the owner has 20 uploads in the last hour');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a014-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($sql$ insert into public.media_assets (purpose, slot_key, original_name, mime, bytes) values ('slot', 'rtsTest.about1', 'x.jpg', 'image/jpeg', 10) $sql$, 'limit: the owner''s 21st upload in an hour is allowed (staff cap is 60)');
reset role;
update public.media_assets set status = 'failed' where created_by = '00000000-0000-4000-a014-000000000001' and original_name = 'x.jpg';
insert into public.media_assets (purpose, slot_key, original_name, status, mime, bytes, created_by)
  select 'slot', 'rtsTest.about1', 'ownmore' || g || '.jpg', 'failed', 'image/jpeg', 10, '00000000-0000-4000-a014-000000000001'
    from generate_series(1, 60 - (select count(*)::int from public.media_assets m where m.created_by = '00000000-0000-4000-a014-000000000001' and m.created_at > now() - interval '1 hour')) g;
select is((select count(*)::int from public.media_assets m where m.created_by = '00000000-0000-4000-a014-000000000001' and m.created_at > now() - interval '1 hour'), 60, 'limit: the owner has 60 uploads in the last hour');
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a014-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;
select throws_ok($sql$ insert into public.media_assets (purpose, slot_key, original_name, mime, bytes) values ('slot', 'rtsTest.about1', 'x.jpg', 'image/jpeg', 10) $sql$,
  'P0001', 'Too many uploads in the last hour. Please try again later.', 'limit: the owner''s 61st upload in an hour is refused');

-- ---------- 47: delete is the owner's, even if image rights widen -------------------------------------------------
-- Give every staff member image rights for this test only (rolled back), as answering PLAN.md open question 6 might.
reset role;
create or replace function private.can_edit_images()
returns boolean language sql stable security definer set search_path = '' as $fn$ select private.is_staff() $fn$;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a014-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($sql$ select * from public.admin_image_slots() $sql$, '47: with image rights, the assistant lists the drafts');
select throws_ok($sql$ select public.delete_image_asset('00000000-0000-4000-c014-0000000000a3') $sql$, '42501',
  'You don''t have permission to change images.', '47: with image rights, the assistant still cannot delete an image');
reset role;
select is((select deleted_at from public.media_assets where id = '00000000-0000-4000-c014-0000000000a3'), null,
  '47: the image is still there');

-- ---------- 53: cache invalidation (0013) -----------------------------------------------------------------------
reset role;
select ok(to_regprocedure('private.notify_revalidate()') is not null
  and exists (select 1 from pg_trigger where tgname = 'trg_95_revalidate' and tgrelid = 'public.image_slots'::regclass),
  '53: with 0013 applied, a change to image_slots expires the cache');
select ok(exists (select 1 from private.schema_migrations where version = '0014'), 'migration 0014 is recorded');

select * from finish(true);
rollback;
